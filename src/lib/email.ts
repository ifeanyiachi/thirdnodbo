import nodemailer from 'nodemailer'
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { platformSettings, emailTemplates } from './db/schema'
import { decryptFor } from './crypto'

export type SmtpConfig = {
  host: string
  port: number
  username: string
  password: string
  passwordEncrypted: string
  fromEmail: string
  fromName: string
  encryption: 'tls' | 'ssl' | 'none'
}

type StoredSmtpConfig = Omit<SmtpConfig, 'password'>

export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'smtp_config'))
    .limit(1)

  if (!row) return null

  const stored = row.value as StoredSmtpConfig
  if (!stored.host || !stored.passwordEncrypted) return null

  return {
    ...stored,
    password: decryptFor('smtp.password', stored.passwordEncrypted),
  }
}

function getFromAddress(config: SmtpConfig | null): string {
  if (config) {
    return config.fromName
      ? `${config.fromName} <${config.fromEmail}>`
      : config.fromEmail
  }
  const email = process.env.SES_FROM_EMAIL
  if (!email) throw new Error('SES_FROM_EMAIL not configured')
  return `Thirdnod <${email}>`
}

let sesClient: SESv2Client | null = null
function getSesClient(): SESv2Client {
  if (sesClient) return sesClient
  const region = process.env.AWS_SES_REGION
  const accessKeyId = process.env.AWS_SES_ACCESS_KEY_ID
  const secretAccessKey = process.env.AWS_SES_SECRET_ACCESS_KEY
  if (!region || !accessKeyId || !secretAccessKey) {
    throw new Error('AWS SES environment variables not configured')
  }
  sesClient = new SESv2Client({ region, credentials: { accessKeyId, secretAccessKey } })
  return sesClient
}

async function sendViaSes(options: {
  from: string
  to: string
  subject: string
  html: string
  text?: string
}): Promise<void> {
  const client = getSesClient()

  await client.send(
    new SendEmailCommand({
      FromEmailAddress: options.from,
      Destination: { ToAddresses: [options.to] },
      Content: {
        Simple: {
          Subject: { Data: options.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: options.html, Charset: 'UTF-8' },
            ...(options.text
              ? { Text: { Data: options.text, Charset: 'UTF-8' } }
              : {}),
          },
        },
      },
    }),
  )
}

async function sendViaSmtp(
  config: SmtpConfig,
  options: { from: string; to: string; subject: string; html: string; text?: string },
): Promise<void> {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.encryption === 'ssl',
    auth: { user: config.username, pass: config.password },
    ...(config.encryption === 'tls' ? { requireTLS: true } : {}),
  })

  await transport.sendMail({
    from: options.from,
    to: options.to,
    subject: options.subject,
    html: options.html,
    ...(options.text ? { text: options.text } : {}),
  })
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function interpolateTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = variables[key]
    return value != null ? escapeHtml(value) : match
  })
}

export async function sendEmail(options: {
  to: string
  subject: string
  html: string
  text?: string
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const config = await getSmtpConfig()
    const from = getFromAddress(config)
    const payload = { from, to: options.to, subject: options.subject, html: options.html, text: options.text }

    if (config) {
      await sendViaSmtp(config, payload)
    } else {
      await sendViaSes(payload)
    }

    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error sending email'
    return { ok: false, error: message }
  }
}

export async function sendTemplatedEmail(
  slug: string,
  to: string,
  variables: Record<string, string>,
): Promise<{ ok: boolean; error?: string }> {
  const [template] = await db
    .select()
    .from(emailTemplates)
    .where(eq(emailTemplates.slug, slug))
    .limit(1)

  if (!template) return { ok: false, error: `Template "${slug}" not found` }
  if (!template.isActive) return { ok: false, error: `Template "${slug}" is inactive` }

  const html = interpolateTemplate(template.htmlBody, variables)
  const subject = interpolateTemplate(template.subject, variables)
  const text = template.textBody
    ? interpolateTemplate(template.textBody, variables)
    : undefined

  return sendEmail({ to, subject, html, text })
}
