import { useState, lazy, Suspense } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import {
  getAdminSettingsData,
  upsertEmailTemplate,
  deleteEmailTemplate,
} from '@/lib/admin-settings.functions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { TemplateForm, TemplateVariable } from '@/components/admin/settings/template-editor'
import { toast } from '@/components/ui/sonner'

const TemplateEditor = lazy(() =>
  import('@/components/admin/settings/template-editor').then((m) => ({ default: m.TemplateEditor })),
)

type TemplateRow = Awaited<ReturnType<typeof getAdminSettingsData>>['templates'][number]

const EMPTY_TEMPLATE: TemplateForm = {
  slug: '',
  name: '',
  subject: '',
  htmlBody: '',
  textBody: '',
  variables: [],
  isActive: true,
}

export function TemplatesSection({ items }: { items: TemplateRow[] }) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<TemplateForm | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  function startAdd() {
    setEditItem({ ...EMPTY_TEMPLATE })
  }

  function startEdit(t: TemplateRow) {
    setEditItem({
      id: t.id,
      slug: t.slug,
      name: t.name,
      subject: t.subject,
      htmlBody: t.htmlBody,
      textBody: t.textBody ?? '',
      variables: (t.variables as TemplateVariable[]) ?? [],
      isActive: t.isActive ?? true,
    })
  }

  async function handleSave() {
    if (!editItem || !editItem.slug.trim() || !editItem.name.trim()) return
    setIsPending(true)
    try {
      await upsertEmailTemplate({
        data: {
          id: editItem.id,
          slug: editItem.slug.trim(),
          name: editItem.name.trim(),
          subject: editItem.subject.trim(),
          htmlBody: editItem.htmlBody,
          textBody: editItem.textBody.trim() || undefined,
          variables: editItem.variables,
          isActive: editItem.isActive,
        },
      })
      setEditItem(null)
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the template')
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteEmailTemplate({ data: { id } })
      setConfirmDeleteId(null)
      router.invalidate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the template')
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div>
      {editItem && (
        <Suspense fallback={null}>
          <TemplateEditor
            form={editItem}
            onChange={setEditItem}
            onSave={handleSave}
            onCancel={() => setEditItem(null)}
            isPending={isPending}
          />
        </Suspense>
      )}
      <div className="mb-4 flex items-center justify-between">
        <p className="text-body text-muted-foreground">
          {items.length} template{items.length !== 1 ? 's' : ''}
        </p>
        <Button variant="brand" onClick={startAdd}>
          <Plus className="size-3.5" />
          Add template
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center text-body text-muted-foreground">
          No email templates yet. Add one or run the seed script.
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {items.map((t) => (
            <div
              key={t.id}
              className="group flex items-center gap-4 px-5 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-body font-medium text-foreground">
                    {t.name}
                  </p>
                  <Badge variant={t.isActive ? 'secondary' : 'outline'} className="text-micro">
                    {t.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                <p className="mt-0.5 truncate text-caption text-muted-foreground">
                  <span className="font-mono">{t.slug}</span>
                  <span className="mx-1.5">·</span>
                  {t.subject}
                </p>
              </div>

              {confirmDeleteId === t.id ? (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1.5">
                  <p className="text-micro text-destructive">Delete?</p>
                  <Button
                    size="xs"
                    variant="destructive"
                    onClick={() => handleDelete(t.id)}
                    disabled={isPending}
                  >
                    Yes
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                    No
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1 ">
                  <Button size="icon-xs" variant="ghost" onClick={() => startEdit(t)}>
                    <Pencil className="size-3" />
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setConfirmDeleteId(t.id)}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
