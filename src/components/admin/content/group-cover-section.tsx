import { useState } from 'react'
import { EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRouter } from '@tanstack/react-router'
import {
  COVER_PATTERNS,
  deleteAdminCoverDesign,
  upsertAdminCoverDesign,
  type CoverPattern,
  type getAdminContentData,
} from '@/lib/admin-content.functions'
import { OCCASION_OPTIONS } from '@/lib/occasions'
import { ImageUploader } from '@/components/admin/image-uploader'
import { ToggleField } from '@/components/admin/toggle-field'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { inputClass, Empty } from './content-helpers'

type CoverDesign = Awaited<ReturnType<typeof getAdminContentData>>['coverDesigns'][number]

const PATTERN_LABELS: Record<CoverPattern, string> = {
  confetti: 'Confetti',
  sunburst: 'Sunburst',
  polka: 'Polka dots',
  waves: 'Waves',
  stripes: 'Stripes',
  petals: 'Petals',
  arches: 'Arches',
  grid: 'Grid',
}

const OCCASION_LABELS = Object.fromEntries(OCCASION_OPTIONS.map((occasion) => [occasion.key, occasion.label])) as Record<string, string>

type CoverForm = {
  name: string
  pattern: CoverPattern | ''
  fileUrl: string
  accent: string
  occasions: string[]
  isActive: boolean
  displayOrder: number
}

const defaultForm: CoverForm = {
  name: '',
  pattern: 'confetti',
  fileUrl: '',
  accent: '#c2553a',
  occasions: [],
  isActive: true,
  displayOrder: 1000,
}

function formFromItem(item: CoverDesign): CoverForm {
  const metadata = item.metadata && typeof item.metadata === 'object'
    ? item.metadata as Record<string, unknown>
    : {}
  const rawPattern = metadata.pattern
  const pattern = typeof rawPattern === 'string' && COVER_PATTERNS.includes(rawPattern as CoverPattern)
    ? rawPattern as CoverPattern
    : ''
  const occasions = Array.isArray(metadata.occasions)
    ? metadata.occasions.filter((value): value is string => typeof value === 'string')
    : []

  return {
    name: item.name.replace(/^Cover:\s*/, ''),
    pattern,
    fileUrl: item.fileUrl ?? '',
    accent: typeof metadata.accent === 'string' ? metadata.accent : '#c2553a',
    occasions,
    isActive: item.isActive ?? true,
    displayOrder: item.displayOrder ?? 1000,
  }
}

export function GroupCoverSection({ items }: { items: CoverDesign[] }) {
  const router = useRouter()
  const [form, setForm] = useState<CoverForm>(defaultForm)
  const [editing, setEditing] = useState<CoverDesign | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)

  function openAdd() {
    setForm(defaultForm)
    setEditing(null)
    setError('')
    setIsAdding(true)
  }

  function openEdit(item: CoverDesign) {
    setForm(formFromItem(item))
    setEditing(item)
    setError('')
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditing(null)
    setError('')
  }

  function toggleOccasion(key: string) {
    setForm((current) => ({
      ...current,
      occasions: current.occasions.includes(key)
        ? current.occasions.filter((value) => value !== key)
        : [...current.occasions, key],
    }))
  }

  async function save() {
    const name = form.name.trim()
    const pattern = form.pattern || null
    const fileUrl = form.fileUrl.trim() || null
    if (!name) return setError('Name is required')
    if (!pattern && !fileUrl) return setError('Choose a pattern or upload a cover image')
    const duplicate = items.some((item) =>
      item.id !== editing?.id &&
      item.name.replace(/^Cover:\s*/, '').trim().toLowerCase() === name.toLowerCase(),
    )
    if (duplicate) {
      return setError('A cover with this name already exists')
    }

    setError('')
    setPending(true)
    try {
      await upsertAdminCoverDesign({
        data: {
          id: editing?.id,
          name: `Cover: ${name}`,
          pattern,
          fileUrl,
          accent: form.accent,
          occasions: form.occasions as Array<'birthday' | 'farewell' | 'thank_you' | 'work_anniversary' | 'congratulations' | 'just_because' | 'custom'>,
          isActive: form.isActive,
          displayOrder: form.displayOrder,
        },
      })
      await router.invalidate()
      cancel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save cover')
    } finally {
      setPending(false)
    }
  }

  async function remove(id: string) {
    setPending(true)
    try {
      await deleteAdminCoverDesign({ data: id })
      await router.invalidate()
      setDeleteId(null)
    } finally {
      setPending(false)
    }
  }

  return (
    <div>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            Covers shown on group cards. Patterns are rendered by the main app; image covers can be uploaded here.
          </p>
          <p className="mt-1 text-xs text-muted-foreground/70">
            {items.length} {items.length === 1 ? 'cover' : 'covers'} · changes apply to new cover selections
          </p>
        </div>
        {!isAdding && (
          <Button size="sm" onClick={openAdd} className="shrink-0 gap-1.5">
            <Plus className="size-3.5" />
            Add cover
          </Button>
        )}
      </div>

      {isAdding && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editing ? 'Edit cover' : 'Add cover'}
          </h3>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="cover-name">Name *</label>
              <input
                id="cover-name"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="e.g. Garden Party"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="cover-order">Display order</label>
              <input
                id="cover-order"
                type="number"
                min={0}
                value={form.displayOrder}
                onChange={(event) => setForm({ ...form, displayOrder: Number(event.target.value) })}
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="cover-pattern">Design source</label>
              <select
                id="cover-pattern"
                value={form.pattern}
                onChange={(event) => setForm({ ...form, pattern: event.target.value as CoverForm['pattern'], fileUrl: '' })}
                className={inputClass}
              >
                {COVER_PATTERNS.map((pattern) => (
                  <option key={pattern} value={pattern}>{PATTERN_LABELS[pattern]}</option>
                ))}
                <option value="">Uploaded image</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="cover-accent">Accent colour</label>
              <div className="flex gap-2">
                <input
                  id="cover-accent"
                  type="color"
                  value={form.accent}
                  onChange={(event) => setForm({ ...form, accent: event.target.value })}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-border bg-background p-0.5"
                />
                <input
                  value={form.accent}
                  onChange={(event) => setForm({ ...form, accent: event.target.value })}
                  maxLength={7}
                  className={inputClass}
                />
              </div>
            </div>

            {!form.pattern && (
              <ImageUploader
                label="Cover image"
                value={form.fileUrl}
                onChange={(fileUrl) => setForm({ ...form, fileUrl })}
                folder="group-covers"
                required
              />
            )}

            <div className="space-y-2 md:col-span-2">
              <p className="text-sm font-medium text-foreground">Recommended for</p>
              <div className="flex flex-wrap gap-2">
                {OCCASION_OPTIONS.map((occasion) => {
                  const selected = form.occasions.includes(occasion.key)
                  return (
                    <button
                      key={occasion.key}
                      type="button"
                      onClick={() => toggleOccasion(occasion.key)}
                      className={selected
                        ? 'rounded-full border border-foreground bg-foreground px-3 py-1.5 text-xs font-medium text-background'
                        : 'rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-foreground/40 hover:text-foreground'}
                    >
                      {occasion.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {error && <p className="mt-4 text-xs text-destructive" role="alert">{error}</p>}

          <div className="mt-5 flex items-center justify-between gap-4">
            <ToggleField label="Active" checked={form.isActive} onChange={(isActive) => setForm({ ...form, isActive })} />
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={pending}>Cancel</Button>
              <Button onClick={save} disabled={pending}>{pending ? 'Saving…' : 'Save cover'}</Button>
            </div>
          </div>
        </div>
      )}

      {items.length === 0 && !isAdding ? (
        <Empty label="No group cover designs yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <CoverCard
              key={item.id}
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => setDeleteId(item.id)}
              confirming={deleteId === item.id}
              onConfirmDelete={() => remove(item.id)}
              onCancelDelete={() => setDeleteId(null)}
              pending={pending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function previewStyle(item: CoverDesign): React.CSSProperties {
  const metadata = item.metadata && typeof item.metadata === 'object'
    ? item.metadata as Record<string, unknown>
    : {}
  const accent = typeof metadata.accent === 'string' ? metadata.accent : '#c2553a'
  const pattern = typeof metadata.pattern === 'string' ? metadata.pattern : null
  if (item.fileUrl) return { backgroundImage: `url(${item.fileUrl})`, backgroundPosition: 'center', backgroundSize: 'cover' }
  const base = `color-mix(in srgb, ${accent} 10%, #fffaf6)`
  const tint = `color-mix(in srgb, ${accent} 34%, transparent)`
  const images: Record<string, string> = {
    confetti: `radial-gradient(circle at 20% 30%, ${tint} 0 3px, transparent 3.5px), radial-gradient(circle at 75% 25%, ${tint} 0 4px, transparent 4.5px)`,
    sunburst: `conic-gradient(from 0deg at 50% 0%, ${tint}, transparent 20%, ${tint} 40%, transparent 60%, ${tint} 80%, transparent)`,
    polka: `radial-gradient(circle, ${tint} 0 5px, transparent 5.5px) 0 0 / 30px 30px`,
    waves: `repeating-radial-gradient(ellipse at 50% 100%, transparent 0 12px, ${tint} 13px 15px, transparent 16px 28px)`,
    stripes: `repeating-linear-gradient(135deg, ${tint} 0 12px, transparent 12px 28px)`,
    petals: `radial-gradient(ellipse 5px 10px at 50% 30%, ${tint} 95%, transparent) 0 0 / 34px 34px`,
    arches: `repeating-radial-gradient(circle at 50% 115%, ${tint} 0 10px, transparent 10px 22px)`,
    grid: `linear-gradient(${tint} 1px, transparent 1px), linear-gradient(90deg, ${tint} 1px, transparent 1px) 0 0 / 28px 28px`,
  }
  return { backgroundColor: base, backgroundImage: pattern ? images[pattern] : undefined }
}

function CoverCard({
  item,
  onEdit,
  onDelete,
  confirming,
  onConfirmDelete,
  onCancelDelete,
  pending,
}: {
  item: CoverDesign
  onEdit: () => void
  onDelete: () => void
  confirming: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  pending: boolean
}) {
  const metadata = item.metadata && typeof item.metadata === 'object'
    ? item.metadata as Record<string, unknown>
    : {}
  const pattern = typeof metadata.pattern === 'string' && COVER_PATTERNS.includes(metadata.pattern as CoverPattern)
    ? PATTERN_LABELS[metadata.pattern as CoverPattern]
    : 'Uploaded image'
  const occasions = Array.isArray(metadata.occasions)
    ? metadata.occasions.filter((value): value is string => typeof value === 'string')
    : []

  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative flex h-36 items-center justify-center overflow-hidden p-5" style={previewStyle(item)}>
        <div className="relative rounded-xl bg-white/75 px-5 py-3 text-center shadow-sm backdrop-blur-sm">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/60">A card for you</p>
          <p className="mt-1 font-serif text-lg text-foreground">{item.name.replace(/^Cover:\s*/, '')}</p>
        </div>
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <EyeOff className="size-5 text-muted-foreground" />
          </div>
        )}
      </div>
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{item.name.replace(/^Cover:\s*/, '')}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <Badge variant="secondary" className="text-[10px]">{pattern}</Badge>
              {occasions.slice(0, 2).map((occasion) => (
                <Badge key={occasion} variant="outline" className="text-[10px]">{OCCASION_LABELS[occasion] ?? occasion}</Badge>
              ))}
              {occasions.length > 2 && <Badge variant="outline" className="text-[10px]">+{occasions.length - 2}</Badge>}
            </div>
          </div>
          <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button type="button" onClick={onEdit} className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Edit ${item.name}`}>
              <Pencil className="size-3.5" />
            </button>
            <button type="button" onClick={onDelete} className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${item.name}`}>
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
        {confirming && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1.5">
            <p className="flex-1 text-[11px] text-destructive">Delete cover?</p>
            <button type="button" onClick={onConfirmDelete} disabled={pending} className="text-[11px] font-semibold text-destructive hover:underline">Yes</button>
            <button type="button" onClick={onCancelDelete} className="text-[11px] text-muted-foreground hover:underline">No</button>
          </div>
        )}
      </div>
    </div>
  )
}
