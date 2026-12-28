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
import { ImageUploader } from '@/components/admin/image-uploader'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RequireRole } from '@/components/admin/require-role'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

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
}

const DEFAULT_FORM: FormState = {
  name: '',
  description: '',
  imageUrl: '',
  parentId: '',
  displayOrder: 0,
  isActive: true,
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
      await upsertAdminCategory({
        data: {
          id: editItem?.id,
          name: form.name.trim(),
          description: form.description || null,
          imageUrl: form.imageUrl || null,
          parentId: form.parentId || null,
          displayOrder: form.displayOrder,
          isActive: form.isActive,
        },
      })
      await router.invalidate()
      cancel()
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
      setSaveError(err instanceof Error ? err.message : 'Failed to delete category')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Categories
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Organize products into browsable categories
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        {isAdding && (
          <div className="mb-6 rounded-xl border border-border bg-card p-6">
            <h3 className="mb-4 text-sm font-semibold text-foreground">
              {editItem ? 'Edit Category' : 'Add Category'}
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Name *</label>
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
                  <p className="text-xs text-destructive">{nameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Parent Category</label>
                <select
                  value={form.parentId}
                  onChange={(e) =>
                    setForm({ ...form, parentId: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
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
              <div className="col-span-2 space-y-1.5">
                <label className="text-sm font-medium text-foreground">Description</label>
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
                <label className="text-sm font-medium text-foreground">Display Order</label>
                <input
                  type="number"
                  value={form.displayOrder}
                  onChange={(e) =>
                    setForm({ ...form, displayOrder: Number(e.target.value) })
                  }
                  className={inputClass}
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.checked })
                  }
                  className="rounded border-border"
                />
                <span className="text-sm text-foreground">Active</span>
              </label>
              {saveError && (
                <p className="text-xs text-destructive">{saveError}</p>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={cancel} disabled={isPending}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={isPending || !form.name}
                >
                  {isPending ? 'Saving…' : 'Save'}
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            {categories.length}{' '}
            {categories.length === 1 ? 'category' : 'categories'}
          </p>
          {!isAdding && (
            <RequireRole>
              <Button size="sm" onClick={() => openAdd()} className="gap-1.5">
                <Plus className="size-3.5" />
                Add category
              </Button>
            </RequireRole>
          )}
        </div>

        {categories.length === 0 && !isAdding ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <div className="text-center">
              <FolderTree className="mx-auto mb-1 size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                No categories yet
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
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
    </div>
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
          <p className="text-sm font-medium text-foreground">{category.name}</p>
          {category.description && (
            <p className="truncate text-xs text-muted-foreground">
              {category.description}
            </p>
          )}
        </div>

        {category.isActive ? (
          <Eye className="size-3.5 text-emerald-500" />
        ) : (
          <EyeOff className="size-3.5 text-muted-foreground/40" />
        )}

        {confirmDeleteId === category.id ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-destructive">
              Delete{children.length > 0 ? ` + ${children.length} sub` : ''}?
            </span>
            <button
              type="button"
              onClick={() => onConfirmDelete(category.id)}
              disabled={isPending}
              className="text-xs font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-xs text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        ) : (
          <RequireRole>
            <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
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
