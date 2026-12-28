/** The input for a 6-digit app code. It also takes a backup code. */
export function CodeField({
  id,
  value,
  onChange,
  allowBackup = true,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  allowBackup?: boolean
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">
        6-digit code
      </label>
      <input
        id={id}
        type="text"
        inputMode={allowBackup ? 'text' : 'numeric'}
        autoComplete="one-time-code"
        autoFocus
        required
        minLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={allowBackup ? `${id}-hint` : undefined}
        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 font-mono text-sm tracking-widest shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      />
      {allowBackup && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          Lost your phone? Enter one of your backup codes.
        </p>
      )}
    </div>
  )
}
