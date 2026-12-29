import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ChevronRight,
  FolderTree,
} from 'lucide-react'
import {
  getAdminCategories,
  upsertAdminCategory,
  deleteAdminCategory,
} from '@/lib/admin-categories.functions'
import { percentText, pricesUpdated, rateToField } from '@/lib/commission'
import { ImageUploader } from '@/components/admin/image-uploader'
import { CommissionField } from '@/components/admin/shop/commission-field'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'
import { fieldClass } from '@/components/ui/input'
import { Page, PageHeader, EmptyState } from '@/components/admin/page'
import { Modal, PanelActions, PanelError } from '@/components/admin/panel'
import { toast } from '@/components/ui/sonner'

const inputClass =
  fieldClass

export const Route = createFileRoute('/_admin/shop/categories')({
  loader: () => getAdminCategories(),
  component: CategoriesPage,
})

type Category = Awaited<ReturnType<typeof getAdminCategories>>[number]

type FormState = {
  name: string
  description: string
  imageUrl: string
  parentId: string
  displayOrder: number
  isActive: boolean
  commissionPercent: string
}

const DEFAULT_FORM: FormState = {
  name: '',
  description: '',
  imageUrl: '',
  parentId: '',
  displayOrder: 0,
  isActive: true,
  commissionPercent: '',
}

function CategoriesPage() {
  const categories = Route.useLoaderData()
  const router = useRouter()
  const [editItem, setEditItem] = useState<Category | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)

  const topLevel = categories.filter((c) => !c.parentId)
  const parentRate = topLevel.find((c) => c.id === form.parentId)?.commissionPercent
  const childMap = new Map<string, Category[]>()
  for (const c of categories) {
    if (c.parentId) {
      const arr = childMap.get(c.parentId) ?? []
      arr.push(c)
      childMap.set(c.parentId, arr)
    }
  }

  function openAdd(parentId?: string) {
    setForm({ ...DEFAULT_FORM, parentId: parentId ?? '' })
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Category) {
    setForm({
      name: item.name,
      description: item.description ?? '',
      imageUrl: item.imageUrl ?? '',
      parentId: item.parentId ?? '',
      displayOrder: item.displayOrder ?? 0,
      isActive: item.isActive ?? true,
      commissionPercent: rateToField(item.commissionPercent),
    })
    setEditItem(item)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditItem(null)
    setNameError('')
    setSaveError('')
  }

  async function handleSave() {
    if (!form.name.trim()) return
    const lower = form.name.trim().toLowerCase()
    const dup = categories.some(
      (c) => c.name.toLowerCase() === lower && c.id !== editItem?.id,
    )
    if (dup) {
      setNameError('A category with this name already exists')
      return
    }
    setNameError('')
    setSaveError('')
    setIsPending(true)
    try {
      const { repriced } = await upsertAdminCategory({
        data: {
          id: editItem?.id,
          name: form.name.trim(),
          description: form.description || null,
          imageUrl: form.imageUrl || null,
          parentId: form.parentId || null,
          displayOrder: form.displayOrder,
          isActive: form.isActive,
          commissionPercent: form.commissionPercent || null,
        },
      })
      await router.invalidate()
      cancel()
      if (repriced > 0) toast.success(pricesUpdated(repriced))
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save category')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminCategory({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete category')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <Page>
      <PageHeader
        title="Categories"
        count={categories.length}
        description="Organize products into browsable categories"
        actions={
          <RequireRole>
            <Button variant="brand" onClick={() => openAdd()}>
              <Plus />
              Add category
            </Button>
          </RequireRole>
        }
      />

      <Modal
        open={isAdding}
        onClose={cancel}
        busy={isPending}
        title={editItem ? 'Edit category' : 'Add category'}
        footer={<PanelActions onCancel={cancel} onSave={handleSave} saving={isPending} disabled={!form.name} />}
      >
        <PanelError>{saveError}</PanelError>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value })
                    setNameError('')
                  }}
                  placeholder="e.g. Fragrances"
                  className={cn(inputClass, nameError && 'border-destructive')}
                />
                {nameError && (
                  <p className="text-caption text-destructive">{nameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground">Parent Category</label>
                <select
                  value={form.parentId}
                  onChange={(e) =>
                    setForm({ ...form, parentId: e.target.value })
                  }
                  className={fieldClass}
                >
                  <option value="">None (top-level)</option>
                  {topLevel
                    .filter((c) => c.id !== editItem?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-body font-medium text-foreground">Description</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Short description"
                  className={inputClass}
                />
              </div>
              <ImageUploader
                label="Image"
                value={form.imageUrl}
                onChange={(url) => setForm((prev) => ({ ...prev, imageUrl: url }))}
                folder="categories"
              />
              <div className="space-y-1.5">
                <label className="block text-body font-medium text-foreground">Display Order</label>
                <input
                  type="number"
                  value={form.displayOrder}
                  onChange={(e) =>
                    setForm({ ...form, displayOrder: Number(e.target.value) })
                  }
                  className={inputClass}
                />
              </div>
              <CommissionField
                value={form.commissionPercent}
                onChange={(commissionPercent) => setForm({ ...form, commissionPercent })}
                placeholder={parentRate ? `${Number(parentRate)}, from its parent` : undefined}
                help="For products with none of their own. It counts before the vendor’s. Saving updates their shop prices."
              />
            </div>
        <label className="mt-4 flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="size-4 accent-brand"
          />
          <span className="text-body text-foreground">Active</span>
        </label>
      </Modal>

      <div>
        {categories.length === 0 ? (
          <EmptyState icon={FolderTree} title="No categories yet" />
        ) : (
          <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-card">
            {topLevel.map((cat) => (
              <CategoryRow
                key={cat.id}
                category={cat}
                children={childMap.get(cat.id) ?? []}
                depth={0}
                onEdit={openEdit}
                onAddChild={(parentId) => openAdd(parentId)}
                onDelete={setConfirmDeleteId}
                confirmDeleteId={confirmDeleteId}
                onConfirmDelete={handleDelete}
                onCancelDelete={() => setConfirmDeleteId(null)}
                isPending={isPending}
              />
            ))}
          </div>
        )}
      </div>
    </Page>
  )
}

function CategoryRow({
  category,
  children,
  depth,
  onEdit,
  onAddChild,
  onDelete,
  confirmDeleteId,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  category: Category
  children: Category[]
  depth: number
  onEdit: (c: Category) => void
  onAddChild: (parentId: string) => void
  onDelete: (id: string) => void
  confirmDeleteId: string | null
  onConfirmDelete: (id: string) => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <>
      <div
        className="group flex items-center gap-3 px-5 py-3"
        style={{ paddingLeft: `${20 + depth * 24}px` }}
      >
        {depth > 0 && (
          <ChevronRight className="size-3 text-muted-foreground/40" />
        )}
        {category.imageUrl ? (
          <img
            src={category.imageUrl}
            alt={category.name}
            loading="lazy"
            decoding="async"
            className="size-8 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
            <FolderTree className="size-3.5 text-muted-foreground" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-body font-medium text-foreground">{category.name}</p>
          {category.description && (
            <p className="truncate text-caption text-muted-foreground">
              {category.description}
            </p>
          )}
        </div>

        {category.commissionPercent && (
          <span className="shrink-0 text-caption text-muted-foreground">{percentText(category.commissionPercent)} commission</span>
        )}

        {category.isActive ? (
          <Eye className="size-3.5 text-success" />
        ) : (
          <EyeOff className="size-3.5 text-muted-foreground/40" />
        )}

        {confirmDeleteId === category.id ? (
          <div className="flex items-center gap-2">
            <span className="text-caption text-destructive">
              Delete{children.length > 0 ? ` + ${children.length} sub` : ''}?
            </span>
            <button
              type="button"
              onClick={() => onConfirmDelete(category.id)}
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
          <RequireRole>
            <div className="flex gap-1 ">
              {depth === 0 && (
                <button
                  type="button"
                  onClick={() => onAddChild(category.id)}
                  title="Add sub-category"
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Plus className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(category)}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Pencil className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(category.id)}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </RequireRole>
        )}
      </div>
      {children.map((child) => (
        <CategoryRow
          key={child.id}
          category={child}
          children={[]}
          depth={depth + 1}
          onEdit={onEdit}
          onAddChild={onAddChild}
          onDelete={onDelete}
          confirmDeleteId={confirmDeleteId}
          onConfirmDelete={onConfirmDelete}
          onCancelDelete={onCancelDelete}
          isPending={isPending}
        />
      ))}
    </>
  )
}
