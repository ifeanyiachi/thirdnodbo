export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const MAX_IMAGE_SIZE_MB = 10

/** A 6-digit hex colour, as senders' papers and backgrounds need. */
export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/

/** The error a server function gives when it needs a fresh authenticator code. See `withCode`. */
export const CODE_REQUIRED = 'Enter a code from your authenticator app to continue'

/** The most store credit an admin can give at a time, in naira. Super admins have no such limit. */
export const ADMIN_GRANT_LIMIT = 10_000
