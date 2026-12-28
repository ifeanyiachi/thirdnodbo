const GENERIC = 'Something went wrong. Please try again.'

/**
 * What the browser may see of an error. Messages we wrote ourselves are plain `Error`s and pass
 * through. Anything else, such as a database error, can contain SQL, column names or addresses.
 */
export function toPublicError(error: unknown): unknown {
  // Redirects and "not found" are thrown too, and aren't errors.
  if (!(error instanceof Error)) return error
  if (error.name === 'ZodError' && 'issues' in error) {
    const [issue] = error.issues as { message: string; path: PropertyKey[] }[]
    return new Error(issue ? `${issue.path.map(String).join('.') || 'Input'}: ${issue.message}` : GENERIC)
  }
  // Connection errors are plain `Error`s with a code.
  if (error.constructor === Error && !('code' in error)) return error
  return new Error(GENERIC)
}

/**
 * For the server's own logs. A database error carries the query's values, and so does its cause.
 * They can be personal data or secrets, so only the query, message and code are kept.
 */
export function describeError(error: unknown): unknown {
  if (!(error instanceof Error && 'query' in error)) return error
  const cause = error.cause as { message?: string; code?: string } | undefined
  return { query: error.query, message: cause?.message, code: cause?.code }
}
