type EmailTemplateOptions = {
  headerTitle: string
  headerSubtitle?: string
  bodyHtml: string
  ctaUrl: string
  ctaLabel: string
  footer?: string
}

export function buildEmailHtml(opts: EmailTemplateOptions): string {
  const footer = opts.footer ?? 'Sent with love via Thirdnod'
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#fde8da;padding:40px 32px;text-align:center;">
          ${opts.headerSubtitle ? `<p style="margin:0;font-size:14px;color:#78716c;">${opts.headerSubtitle}</p>` : ''}
          <p style="margin:${opts.headerSubtitle ? '8px 0 0' : '0'};font-size:22px;font-weight:700;color:#1c1917;">${opts.headerTitle}</p>
        </td></tr>
        <tr><td style="padding:32px;">
          ${opts.bodyHtml}
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${opts.ctaUrl}" style="display:inline-block;background:#e8614d;color:#ffffff;font-size:15px;font-weight:600;padding:12px 32px;border-radius:999px;text-decoration:none;">
                ${opts.ctaLabel}
              </a>
            </td></tr>
          </table>
          <p style="margin:24px 0 0;font-size:12px;color:#a8a29e;text-align:center;">
            Or copy this link: ${opts.ctaUrl}
          </p>
        </td></tr>
      </table>
      <p style="margin:24px 0 0;font-size:11px;color:#a8a29e;text-align:center;">
        ${footer}
      </p>
    </td></tr>
  </table>
</body>
</html>`
}
