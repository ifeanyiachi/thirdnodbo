import { useState, memo } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Plus, Pencil, Trash2, EyeOff, Upload, Loader2 } from 'lucide-react'
import type { AssetType } from '@/lib/admin-content.functions'
import {
  upsertAdminAsset, deleteAdminAsset,
} from '@/lib/admin-content.functions'
import { ImageUploader } from '@/components/admin/image-uploader'
import { MultiImageUploader, nameFromFilename, type UploadResult } from '@/components/admin/multi-image-uploader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ToggleField } from '@/components/admin/toggle-field'
import { cn } from '@/lib/utils'
import { inputClass, isDuplicateName, deduplicateBulk, Empty } from './content-helpers'

import type { getAdminContentData } from '@/lib/admin-content.functions'
import { filterClass, fieldClass } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { Modal, PanelActions } from '@/components/admin/panel'
type Asset = Awaited<ReturnType<typeof getAdminContentData>>['assets'][number]

type AssetFormState = {
  name: string
  type: AssetType
  fileUrl: string
  colorHex: string
  isActive: boolean
  displayOrder: number
}

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  solid_color: 'Solid Color',
  texture: 'Texture',
  abstract: 'Abstract',
  softwash: 'Softwash',
  background: 'Background',
}

export function AssetSection({
  items,
  allowedTypes,
  defaultType,
  emptyLabel,
}: {
  items: Asset[]
  allowedTypes: AssetType[]
  defaultType: AssetType
  emptyLabel: string
}) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Asset | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkSkipped, setBulkSkipped] = useState(0)
  const bulkAllowedTypes = allowedTypes.filter((t) => t !== 'solid_color')
  const [bulkType, setBulkType] = useState<AssetType>(
    bulkAllowedTypes[0] ?? defaultType,
  )

  const defaultForm: AssetFormState = {
    name: '',
    type: defaultType,
    fileUrl: '',
    colorHex: '',
    isActive: true,
    displayOrder: 0,
  }

  const [form, setForm] = useState<AssetFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Asset) {
    setForm({
      name: item.name,
      type: item.type as AssetType,
      fileUrl: item.fileUrl ?? '',
      colorHex: item.colorHex ?? '',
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
    const isSolidColor = form.type === 'solid_color'
    if (!form.name.trim()) return
    if (isSolidColor && !form.colorHex.trim()) return
    if (!isSolidColor && !form.fileUrl.trim()) return

    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('An asset with this name already exists')
      return
    }
    setNameError('')

    setIsPending(true)
    try {
      await upsertAdminAsset({
        data: {
          id: editItem?.id,
          name: form.name,
          type: form.type,
          fileUrl: isSolidColor ? null : form.fileUrl,
          colorHex: form.colorHex || null,
          isActive: form.isActive,
          displayOrder: form.displayOrder,
        },
      })
      await router.invalidate()
      cancel()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminAsset({ data: id })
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
          upsertAdminAsset({
            data: {
              name: nameFromFilename(filename),
              type: bulkType,
              fileUrl: url,
              colorHex: null,
              isActive: true,
              displayOrder: 0,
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
      <Modal
        open={isBulkImporting}
        onClose={() => setIsBulkImporting(false)}
        busy={bulkPending}
        title="Bulk import"
        className="sm:max-w-2xl"
      >
          {bulkAllowedTypes.length > 1 && (
            <div className="mb-4 space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="bulk-asset-type">Type</label>
              <select
                id="bulk-asset-type"
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value as AssetType)}
                className={cn(filterClass, 'w-48')}
              >
                {bulkAllowedTypes.map((t) => (
                  <option key={t} value={t}>
                    {ASSET_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {bulkPending ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-body text-muted-foreground">Creating assets...</span>
              {bulkSkipped > 0 && (
                <span className="text-caption text-warning-strong">
                  {bulkSkipped} skipped -- name already exists
                </span>
              )}
            </div>
          ) : (
            <MultiImageUploader
              folder={bulkType === 'texture' ? 'textures' : 'backgrounds'}
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
      </Modal>

      <Modal
        open={isAdding}
        onClose={cancel}
        busy={isPending}
        title={editItem ? 'Edit background' : 'Add background'}
        className="sm:max-w-xl"
        footer={<PanelActions onCancel={cancel} onSave={handleSave} saving={isPending} disabled={!form.name || (form.type === 'solid_color' ? !form.colorHex : !form.fileUrl)} />}
      >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="asset-name">Name *</label>
              <input
                type="text"
                id="asset-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Soft Coral"
                className={nameError ? cn(inputClass, 'border-destructive') : inputClass}
              />
              {nameError && <p className="text-caption text-destructive">{nameError}</p>}
            </div>
            {allowedTypes.length > 1 && (
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground" htmlFor="asset-type">Type *</label>
                <select
                  id="asset-type"
                  value={form.type}
                  onChange={(e) =>
                    setForm({ ...form, type: e.target.value as AssetType })
                  }
                  className={fieldClass}
                >
                  {allowedTypes.map((t) => (
                    <option key={t} value={t}>
                      {ASSET_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {form.type === 'solid_color' ? (
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground" htmlFor="asset-hex">Color Hex *</label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={form.colorHex || '#f07468'}
                    onChange={(e) =>
                      setForm({ ...form, colorHex: e.target.value })
                    }
                    className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-border bg-background p-0.5"
                  />
                  <input
                    type="text"
                    id="asset-hex"
                    value={form.colorHex}
                    onChange={(e) =>
                      setForm({ ...form, colorHex: e.target.value })
                    }
                    placeholder="#f07468"
                    maxLength={7}
                    className={inputClass}
                  />
                </div>
              </div>
            ) : (
              <ImageUploader
                label="File"
                value={form.fileUrl}
                onChange={(url) => setForm((prev) => ({ ...prev, fileUrl: url }))}
                onName={(name) => setForm((prev) => ({ ...prev, name: prev.name || name }))}
                folder={form.type === 'texture' ? 'textures' : 'backgrounds'}
                required
              />
            )}
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="asset-order">Display Order</label>
              <input
                type="number"
                id="asset-order"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) })
                }
                className={inputClass}
              />
            </div>
          </div>
          <div className="mt-5">
            <ToggleField
              label="Active"
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
            />
          </div>
      </Modal>

      <div className="mb-4 flex items-center justify-between">
        <p className="text-body text-muted-foreground">
          {items.length} {items.length === 1 ? 'asset' : 'assets'}
        </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsBulkImporting(true)}>
              <Upload className="size-3.5" />
              Bulk import
            </Button>
            <Button variant="brand" onClick={openAdd}>
              <Plus className="size-3.5" />
              Add background
            </Button>
          </div>
      </div>

      {items.length === 0 ? (
        <Empty label={emptyLabel} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <AssetCard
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

const AssetCard = memo(function AssetCard({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Asset
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card">
      {/* Preview */}
      <div className="relative h-36 bg-muted/50">
        {item.fileUrl ? (
          <img
            src={item.fileUrl}
            alt={item.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : item.colorHex ? (
          <div
            className="h-full w-full"
            style={{ backgroundColor: item.colorHex }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-caption text-muted-foreground">No preview</span>
          </div>
        )}
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <EyeOff className="size-5 text-muted-foreground" />
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-body font-medium text-foreground">
              {item.name}
            </p>
            <Badge variant="secondary" className="mt-1 text-micro">
              {ASSET_TYPE_LABELS[item.type as AssetType] ?? item.type}
            </Badge>
          </div>
          <div className="flex shrink-0 gap-1 ">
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
            <p className="flex-1 text-micro text-destructive">Delete?</p>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-micro font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-micro text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        )}
      </div>
    </div>
  )
})
