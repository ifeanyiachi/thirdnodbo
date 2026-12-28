import { randomInt } from 'node:crypto'
import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { logAdminAction } from './admin-log'
import { BULK_CHUNK, EMAIL_RE, MAX_BULK_NODS, MAX_BULK_NODS_PER_DAY, MAX_MESSAGE } from './bulk-nods'
import { nodDeliveries, nodRecipients, nods } from './db/schema'
import { db } from './db'
import { withTransaction } from './db/transaction'
import { escapeHtml, sendEmail } from './email'
import { buildEmailHtml } from './email-templates'
import { env } from './env'
import { rateLimit } from './rate-limit'
import { assertUsableTheme } from './theme-assets'

const oneLine = (max: number) =>
  z.string().transform((s) => s.replace(/\s+/g, ' ').trim()).pipe(z.string().min(1).max(max))

const bulkNodSchema = z.object({
  /** Made by the page and used as the nod's id, so a retry never creates a second nod. */
  id: z.uuid(),
  recipientName: oneLine(255),
  email: z.string().trim().toLowerCase().max(255).regex(EMAIL_RE),
  message: z.string().trim().min(1).max(MAX_MESSAGE),
  senderName: oneLine(100),
  theme: z.object({
    backgroundId: z.uuid().nullable(),
    swatchId: z.uuid().nullable(),
    fontId: z.uuid().nullable(),
  }),
})

type BulkNod = z.infer<typeof bulkNodSchema>

const sendBulkNodsSchema = z.object({
  batchId: z.uuid(),
  nods: z.array(bulkNodSchema).min(1).max(BULK_CHUNK),
})

export type BulkNodResult = { id: string; ok: boolean; error?: string }

const CODE_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

/** Like the main app's generateCode (src/lib/slug.ts there): short, and says nothing of the message. */
function makeSlug() {
  return Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
}

type Limits = { adminId: string; batchId: string }

/** Counts each nod once: trying one again that was already saved is free. */
async function takeFromLimits(nodId: string, { adminId, batchId }: Limits) {
  const [saved] = await db.select({ id: nods.id }).from(nods).where(eq(nods.id, nodId)).limit(1)
  if (saved) return

  const day = 24 * 60 * 60_000
  const batch = await rateLimit({ name: 'bulk-nods-batch', key: batchId, limit: MAX_BULK_NODS, windowMs: day })
  if (!batch.ok) throw new Error(`A batch can have up to ${MAX_BULK_NODS} nods`)
  const daily = await rateLimit({ name: 'bulk-nods-day', key: adminId, limit: MAX_BULK_NODS_PER_DAY, windowMs: day })
  if (!daily.ok) throw new Error(`You’ve reached today’s limit of ${MAX_BULK_NODS_PER_DAY} nods. Try again tomorrow.`)
}

/** Saves the nod as published. Null when it was already emailed. */
async function saveNod(nod: BulkNod): Promise<{ slug: string } | null> {
  const { backgroundId, swatchId, fontId } = nod.theme
  const now = new Date()
  const values = {
    senderName: nod.senderName,
    messageBody: nod.message,
    customization: {
      ...(backgroundId ? { backgroundId } : {}),
      ...(swatchId ? { swatchId } : {}),
      ...(fontId ? { fontId } : {}),
    },
    status: 'published' as const,
    hiddenFromWall: false,
    publishedAt: now,
    updatedAt: now,
  }
  const recipient = { recipientName: nod.recipientName, email: nod.email, updatedAt: now }

  return withTransaction(async (tx) => {
    const slug = makeSlug()
    const [created] = await tx
      .insert(nods)
      .values({ id: nod.id, slug, ...values })
      .onConflictDoNothing({ target: nods.id })
      .returning({ id: nods.id })
    if (created) {
      await tx.insert(nodRecipients).values({ nodId: nod.id, ...recipient })
      return { slug }
    }

    // A retry. Only ever touches a nod this page made, never a user's.
    const [existing] = await tx
      .select({ slug: nods.slug })
      .from(nods)
      .where(and(eq(nods.id, nod.id), isNull(nods.senderId), isNotNull(nods.senderName), isNull(nods.deletedAt)))
      .for('update')
    if (!existing?.slug) throw new Error('This nod can no longer be sent')
    const [sent] = await tx
      .select({ id: nodDeliveries.id })
      .from(nodDeliveries)
      .where(and(eq(nodDeliveries.nodId, nod.id), eq(nodDeliveries.status, 'sent')))
      .limit(1)
    if (sent) return null
    await tx.update(nods).set(values).where(eq(nods.id, nod.id))
    await tx.update(nodRecipients).set(recipient).where(eq(nodRecipients.nodId, nod.id))
    return { slug: existing.slug }
  })
}

/** The same email the main app sends for a nod (deliverNodEmail there). */
async function emailNod(nod: BulkNod, slug: string) {
  const url = `${env.THIRDNOD_URL.replace(/\/$/, '')}/n/${slug}`
  const result = await sendEmail({
    to: nod.email,
    subject: `${nod.senderName} sent you a nod`,
    html: buildEmailHtml({
      headerTitle: escapeHtml(nod.senderName),
      headerSubtitle: "You've received a nod from",
      bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(nod.recipientName)},<br><br>
            ${escapeHtml(nod.senderName)} sent you a heartfelt nod. Click the button below to read it.
          </p>`,
      ctaUrl: url,
      ctaLabel: 'Read your nod',
    }),
    text: `Hi ${nod.recipientName},\n\n${nod.senderName} sent you a nod.\n\nRead it here: ${url}\n\nSent with love via Thirdnod`,
  })
  // A failure to record it must not report a sent email as failed: a retry would send it twice.
  await db
    .insert(nodDeliveries)
    .values({
      nodId: nod.id,
      channel: 'email',
      status: result.ok ? 'sent' : 'failed',
      deliveredAt: result.ok ? new Date() : null,
      errorMessage: result.error ?? null,
    })
    .catch((err) => console.error('[sendBulkNods] Recording the delivery failed:', nod.id, err))
  return result
}

async function sendOne(nod: BulkNod, limits: Limits): Promise<BulkNodResult> {
  try {
    await assertUsableTheme(nod.theme)
    await takeFromLimits(nod.id, limits)
    const saved = await saveNod(nod)
    if (!saved) return { id: nod.id, ok: true }
    const { ok, error } = await emailNod(nod, saved.slug)
    return ok ? { id: nod.id, ok } : { id: nod.id, ok, error: `The email was not sent: ${error}` }
  } catch (err) {
    console.error('[sendBulkNods]', nod.id, err)
    return { id: nod.id, ok: false, error: err instanceof Error ? err.message : 'Something went wrong' }
  }
}

/** Sends one small group of a batch; the page calls it until the batch is done. */
export const sendBulkNods = createServerFn({ method: 'POST' })
  .validator((input: unknown) => sendBulkNodsSchema.parse(input))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    // One at a time: the mail server limits how fast we can send.
    const results: BulkNodResult[] = []
    for (const nod of data.nods) results.push(await sendOne(nod, { adminId: userId, batchId: data.batchId }))

    await logAdminAction(userId, 'send_bulk_nods', 'nod_batch', data.batchId, {
      sent: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      nodIds: data.nods.map((n) => n.id).join(', '),
      senders: [...new Set(data.nods.map((n) => n.senderName))].join(', '),
    })
    return results
  })
