import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Check, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { deleteThemePreset, upsertThemePreset, type ThemePreset } from '@/lib/admin-content.functions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ToggleField } from '@/components/admin/toggle-field'
import { HEX_COLOR_RE } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { inputClass, isDuplicateName, Empty } from './content-helpers'
import {
  ThemePreview, backgroundStyle, fontFamily, paperStyle, useFontFace,
  type Asset, type Font, type Swatch,
} from './theme-preview'
import { SidePanel, PanelActions, PanelError } from '@/components/admin/panel'

type PresetForm = Omit<ThemePreset, 'id'> & { id?: string }

const EMPTY_FORM: PresetForm = { name: '', backgroundId: null, swatchId: null, fontId: null, isActive: true }

/** Themes the nod creator offers. Each new nod opens on a random active one. */
export function ThemePresetsSection({
  presets,
  assets,
  swatches,
  fonts,
}: {
  presets: ThemePreset[]
  assets: Asset[]
  swatches: Swatch[]
  fonts: Font[]
}) {
  const router = useRouter()
  const [form, setForm] = useState<PresetForm | null>(null)
  const [previewing, setPreviewing] = useState<ThemePreset | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState('')

  // Only what senders can use.
  const backgrounds = assets.filter((a) => a.isActive && (a.fileUrl || HEX_COLOR_RE.test(a.colorHex ?? '')))
  const papers = swatches.filter((s) => s.isActive && (s.previewUrl || HEX_COLOR_RE.test(s.colorHex ?? '')))
  const activeFonts = fonts.filter((f) => f.isActive)

  const partsOf = (p: { backgroundId: string | null; swatchId: string | null; fontId: string | null }) => ({
    background: backgrounds.find((b) => b.id === p.backgroundId),
    paper: papers.find((s) => s.id === p.swatchId),
    font: activeFonts.find((f) => f.id === p.fontId),
  })
  const missingPart = (p: ThemePreset) => {
    const parts = partsOf(p)
    return (p.backgroundId && !parts.background) || (p.swatchId && !parts.paper) || (p.fontId && !parts.font)
  }

  async function run(action: () => Promise<unknown>, done: () => void) {
    setError('')
    setIsPending(true)
    try {
      await action()
      await router.invalidate()
      done()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsPending(false)
    }
  }

  function handleSave() {
    if (!form) return
    if (isDuplicateName(form.name, presets, form.id)) {
      setError('A preset with this name already exists')
      return
    }
    void run(() => upsertThemePreset({ data: { ...form, name: form.name.trim() } }), () => setForm(null))
  }

  return (
    <section aria-labelledby="theme-presets-heading">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 id="theme-presets-heading" className="text-body-lg font-semibold text-foreground">Theme presets</h2>
          <p className="mt-0.5 text-body text-muted-foreground">
            Each new nod opens on a random active preset. Senders can switch between them.
          </p>
        </div>
        <Button variant="brand" onClick={() => { setError(''); setForm(EMPTY_FORM) }}>
          <Plus />
          New preset
        </Button>
      </div>

      {error && !form && <p role="alert" className="mb-4 text-body text-destructive">{error}</p>}

      <SidePanel
        open={form !== null}
        onClose={() => { setError(''); setForm(null) }}
        busy={isPending}
        title={form?.id ? 'Edit preset' : 'New preset'}
        className="sm:max-w-3xl"
        footer={
          <PanelActions
            onCancel={() => { setError(''); setForm(null) }}
            onSave={handleSave}
            saving={isPending}
            disabled={!form?.name.trim()}
          />
        }
      >
        {form && (
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-5">
            <PanelError>{error}</PanelError>
            <div className="space-y-1.5">
              <label htmlFor="preset-name" className="block text-body font-medium text-foreground">Name *</label>
              <input
                id="preset-name"
                value={form.name}
                maxLength={60}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Garden letter"
                className={inputClass}
              />
            </div>
            <Picker label="Background" items={backgrounds} selectedId={form.backgroundId} onSelect={(backgroundId) => setForm({ ...form, backgroundId })} tileStyle={backgroundStyle} />
            <Picker label="Nod paper" items={papers} selectedId={form.swatchId} onSelect={(swatchId) => setForm({ ...form, swatchId })} tileStyle={paperStyle} />
            <fieldset>
              <legend className="mb-2 text-body font-medium text-foreground">Font</legend>
              <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto p-1">
                <FontOption font={null} selected={!form.fontId} onSelect={() => setForm({ ...form, fontId: null })} />
                {activeFonts.map((f) => (
                  <FontOption key={f.id} font={f} selected={form.fontId === f.id} onSelect={() => setForm({ ...form, fontId: f.id })} />
                ))}
              </div>
            </fieldset>
            <ToggleField label="Active" checked={form.isActive} onChange={(isActive) => setForm({ ...form, isActive })} />
          </div>
          <div>
            <p className="mb-2 text-body font-medium text-foreground">Preview</p>
            <ThemePreview {...partsOf(form)} />
          </div>
        </div>
        )}
      </SidePanel>

      {presets.length === 0 ? (
        <Empty label="No presets yet. New nods use the default design below." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {presets.map((preset) => (
            <li key={preset.id} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className={cn(!preset.isActive && 'opacity-50')}>
                <ThemePreview {...partsOf(preset)} compact />
              </div>
              <div className="p-3">
                <div className="flex items-center gap-1">
                  <p className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{preset.name}</p>
                  {!preset.isActive && <EyeOff aria-label="Inactive" className="size-3.5 text-muted-foreground" />}
                  <IconButton label={`Preview ${preset.name}`} onClick={() => setPreviewing(preset)}><Eye className="size-3.5" /></IconButton>
                  <IconButton label={`Edit ${preset.name}`} onClick={() => { setError(''); setForm(preset) }}><Pencil className="size-3.5" /></IconButton>
                  <IconButton label={`Delete ${preset.name}`} onClick={() => setConfirmDeleteId(preset.id)}><Trash2 className="size-3.5" /></IconButton>
                </div>
                {missingPart(preset) && (
                  <p className="mt-1 text-caption text-destructive">Not shown to senders: part of it was removed or turned off.</p>
                )}
                {confirmDeleteId === preset.id && (
                  <div className="mt-2 flex items-center gap-3 text-caption">
                    <span className="flex-1 text-destructive">Delete this preset?</span>
                    <button type="button" disabled={isPending} className="font-semibold text-destructive hover:underline" onClick={() => void run(() => deleteThemePreset({ data: preset.id }), () => setConfirmDeleteId(null))}>Delete</button>
                    <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirmDeleteId(null)}>Keep</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!previewing} onOpenChange={(open) => { if (!open) setPreviewing(null) }}>
        <DialogContent className="sm:max-w-lg">
          <DialogTitle>{previewing?.name}</DialogTitle>
          {previewing && <ThemePreview {...partsOf(previewing)} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  )
}

function Picker<T extends { id: string; name: string }>({
  label,
  items,
  selectedId,
  onSelect,
  tileStyle,
}: {
  label: string
  items: T[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  tileStyle: (item: T | null) => React.CSSProperties
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-body font-medium text-foreground">
        {label} <span className="font-normal text-muted-foreground">{items.find((i) => i.id === selectedId)?.name ?? 'Default'}</span>
      </legend>
      <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto p-1">
        {[null, ...items].map((item) => {
          const selected = (item?.id ?? null) === selectedId
          return (
            <button
              key={item?.id ?? 'default'}
              type="button"
              title={item?.name ?? 'Default'}
              aria-label={`${label}: ${item?.name ?? 'Default'}`}
              aria-pressed={selected}
              onClick={() => onSelect(item?.id ?? null)}
              className={cn('relative size-14 rounded-lg border border-border', selected && 'ring-2 ring-brand ring-offset-2 ring-offset-card')}
              style={tileStyle(item)}
            >
              {selected && (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-brand text-brand-foreground">
                  <Check className="size-2.5" />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function FontOption({ font, selected, onSelect }: { font: Font | null; selected: boolean; onSelect: () => void }) {
  useFontFace(font)
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn('rounded-lg border border-border px-3 py-2 text-body', selected && 'ring-2 ring-brand')}
      style={{ fontFamily: fontFamily(font) }}
    >
      {font?.name ?? 'Default'}
    </button>
  )
}
