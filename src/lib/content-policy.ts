/**
 * What a page may load and run. Only our own files and scripts carrying this response's nonce run,
 * so a script someone manages to slip into a page does nothing. Styles stay open: React and the
 * font preview write them inline. Matches the main app's policy, which has the same rules.
 */
export function pageContentPolicy(nonce: string, storageUrl: string | undefined): string {
  const storage = storageUrl ? [new URL(storageUrl).origin] : []
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    // Uploads, and the profile pictures of people who signed up with Google.
    ["img-src 'self' data: blob:", ...storage, 'https://lh3.googleusercontent.com'].join(' '),
    ["font-src 'self' data: https://fonts.gstatic.com", ...storage].join(' '),
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ')
}

/** For everything that isn't one of our pages, such as data and error text: it runs nothing. */
export const DATA_CONTENT_POLICY = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
