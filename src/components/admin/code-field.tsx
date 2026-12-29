import { fieldClass } from '@/components/ui/input'
import { cn } from '@/lib/utils'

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
      <label htmlFor={id} className="block text-body font-medium">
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
        className={cn(fieldClass, 'font-mono tracking-widest')}
      />
      {allowBackup && (
        <p id={`${id}-hint`} className="text-caption text-muted-foreground">
          Lost your phone? Enter one of your backup codes.
        </p>
      )}
    </div>
  )
}
