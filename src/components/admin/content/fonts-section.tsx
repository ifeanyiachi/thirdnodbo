import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Plus, Pencil, Trash2, Eye, EyeOff, Upload, Loader2, AlertCircle } from 'lucide-react'
import {
  upsertAdminFont, deleteAdminFont,
} from '@/lib/admin-content.functions'
import { ImageUploader } from '@/components/admin/image-uploader'
import { MultiImageUploader, nameFromFilename, type UploadResult } from '@/components/admin/multi-image-uploader'
import { Button } from '@/components/ui/button'
import { ToggleField } from '@/components/admin/toggle-field'
import { cn } from '@/lib/utils'
import { inputClass, isDuplicateName, deduplicateBulk, Empty } from './content-helpers'

import type { getAdminContentData } from '@/lib/admin-content.functions'
import { toast } from '@/components/ui/sonner'
import { Modal, PanelActions } from '@/components/admin/panel'
type Font = Awaited<ReturnType<typeof getAdminContentData>>['fonts'][number]

type FontFormState = {
  name: string
  familyName: string
  fileUrl: string
  previewUrl: string
  category: string
  isActive: boolean
  displayOrder: number
}

export function FontsSection({ items }: { items: Font[] }) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Font | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkCategory, setBulkCategory] = useState('')
  const [nameError, setNameError] = useState('')
  const [bulkSkipped, setBulkSkipped] = useState(0)

  const defaultForm: FontFormState = {
    name: '',
    familyName: '',
    fileUrl: '',
    previewUrl: '',
    category: '',
    isActive: true,
    displayOrder: 0,
  }

  const [form, setForm] = useState<FontFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Font) {
    setForm({
      name: item.name,
      familyName: item.familyName,
      fileUrl: item.fileUrl,
      previewUrl: item.previewUrl ?? '',
      category: item.category ?? '',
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
    if (!form.name.trim() || !form.familyName.trim() || !form.fileUrl.trim())
      return
    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('A font with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminFont({
        data: {
          id: editItem?.id,
          name: form.name,
          familyName: form.familyName,
          fileUrl: form.fileUrl,
          previewUrl: form.previewUrl || null,
          category: form.category || null,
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
      await deleteAdminFont({ data: id })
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
        unique.map(({ url, filename }) => {
          const name = nameFromFilename(filename)
          return upsertAdminFont({
            data: {
              name,
              familyName: name,
              fileUrl: 'pending',
              previewUrl: url,
              category: bulkCategory.trim() || null,
              isActive: false,
              displayOrder: 0,
            },
          })
        }),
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
        title="Bulk import font previews"
        className="sm:max-w-2xl"
      >
          <div className="mb-4 space-y-1.5">
            <label className="block text-body font-medium text-foreground" htmlFor="bulk-font-category">Category</label>
            <input
              type="text"
              id="bulk-font-category"
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              placeholder="e.g. serif, handwriting, display"
              className={cn(inputClass, 'w-64')}
            />
            <p className="text-caption text-muted-foreground">
              Each image creates an inactive font record. Edit each one to set the font file URL before activating.
            </p>
          </div>
          {bulkPending ? (
            <div className="flex items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-body text-muted-foreground">
                Creating font records...{bulkSkipped > 0 && ` (${bulkSkipped} duplicate${bulkSkipped === 1 ? '' : 's'} skipped)`}
              </span>
            </div>
          ) : (
            <MultiImageUploader
              folder="fonts"
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
      </Modal>

      <Modal
        open={isAdding}
        onClose={cancel}
        busy={isPending}
        title={editItem ? 'Edit font' : 'Add font'}
        className="sm:max-w-xl"
        footer={<PanelActions onCancel={cancel} onSave={handleSave} saving={isPending} disabled={!form.name || !form.familyName || !form.fileUrl} />}
      >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="font-name">Display Name *</label>
              <input
                type="text"
                id="font-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Playfair Display"
                className={nameError ? cn(inputClass, 'border-destructive focus-visible:ring-destructive') : inputClass}
              />
              {nameError && <p className="text-caption text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="font-family">Family Name *</label>
              <input
                type="text"
                id="font-family"
                value={form.familyName}
                onChange={(e) =>
                  setForm({ ...form, familyName: e.target.value })
                }
                placeholder="e.g. Playfair Display"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="font-file">
                Font File URL or Google Fonts ID <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                id="font-file"
                value={form.fileUrl}
                onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
                placeholder="https://... or google:Playfair+Display"
                className={inputClass}
              />
            </div>
            <ImageUploader
              label="Preview Image"
              value={form.previewUrl}
              onChange={(url) => setForm({ ...form, previewUrl: url })}
              folder="fonts"
            />
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="font-category">Category</label>
              <input
                type="text"
                id="font-category"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value })
                }
                placeholder="e.g. serif, handwriting"
                className={inputClass}
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-body font-medium text-foreground" htmlFor="font-order">Display Order</label>
              <input
                type="number"
                id="font-order"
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
          {items.length} {items.length === 1 ? 'font' : 'fonts'}
        </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsBulkImporting(true)}>
              <Upload className="size-3.5" />
              Bulk import
            </Button>
            <Button variant="brand" onClick={openAdd}>
              <Plus className="size-3.5" />
              Add font
            </Button>
          </div>
      </div>

      {items.length === 0 ? (
        <Empty label="No fonts yet" />
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {items.map((item) => (
            <FontRow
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

function FontRow({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Font
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group flex items-center gap-4 px-5 py-3.5">
      <div className="flex-1 min-w-0">
        <p className="text-body font-medium text-foreground">{item.name}</p>
        <p className="text-caption text-muted-foreground">
          {item.familyName}
          {item.category ? ` . ${item.category}` : ''}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {item.fileUrl === 'pending' ? (
          <span className="flex items-center gap-1 text-caption text-warning-strong">
            <AlertCircle className="size-3" />
            Needs URL
          </span>
        ) : item.isActive ? (
          <span className="flex items-center gap-1 text-caption text-success-strong">
            <Eye className="size-3" />
            Active
          </span>
        ) : (
          <span className="flex items-center gap-1 text-caption text-muted-foreground">
            <EyeOff className="size-3" />
            Hidden
          </span>
        )}

        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-caption text-destructive">Delete?</span>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-caption font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-caption text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        ) : (
          <div className="flex gap-1 ">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
