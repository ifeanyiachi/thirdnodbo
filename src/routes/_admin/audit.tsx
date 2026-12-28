import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import {
  Search,
  ChevronDown,
  ChevronUp,
  Clock,
  User,
  FileText,
  Plus,
  Trash2,
  X,
  Filter,
  StickyNote,
} from 'lucide-react'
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
  create: 'bg-green-100 text-green-700',
  update: 'bg-blue-100 text-blue-700',
  delete: 'bg-red-100 text-red-700',
  toggle: 'bg-yellow-100 text-yellow-700',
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
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold">Audit Log</h1>
          <p className="text-xs text-muted-foreground">
            Admin activity log and internal notes
          </p>
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-0.5">
          <button
            onClick={() => setTab('logs')}
            className={cn(
              'rounded-md px-3 py-1 text-xs font-medium transition-colors',
              tab === 'logs'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Clock className="mr-1.5 inline size-3" />
            Activity Log
          </button>
          <button
            onClick={() => setTab('notes')}
            className={cn(
              'rounded-md px-3 py-1 text-xs font-medium transition-colors',
              tab === 'notes'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <StickyNote className="mr-1.5 inline size-3" />
            Internal Notes
          </button>
        </div>
      </div>

      {tab === 'logs' ? (
        <LogsTab initialData={initialLogs} filterOptions={filterOptions} />
      ) : (
        <NotesTab />
      )}
    </div>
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
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Search + filters bar */}
      <div className="shrink-0 space-y-3 border-b border-border px-6 py-3">
        <div className="flex items-center gap-3">
          <form onSubmit={handleSearch} className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actions…"
              className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
            />
          </form>
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors',
              showFilters || hasActiveFilters
                ? 'border-foreground/20 bg-foreground/5 text-foreground'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            <Filter className="size-3" />
            Filters
            {hasActiveFilters && (
              <span className="ml-1 flex size-4 items-center justify-center rounded-full bg-foreground text-[9px] text-background">
                !
              </span>
            )}
          </button>
          <span className="text-xs text-muted-foreground">
            {total.toLocaleString()} entries
          </span>
        </div>

        {showFilters && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
                Action
              </label>
              <select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { action: e.target.value } })
                }}
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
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
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
                Target
              </label>
              <select
                value={targetTypeFilter}
                onChange={(e) => {
                  setTargetTypeFilter(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { targetType: e.target.value } })
                }}
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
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
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
                Admin
              </label>
              <select
                value={adminFilter}
                onChange={(e) => {
                  setAdminFilter(e.target.value)
                  setExpandedId(null)
                  fetchLogs({ changed: { adminId: e.target.value } })
                }}
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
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
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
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
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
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
                className="h-8 rounded-md border border-border bg-background px-2 text-xs"
              />
            </div>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-muted/80 text-left text-xs font-medium text-muted-foreground backdrop-blur">
            <tr>
              <th className="px-6 py-2 font-medium">Time</th>
              <th className="px-3 py-2 font-medium">Admin</th>
              <th className="px-3 py-2 font-medium">Action</th>
              <th className="px-3 py-2 font-medium">Target</th>
              <th className="w-8 px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.length === 0 && (
              <tr>
                <td colSpan={5} className="py-16 text-center text-sm text-muted-foreground">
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
          </tbody>
        </table>

        {hasMore && (
          <div className="flex justify-center border-t border-border py-4">
            <button
              onClick={() => fetchLogs({ offset: nextOffset ?? 0, append: true })}
              disabled={loading}
              className="rounded-md bg-muted px-4 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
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
        <td className="whitespace-nowrap px-6 py-2.5 text-xs text-muted-foreground">
          <Clock className="mr-1 inline size-3" />
          {log.createdAt
            ? formatRelativeDate(log.createdAt)
            : '—'}
        </td>
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <User className="size-3 shrink-0 text-muted-foreground" />
            <span className="text-xs">{log.adminName || log.adminEmail || 'Unknown'}</span>
          </div>
        </td>
        <td className="px-3 py-2.5">
          <span
            className={cn(
              'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold',
              getActionColor(log.action),
            )}
          >
            {log.action.replace(/_/g, ' ')}
          </span>
        </td>
        <td className="px-3 py-2.5">
          <span className="text-xs text-muted-foreground">
            {log.targetType.replace(/_/g, ' ')}
          </span>
          {log.targetId && (
            <span className="ml-1.5 font-mono text-[10px] text-muted-foreground/60">
              {log.targetId.slice(0, 8)}…
            </span>
          )}
        </td>
        <td className="px-3 py-2.5 text-right">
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
            <div className="grid max-w-2xl grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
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
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="shrink-0 space-y-3 border-b border-border px-6 py-3">
        <div className="flex items-center gap-3">
          <form onSubmit={handleSearch} className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes…"
              className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
            />
          </form>
          <select
            value={targetTypeFilter}
            onChange={(e) => {
              setTargetTypeFilter(e.target.value)
              fetchNotes({ targetType: e.target.value })
            }}
            className="h-8 rounded-md border border-border bg-background px-2 text-xs"
          >
            <option value="all">All targets</option>
            <option value="user">User</option>
            <option value="order">Order</option>
            <option value="nod">Nod</option>
            <option value="workspace">Workspace</option>
            <option value="product">Product</option>
          </select>
          <button
            onClick={openCreateForm}
            className="flex h-8 items-center gap-1.5 rounded-md bg-foreground px-3 text-xs font-medium text-background hover:bg-foreground/90"
          >
            <Plus className="size-3" />
            Add Note
          </button>
          <span className="text-xs text-muted-foreground">{total} notes</span>
        </div>
      </div>

      {showForm && (
        <div className="shrink-0 border-b border-border bg-muted/30 px-6 py-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">
              {editingNote ? 'Edit Note' : 'New Internal Note'}
            </h3>
            <button
              onClick={() => setShowForm(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
                Target Type
              </label>
              <input
                value={formTargetType}
                onChange={(e) => setFormTargetType(e.target.value)}
                placeholder="e.g. user, order, nod"
                disabled={!!editingNote}
                className="h-8 w-full rounded-md border border-border bg-background px-3 text-sm disabled:opacity-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
                Target ID
              </label>
              <input
                value={formTargetId}
                onChange={(e) => setFormTargetId(e.target.value)}
                placeholder="UUID of the target entity"
                disabled={!!editingNote}
                className="h-8 w-full rounded-md border border-border bg-background px-3 font-mono text-sm disabled:opacity-50"
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
              Note Content
            </label>
            <textarea
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              rows={3}
              placeholder="Write your internal note here…"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              onClick={() => setShowForm(false)}
              className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !formContent.trim() || !formTargetType.trim() || !formTargetId.trim()}
              className="rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:bg-foreground/90 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingNote ? 'Update' : 'Save'}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {items.length === 0 && loaded && (
          <div className="py-16 text-center text-sm text-muted-foreground">
            No internal notes found
          </div>
        )}
        <div className="divide-y divide-border">
          {items.map((note) => (
            <div key={note.id} className="px-6 py-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <User className="size-3" />
                    <span>{note.adminName || note.adminEmail || 'Unknown'}</span>
                    <span>·</span>
                    <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold">
                      {note.targetType.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground/60">
                      {note.targetId.slice(0, 8)}…
                    </span>
                    <span>·</span>
                    <span>
                      {note.createdAt ? formatRelativeDate(note.createdAt) : '—'}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{note.content}</p>
                </div>
                {(canChangeAnyNote || note.adminId === user.id) && (
                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => openEditForm(note)}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Edit"
                    >
                      <FileText className="size-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(note.id)}
                      className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {hasMore && (
          <div className="flex justify-center border-t border-border py-4">
            <button
              onClick={() => fetchNotes({ offset: nextOffset ?? 0, append: true })}
              disabled={loading}
              className="rounded-md bg-muted px-4 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
