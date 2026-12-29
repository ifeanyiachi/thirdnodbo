import { Switch } from '@/components/ui/switch'

export function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2.5">
      <Switch checked={checked} onCheckedChange={onChange} />
      <span className="text-body text-foreground">{label}</span>
    </label>
  )
}
