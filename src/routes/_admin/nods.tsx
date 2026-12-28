import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  Search,
  FileText,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Trash2,
  ExternalLink,
  Send,
} from 'lucide-react'
import { getAdminNods, updateNodStatus } from '@/lib/admin-nods.functions'
import { cn, formatRelativeDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { RequireRole } from '@/components/admin/require-role'

export const Route = createFileRoute('/_admin/nods')({
  loader: () => getAdminNods({ data: {} }),
  component: AdminNodsPage,
})

type NodRow = Awaited<ReturnType<typeof getAdminNods>>['nods'][number]

function AdminNodsPage() {
  const initialData = Route.useLoaderData()
  const { user } = Route.useRouteContext()

  const [nodsList, setNodsList] = useState<NodRow[]>(initialData.nods)
  const [total, setTotal] = useState(initialData.total)
  const [page, setPage] = useState(initialData.page)
  const [totalPages, setTotalPages] = useState(initialData.totalPages)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const fetchNods = useCallback(
    async (opts?: { page?: number; status?: string }) => {
      setLoading(true)
      try {
        const effectiveStatus = opts?.status ?? statusFilter
        const result = await getAdminNods({
          data: {
            search: search.trim() || undefined,
            status: effectiveStatus !== 'all' ? effectiveStatus : undefined,
            page: opts?.page ?? 1,
          },
        })
        setNodsList(result.nods)
        setTotal(result.total)
        setPage(result.page)
        setTotalPages(result.totalPages)
      } finally {
        setLoading(false)
      }
    },
    [search, statusFilter],
  )

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchNods()
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchNods({ status: value })
  }

  const handleAction = async (nodId: string, action: 'hidden' | 'deleted') => {
    await updateNodStatus({ data: { nodId, status: action } })
    setNodsList((prev) =>
      prev.map((n) =>
        n.id === nodId
          ? { ...n, status: action === 'hidden' ? 'hidden' : 'deleted', hiddenFromWall: action === 'hidden' ? true : n.hiddenFromWall }
          : n,
      ),
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Nods</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total}
          </span>
        </div>
        {user.adminRole !== 'support_agent' && (
          <Button nativeButton={false} render={<Link to="/send-nods" />}>
            <Send />
            Send nods
          </Button>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search summary or message..."
            className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="pending_checkout">Pending Checkout</option>
          <option value="hidden">Hidden</option>
        </select>
      </div>

      <div className="mt-5 space-y-1">
        {loading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading...</p>
        ) : nodsList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
            <FileText className="size-8 text-muted-foreground/40" />
            <p className="mt-3 text-sm text-muted-foreground">No nods found.</p>
          </div>
        ) : (
          nodsList.map((nod) => (
            <div key={nod.id}>
              <NodRowItem
                nod={nod}
                expanded={expandedId === nod.id}
                onToggle={() => setExpandedId(expandedId === nod.id ? null : nod.id)}
              />
              {expandedId === nod.id && (
                <NodDetailPanel nod={nod} onAction={handleAction} />
              )}
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => fetchNods({ page: page - 1 })}
            disabled={page <= 1 || loading}
            className="rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs tabular-nums text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => fetchNods({ page: page + 1 })}
            disabled={page >= totalPages || loading}
            className="rounded-full border border-border bg-background px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}

function NodRowItem({ nod, expanded, onToggle }: { nod: NodRow; expanded: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex w-full items-center gap-4 rounded-xl border px-5 py-3.5 text-left transition-colors',
        expanded ? 'border-ring bg-muted/60' : 'border-border bg-card hover:bg-muted/40',
      )}
    >
      <FileText className="size-4 shrink-0 text-muted-foreground" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {nod.summary || 'Untitled nod'}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          From {nod.senderName ?? 'Unknown'} {nod.senderEmail && `(${nod.senderEmail})`}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <NodStatusBadge status={nod.status} hidden={nod.hiddenFromWall} />
      </div>

      <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">
        {formatRelativeDate(nod.publishedAt ?? nod.createdAt)}
      </span>

      {expanded ? (
        <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
      ) : (
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      )}
    </button>
  )
}

function NodDetailPanel({ nod, onAction }: { nod: NodRow; onAction: (nodId: string, action: 'hidden' | 'deleted') => void }) {
  const [confirming, setConfirming] = useState<'hidden' | 'deleted' | null>(null)

  return (
    <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Nod Details</h3>
            <div className="mt-2 space-y-1 text-xs">
              <p className="text-muted-foreground">
                Sender: <span className="text-foreground">{nod.senderName ?? 'Unknown'}</span>
              </p>
              <p className="text-muted-foreground">
                Status: <span className="font-medium text-foreground">{nod.status}</span>
                {nod.hiddenFromWall && <span className="ml-1 text-amber-600">(hidden from wall)</span>}
              </p>
              {nod.publishedAt && (
                <p className="text-muted-foreground">
                  Published: <span className="text-foreground">{new Date(nod.publishedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                </p>
              )}
            </div>
          </div>

          {nod.summary && (
            <div>
              <h4 className="text-xs font-semibold text-foreground">Summary</h4>
              <p className="mt-1 text-xs text-foreground/70">{nod.summary}</p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Actions</h3>

          {confirming ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-medium text-amber-800">
                {confirming === 'hidden' ? 'Hide this nod from the wall?' : 'Delete this nod?'}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => { onAction(nod.id, confirming); setConfirming(null) }}
                  className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  className="rounded-md border border-border px-3 py-1 text-xs text-foreground hover:bg-muted"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {nod.status !== 'hidden' && nod.status !== 'deleted' && (
                <RequireRole>
                  <button
                    type="button"
                    onClick={() => setConfirming('hidden')}
                    className="flex w-full items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-left text-xs transition-colors hover:bg-muted"
                  >
                    <EyeOff className="size-3.5 text-amber-600" />
                    <span className="font-medium text-foreground">Hide nod</span>
                  </button>
                </RequireRole>
              )}
              {nod.status !== 'deleted' && (
                <RequireRole>
                  <button
                    type="button"
                    onClick={() => setConfirming('deleted')}
                    className="flex w-full items-center gap-2 rounded-lg border border-red-200 px-4 py-2.5 text-left text-xs transition-colors hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5 text-red-600" />
                    <span className="font-medium text-foreground">Delete nod</span>
                  </button>
                </RequireRole>
              )}
              <a
                href={`${import.meta.env.VITE_THIRDNOD_URL ?? 'https://thirdnod.com'}/n/${nod.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-left text-xs transition-colors hover:bg-muted"
              >
                <ExternalLink className="size-3.5 text-muted-foreground" />
                <span className="font-medium text-foreground">View on Thirdnod</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function NodStatusBadge({ status, hidden }: { status: string | null; hidden: boolean | null }) {
  if (hidden) {
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Hidden</span>
  }
  switch (status) {
    case 'published':
      return <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700">Published</span>
    case 'draft':
      return <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">Draft</span>
    case 'pending_checkout':
      return <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">Checkout</span>
    case 'deleted':
      return <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">Deleted</span>
    default:
      return <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">{status}</span>
  }
}
