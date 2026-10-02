import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Plus, Pencil, Trash2, EyeOff, Upload, Loader2 } from 'lucide-react'
import {
  upsertAdminNodSwatch, deleteAdminNodSwatch,
} from '@/lib/admin-content.functions'
import { ImageUploader } from '@/components/admin/image-uploader'
import { MultiImageUploader, nameFromFilename, type UploadResult } from '@/components/admin/multi-image-uploader'
import { Button } from '@/components/ui/button'
import { ToggleField } from '@/components/admin/toggle-field'
import { cn } from '@/lib/utils'
import { inputClass, isDuplicateName, deduplicateBulk, Empty } from './content-helpers'

import type { getAdminContentData } from '@/lib/admin-content.functions'
type Swatch = Awaited<ReturnType<typeof getAdminContentData>>['swatches'][number]

type SwatchFormState = {
  name: string
  previewUrl: string
  isActive: boolean
  displayOrder: number
}

export function NodSwatchesSection({ items }: { items: Swatch[] }) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Swatch | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkSkipped, setBulkSkipped] = useState(0)

  const defaultForm: SwatchFormState = {
    name: '',
    previewUrl: '',
    isActive: true,
    displayOrder: 0,
  }

  const [form, setForm] = useState<SwatchFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Swatch) {
    setForm({
      name: item.name,
      previewUrl: item.previewUrl ?? '',
      isActive: item.isActive ?? true,
      displayOrder: item.displayOrder ?? 0,
    })
    setEditItem(item)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditItem(null)
    setNameError('')
  }

  async function handleSave() {
    if (!form.name.trim()) return
    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('A design with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminNodSwatch({
        data: {
          id: editItem?.id,
          name: form.name,
          previewUrl: form.previewUrl || null,
          isActive: form.isActive,
          displayOrder: form.displayOrder,
          customization: (editItem?.customization as Record<string, unknown>) ?? {},
        },
      })
      await router.invalidate()
      cancel()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminNodSwatch({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  async function handleBulkImport(results: UploadResult[]) {
    const { unique, skipped } = deduplicateBulk(results, items.map((i) => i.name))
    setBulkSkipped(skipped)
    if (unique.length === 0) {
      setIsBulkImporting(false)
      return
    }
    setBulkPending(true)
    try {
      await Promise.allSettled(
        unique.map(({ url, filename }) =>
          upsertAdminNodSwatch({
            data: {
              name: nameFromFilename(filename),
              previewUrl: url,
              isActive: true,
              displayOrder: 0,
              customization: {},
            },
          }),
        ),
      )
      await router.invalidate()
      setIsBulkImporting(false)
    } finally {
      setBulkPending(false)
    }
  }

  return (
    <div>
      {isBulkImporting && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-1 text-sm font-semibold text-foreground">Bulk Import Nod Designs</h3>
          <p className="mb-4 text-xs text-muted-foreground">
            Each image creates an inactive nod design swatch. Edit each one to configure design settings before activating.
          </p>
          {bulkPending ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Creating nod designs...</span>
              {bulkSkipped > 0 && (
                <span className="text-xs text-amber-600">
                  {bulkSkipped} skipped -- name already exists
                </span>
              )}
            </div>
          ) : (
            <MultiImageUploader
              folder="swatches"
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
        </div>
      )}

      {isAdding && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editItem ? 'Edit Nod Design' : 'Add Nod Design'}
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="swatch-name">Name *</label>
              <input
                type="text"
                id="swatch-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Ocean Calm"
                className={nameError ? cn(inputClass, 'border-destructive') : inputClass}
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="swatch-order">Display Order</label>
              <input
                type="number"
                id="swatch-order"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>
            <div className="col-span-2">
              <ImageUploader
                label="Preview Image"
                value={form.previewUrl}
                onChange={(url) => setForm((prev) => ({ ...prev, previewUrl: url }))}
                onName={(name) => setForm((prev) => ({ ...prev, name: prev.name || name }))}
                folder="swatches"
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <ToggleField
              label="Active"
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={isPending}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isPending || !form.name}>
                {isPending ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? 'design' : 'designs'}
        </p>
        {!isAdding && !isBulkImporting && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setIsBulkImporting(true)} className="gap-1.5">
              <Upload className="size-3.5" />
              Bulk Import
            </Button>
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add design
            </Button>
          </div>
        )}
      </div>

      {items.length === 0 && !isAdding ? (
        <Empty label="No nod designs yet" />
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {items.map((item) => (
            <SwatchCard
              key={item.id}
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => setConfirmDeleteId(item.id)}
              confirmDelete={confirmDeleteId === item.id}
              onConfirmDelete={() => handleDelete(item.id)}
              onCancelDelete={() => setConfirmDeleteId(null)}
              isPending={isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function SwatchCard({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Swatch
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative h-36 bg-muted/50">
        {item.previewUrl ? (
          <img src={item.previewUrl} alt={item.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-xs text-muted-foreground">No preview</span>
          </div>
        )}
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <EyeOff className="size-5 text-muted-foreground" />
          </div>
        )}
      </div>

      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
          <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>

        {confirmDelete && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1.5">
            <p className="flex-1 text-[11px] text-destructive">Delete?</p>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-[11px] font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
