import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { ChevronDown, ChevronUp, Clock, User, Plus, Trash2, X, Filter, StickyNote, Pencil } from 'lucide-react'
import {
  getAdminAuditLogs,
  getAuditFilterOptions,
  getAdminInternalNotes,
  upsertAdminInternalNote,
  deleteAdminInternalNote,
} from '@/lib/admin-audit.functions'
import { toast } from '@/components/ui/sonner'
import { Route as AdminRoute } from '@/routes/_admin'
import { useHasRole } from '@/components/admin/require-role'
import { cn, formatRelativeDate } from '@/lib/utils'
import { fieldClass, filterClass, textareaFieldClass } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { SearchField, LoadMore, Page, PageHeader, Toolbar, EmptyState, DataTable, THead, Th, TBody } from '@/components/admin/page'
import { Modal, PanelActions } from '@/components/admin/panel'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export const Route = createFileRoute('/_admin/audit')({
  loader: async () => {
    const [logs, filters] = await Promise.all([
      getAdminAuditLogs({ data: {} }),
      getAuditFilterOptions(),
    ])
    return { logs, filters }
  },
  component: AuditPage,
})

type LogRow = Awaited<ReturnType<typeof getAdminAuditLogs>>['items'][number]
type NoteRow = Awaited<ReturnType<typeof getAdminInternalNotes>>['items'][number]
type LogFilters = {
  search: string
  action: string
  targetType: string
  adminId: string
  dateFrom: string
  dateTo: string
}
type FilterOptions = Awaited<ReturnType<typeof getAuditFilterOptions>>

const ACTION_COLORS: Record<string, string> = {
  create: 'bg-success-soft text-success-strong',
  update: 'bg-info-soft text-info-strong',
  delete: 'bg-destructive-soft text-destructive-strong',
  toggle: 'bg-warning-soft text-warning-strong',
}

function getActionColor(action: string): string {
  for (const [key, color] of Object.entries(ACTION_COLORS)) {
    if (action.startsWith(key)) return color
  }
  return 'bg-muted text-muted-foreground'
}

function AuditPage() {
  const { logs: initialLogs, filters: filterOptions } = Route.useLoaderData()
  const [tab, setTab] = useState<'logs' | 'notes'>('logs')

  return (
    <Page>
      <PageHeader title="Audit log" description="What admins did, and their internal notes" />

      <Tabs value={tab} onValueChange={(next) => setTab(next as 'logs' | 'notes')} className="mt-5">
        <TabsList variant="line">
          <TabsTrigger value="logs"><Clock />Activity</TabsTrigger>
          <TabsTrigger value="notes"><StickyNote />Internal notes</TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'logs' ? (
        <LogsTab initialData={initialLogs} filterOptions={filterOptions} />
      ) : (
        <NotesTab />
      )}
    </Page>
  )
}

/* ── Logs Tab ── */

function LogsTab({
  initialData,
  filterOptions,
}: {
  initialData: Awaited<ReturnType<typeof getAdminAuditLogs>>
  filterOptions: FilterOptions
}) {
  const [items, setItems] = useState<LogRow[]>(initialData.items)
  const [total, setTotal] = useState(initialData.total)
  const [hasMore, setHasMore] = useState(initialData.hasMore)
  const [nextOffset, setNextOffset] = useState(initialData.nextOffset)

  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [targetTypeFilter, setTargetTypeFilter] = useState('all')
  const [adminFilter, setAdminFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  // State set in the same event is not visible here yet, so a changed filter is passed in.
  const fetchLogs = async (opts?: {
    offset?: number
    append?: boolean
    changed?: Partial<LogFilters>
  }) => {
    const filters: LogFilters = {
      search,
      action: actionFilter,
      targetType: targetTypeFilter,
      adminId: adminFilter,
      dateFrom,
      dateTo,
      ...opts?.changed,
    }
    setLoading(true)
    try {
      const result = await getAdminAuditLogs({
        data: {
          search: filters.search.trim() || undefined,
          action: filters.action !== 'all' ? filters.action : undefined,
          targetType: filters.targetType !== 'all' ? filters.targetType : undefined,
          adminId: filters.adminId !== 'all' ? filters.adminId : undefined,
          dateFrom: filters.dateFrom || undefined,
          dateTo: filters.dateTo || undefined,
          offset: opts?.offset ?? 0,
        },
      })
      if (opts?.append) {
        setItems((prev) => [...prev, ...result.items])
      } else {
        setItems(result.items)
      }
      setTotal(result.total)
      setHasMore(result.hasMore)
      setNextOffset(result.nextOffset)
    } catch {
      toast.error('Could not load the activity log')
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setExpandedId(null)
    fetchLogs()
  }

  const clearFilters = () => {
    setSearch('')
    setActionFilter('all')
    setTargetTypeFilter('all')
    setAdminFilter('all')
    setDateFrom('')
    setDateTo('')
    setExpandedId(null)
    fetchLogs({
      changed: { search: '', action: 'all', targetType: 'all', adminId: 'all', dateFrom: '', dateTo: '' },
    })
  }

  const hasActiveFilters =
    actionFilter !== 'all' ||
    targetTypeFilter !== 'all' ||
    adminFilter !== 'all' ||
    dateFrom ||
    dateTo

  return (
    <div>
      <div className="mt-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search actions…" />
          <Button variant="outline" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
            <Filter />
            Filters{hasActiveFilters && ' (on)'}
          </Button>
          <span className="text-caption text-muted-foreground">
            {total.toLocaleString()} entries
          </span>
        </div>

        {showFilters && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                Action
              </label>
              <select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { action: e.target.value } })
                }}
                className={filterClass}
              >
                <option value="all">All actions</option>
                {filterOptions.actions.map((a) => (
                  <option key={a} value={a}>
                    {a.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                Target
              </label>
              <select
                value={targetTypeFilter}
                onChange={(e) => {
                  setTargetTypeFilter(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { targetType: e.target.value } })
                }}
                className={filterClass}
              >
                <option value="all">All targets</option>
                {filterOptions.targetTypes.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                Admin
              </label>
              <select
                value={adminFilter}
                onChange={(e) => {
                  setAdminFilter(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { adminId: e.target.value } })
                }}
                className={filterClass}
              >
                <option value="all">All admins</option>
                {filterOptions.admins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name || a.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { dateFrom: e.target.value } })
                }}
                className={filterClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { dateTo: e.target.value } })
                }}
                className={filterClass}
              />
            </div>
            {hasActiveFilters && (
              <Button variant="ghost" onClick={clearFilters}>
                <X />
                Clear
              </Button>
            )}
          </div>
        )}
      </div>

        <DataTable>
          <THead>
            <Th>Time</Th>
            <Th>Admin</Th>
            <Th>Action</Th>
            <Th>Target</Th>
            <Th><span className="sr-only">Details</span></Th>
          </THead>
          <TBody>
            {items.length === 0 && (
              <tr>
                <td colSpan={5} className="py-16 text-center text-body text-muted-foreground">
                  {loading ? 'Loading…' : 'No audit log entries found'}
                </td>
              </tr>
            )}
            {items.map((log) => (
              <LogEntry
                key={log.id}
                log={log}
                expanded={expandedId === log.id}
                onToggle={() =>
                  setExpandedId(expandedId === log.id ? null : log.id)
                }
              />
            ))}
          </TBody>
        </DataTable>

        {hasMore && <LoadMore loading={loading} onClick={() => fetchLogs({ offset: nextOffset ?? 0, append: true })} />}
    </div>
  )
}

function LogEntry({
  log,
  expanded,
  onToggle,
}: {
  log: LogRow
  expanded: boolean
  onToggle: () => void
}) {
  const details =
    log.details && typeof log.details === 'object' && Object.keys(log.details as object).length > 0
      ? (log.details as Record<string, unknown>)
      : null

  return (
    <>
      <tr
        onClick={details ? onToggle : undefined}
        className={cn(
          'transition-colors',
          details && 'cursor-pointer hover:bg-muted/40',
          expanded && 'bg-muted/30',
        )}
      >
        <td className="whitespace-nowrap px-4 py-3 text-body-sm text-muted-foreground">
          <Clock className="mr-1 inline size-3" />
          {log.createdAt
            ? formatRelativeDate(log.createdAt)
            : '—'}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1.5">
            <User className="size-3 shrink-0 text-muted-foreground" />
            <span className="text-caption">{log.adminName || log.adminEmail || 'Unknown'}</span>
          </div>
        </td>
        <td className="px-4 py-3">
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-micro font-semibold',
              getActionColor(log.action),
            )}
          >
            {log.action.replace(/_/g, ' ')}
          </span>
        </td>
        <td className="px-4 py-3">
          <span className="text-caption text-muted-foreground">
            {log.targetType.replace(/_/g, ' ')}
          </span>
          {log.targetId && (
            <span className="ml-1.5 font-mono text-micro text-muted-foreground/60">
              {log.targetId.slice(0, 8)}…
            </span>
          )}
        </td>
        <td className="px-4 py-3 text-right">
          {details && (
            expanded ? (
              <ChevronUp className="inline size-3.5 text-muted-foreground" />
            ) : (
              <ChevronDown className="inline size-3.5 text-muted-foreground" />
            )
          )}
        </td>
      </tr>
      {expanded && details && (
        <tr>
          <td colSpan={5} className="bg-muted/20 px-6 py-3">
            <div className="grid max-w-2xl grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-caption">
              {Object.entries(details).map(([key, value]) => (
                <DetailRow key={key} label={key} value={value} />
              ))}
              {log.ipAddress && (
                <DetailRow label="IP address" value={log.ipAddress} />
              )}
              {log.createdAt && (
                <DetailRow
                  label="Exact time"
                  value={new Date(log.createdAt).toLocaleString()}
                />
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

const showValue = (value: unknown) =>
  value === null || value === undefined || value === '' ? 'empty' : typeof value === 'object' ? JSON.stringify(value) : String(value)

function DetailRow({ label, value }: { label: string; value: unknown }) {
  const display =
    value === null || value === undefined
      ? '—'
      : typeof value === 'object'
        ? 'from' in value && 'to' in value
          ? `${showValue(value.from)} → ${showValue(value.to)}`
          : JSON.stringify(value)
        : String(value)

  return (
    <>
      <span className="text-muted-foreground">{label.replace(/_/g, ' ')}</span>
      <span className="break-words text-foreground">{display}</span>
    </>
  )
}

/* ── Notes Tab ── */

function NotesTab() {
  const { user } = AdminRoute.useRouteContext()
  const canChangeAnyNote = useHasRole('admin')
  const [items, setItems] = useState<NoteRow[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loaded, setLoaded] = useState(false)

  const [search, setSearch] = useState('')
  const [targetTypeFilter, setTargetTypeFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editingNote, setEditingNote] = useState<NoteRow | null>(null)

  const [formTargetType, setFormTargetType] = useState('')
  const [formTargetId, setFormTargetId] = useState('')
  const [formContent, setFormContent] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchNotes = async (opts?: { offset?: number; append?: boolean; targetType?: string }) => {
    const targetType = opts?.targetType ?? targetTypeFilter
    setLoading(true)
    try {
      const result = await getAdminInternalNotes({
        data: {
          search: search.trim() || undefined,
          targetType: targetType !== 'all' ? targetType : undefined,
          offset: opts?.offset ?? 0,
        },
      })
      if (opts?.append) {
        setItems((prev) => [...prev, ...result.items])
      } else {
        setItems(result.items)
      }
      setTotal(result.total)
      setHasMore(result.hasMore)
      setNextOffset(result.nextOffset)
      setLoaded(true)
    } catch {
      toast.error('Could not load the notes')
    } finally {
      setLoading(false)
    }
  }

  // Load once when the tab opens. Later loads come from the search, filter and form.
  useEffect(() => {
    void fetchNotes()
  }, [])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchNotes()
  }

  const openCreateForm = () => {
    setEditingNote(null)
    setFormTargetType('')
    setFormTargetId('')
    setFormContent('')
    setShowForm(true)
  }

  const openEditForm = (note: NoteRow) => {
    setEditingNote(note)
    setFormTargetType(note.targetType)
    setFormTargetId(note.targetId)
    setFormContent(note.content)
    setShowForm(true)
  }

  const handleSave = async () => {
    if (!formContent.trim() || !formTargetType.trim() || !formTargetId.trim()) return
    setSaving(true)
    try {
      await upsertAdminInternalNote({
        data: {
          id: editingNote?.id,
          targetType: formTargetType.trim(),
          targetId: formTargetId.trim(),
          content: formContent.trim(),
        },
      })
      setShowForm(false)
      fetchNotes()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the note')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this note?')) return
    try {
      await deleteAdminInternalNote({ data: { id } })
      fetchNotes()
    } catch {
      toast.error('Could not delete the note')
    }
  }

  return (
    <div>
        <Toolbar>
          <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search notes…" />
          <select
            value={targetTypeFilter}
            onChange={(e) => {
              setTargetTypeFilter(e.target.value)
              fetchNotes({ targetType: e.target.value })
            }}
            className={filterClass}
          >
            <option value="all">All targets</option>
            <option value="user">User</option>
            <option value="order">Order</option>
            <option value="nod">Nod</option>
            <option value="workspace">Workspace</option>
            <option value="product">Product</option>
          </select>
          <span className="text-body-sm text-muted-foreground">{total} notes</span>
          <Button onClick={openCreateForm} variant="brand" className="ml-auto">
            <Plus />
            Add note
          </Button>
        </Toolbar>

      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        busy={saving}
        title={editingNote ? 'Edit note' : 'Add note'}
        footer={
          <PanelActions
            onCancel={() => setShowForm(false)}
            onSave={handleSave}
            saving={saving}
            disabled={!formContent.trim() || !formTargetType.trim() || !formTargetId.trim()}
          />
        }
      >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                Target Type
              </label>
              <input
                value={formTargetType}
                onChange={(e) => setFormTargetType(e.target.value)}
                placeholder="e.g. user, order, nod"
                disabled={!!editingNote}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-body-sm font-medium text-foreground">
                Target ID
              </label>
              <input
                value={formTargetId}
                onChange={(e) => setFormTargetId(e.target.value)}
                placeholder="UUID of the target entity"
                disabled={!!editingNote}
                className={cn(fieldClass, 'font-mono')}
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="mb-1 block text-body-sm font-medium text-foreground">
              Note Content
            </label>
            <textarea
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              rows={3}
              placeholder="Write your internal note here…"
              className={textareaFieldClass}
            />
          </div>
      </Modal>

        {items.length === 0 && loaded && <EmptyState icon={StickyNote} title="No notes found" />}
        {items.length > 0 && <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-card">
          {items.map((note) => (
            <div key={note.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-caption text-muted-foreground">
                    <User className="size-3" />
                    <span>{note.adminName || note.adminEmail || 'Unknown'}</span>
                    <span>·</span>
                    <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-micro font-semibold">
                      {note.targetType.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-micro text-muted-foreground/60">
                      {note.targetId.slice(0, 8)}…
                    </span>
                    <span>·</span>
                    <span>
                      {note.createdAt ? formatRelativeDate(note.createdAt) : '—'}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-body">{note.content}</p>
                </div>
                {(canChangeAnyNote || note.adminId === user.id) && (
                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => openEditForm(note)}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Edit"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(note.id)}
                      className="rounded p-1 text-muted-foreground hover:bg-destructive-soft hover:text-destructive-strong"
                      title="Delete"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>}

        {hasMore && <LoadMore loading={loading} onClick={() => fetchNotes({ offset: nextOffset ?? 0, append: true })} />}
    </div>
  )
}
