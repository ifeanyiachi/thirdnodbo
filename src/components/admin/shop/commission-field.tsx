import { fieldClass } from '@/components/ui/input'

/** Empty means no commission is set here, which isn't the same as 0. */
export function CommissionField({
  value,
  onChange,
  placeholder = 'Not set',
  help,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  help?: string
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="commission-percent" className="block text-body font-medium text-foreground">Commission (%)</label>
      <input
        id="commission-percent"
        type="number"
        className={fieldClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        step="0.01"
        min="0"
        max="999.99"
        aria-describedby={help ? 'commission-help' : undefined}
      />
      {help && <p id="commission-help" className="text-body-sm text-muted-foreground">{help}</p>}
    </div>
  )
}
