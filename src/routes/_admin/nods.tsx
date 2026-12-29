import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { FileText, EyeOff, Trash2, ExternalLink, Send } from 'lucide-react'
import { getAdminNods, updateNodStatus } from '@/lib/admin-nods.functions'
import { formatRelativeDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { RequireRole } from '@/components/admin/require-role'
import { filterClass } from '@/components/ui/input'
import { Page, PageHeader, Toolbar, SearchField, EmptyState, Pagination, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { SidePanel } from '@/components/admin/panel'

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
  const [openId, setOpenId] = useState<string | null>(null)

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

  const openNod = nodsList.find((n) => n.id === openId)

  return (
    <Page>
      <PageHeader
        title="Nods"
        count={total}
        actions={user.adminRole !== 'support_agent' && (
          <Button variant="brand" nativeButton={false} render={<Link to="/send-nods" />}>
            <Send />
            Send nods
          </Button>
        )}
      />

      <Toolbar>
        <SearchField value={search} onChange={setSearch} onSubmit={handleSearch} placeholder="Search summary or message..." />

        <select
          value={statusFilter}
          onChange={(e) => handleStatusFilterChange(e.target.value)}
          className={filterClass}
        >
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="pending_checkout">Pending Checkout</option>
          <option value="hidden">Hidden</option>
        </select>
      </Toolbar>

      {loading ? (
        <p className="py-16 text-center text-muted-foreground">Loading...</p>
      ) : nodsList.length === 0 ? (
        <EmptyState icon={FileText} title="No nods found" />
      ) : (
        <DataTable>
          <THead>
            <Th>Nod</Th>
            <Th>From</Th>
            <Th>Status</Th>
            <Th className="hidden lg:table-cell">Date</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {nodsList.map((nod) => (
              <OpenRow key={nod.id} selected={openId === nod.id} onOpen={() => setOpenId(nod.id)}>
                <Td className="max-w-xs truncate font-medium text-foreground">{nod.summary || 'Untitled nod'}</Td>
                <Td>
                  <p className="text-foreground">{nod.senderName ?? 'Unknown'}</p>
                  {nod.senderEmail && <p className="text-caption text-muted-foreground">{nod.senderEmail}</p>}
                </Td>
                <Td><NodStatusBadge status={nod.status} hidden={nod.hiddenFromWall} /></Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  {formatRelativeDate(nod.publishedAt ?? nod.createdAt)}
                </Td>
                <OpenCell label={`Open ${nod.summary || 'untitled nod'}`} onOpen={() => setOpenId(nod.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openNod !== undefined}
        onClose={() => setOpenId(null)}
        closeOnOutsideClick
        title={openNod?.summary || 'Untitled nod'}
        description={openNod && `From ${openNod.senderName ?? 'Unknown'}`}
      >
        {openNod && <NodDetailPanel key={openNod.id} nod={openNod} onAction={handleAction} />}
      </SidePanel>

      <Pagination page={page} totalPages={totalPages} loading={loading} onPage={(next) => fetchNods({ page: next })} />
    </Page>
  )
}

function NodDetailPanel({ nod, onAction }: { nod: NodRow; onAction: (nodId: string, action: 'hidden' | 'deleted') => void }) {
  const [confirming, setConfirming] = useState<'hidden' | 'deleted' | null>(null)

  return (
      <div className="space-y-6">
        <div className="space-y-3">
          <div>
            <h3 className="text-body font-semibold text-foreground">Nod Details</h3>
            <div className="mt-2 space-y-1 text-caption">
              <p className="text-muted-foreground">
                Sender: <span className="text-foreground">{nod.senderName ?? 'Unknown'}</span>
              </p>
              <p className="text-muted-foreground">
                Status: <span className="font-medium text-foreground">{nod.status}</span>
                {nod.hiddenFromWall && <span className="ml-1 text-warning-strong">(hidden from wall)</span>}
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
              <h4 className="text-caption font-semibold text-foreground">Summary</h4>
              <p className="mt-1 text-caption text-foreground/70">{nod.summary}</p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-body font-semibold text-foreground">Actions</h3>

          {confirming ? (
            <div className="rounded-lg border border-warning/30 bg-warning-soft p-3">
              <p className="text-caption font-medium text-warning-strong">
                {confirming === 'hidden' ? 'Hide this nod from the wall?' : 'Delete this nod?'}
              </p>
              <div className="mt-2 flex gap-2">
                <Button
                  type="button"
                  onClick={() => { onAction(nod.id, confirming); setConfirming(null) }}
                  variant="brand" size="sm"
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  onClick={() => setConfirming(null)}
                  variant="outline" size="sm"
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {nod.status !== 'hidden' && nod.status !== 'deleted' && (
                <RequireRole>
                  <button
                    type="button"
                    onClick={() => setConfirming('hidden')}
                    className="flex w-full items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-left text-caption transition-colors hover:bg-muted"
                  >
                    <EyeOff className="size-3.5 text-warning-strong" />
                    <span className="font-medium text-foreground">Hide nod</span>
                  </button>
                </RequireRole>
              )}
              {nod.status !== 'deleted' && (
                <RequireRole>
                  <button
                    type="button"
                    onClick={() => setConfirming('deleted')}
                    className="flex w-full items-center gap-2 rounded-lg border border-destructive/30 px-4 py-2.5 text-left text-caption transition-colors hover:bg-destructive-soft"
                  >
                    <Trash2 className="size-3.5 text-destructive-strong" />
                    <span className="font-medium text-foreground">Delete nod</span>
                  </button>
                </RequireRole>
              )}
              <a
                href={`${import.meta.env.VITE_THIRDNOD_URL ?? 'https://thirdnod.com'}/n/${nod.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-left text-caption transition-colors hover:bg-muted"
              >
                <ExternalLink className="size-3.5 text-muted-foreground" />
                <span className="font-medium text-foreground">View on Thirdnod</span>
              </a>
            </div>
          )}
        </div>
      </div>
  )
}

function NodStatusBadge({ status, hidden }: { status: string | null; hidden: boolean | null }) {
  if (hidden) {
    return <span className="rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-strong">Hidden</span>
  }
  switch (status) {
    case 'published':
      return <span className="rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-strong">Published</span>
    case 'draft':
      return <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">Draft</span>
    case 'pending_checkout':
      return <span className="rounded-full bg-info-soft px-2 py-0.5 text-micro font-medium text-info-strong">Checkout</span>
    case 'deleted':
      return <span className="rounded-full bg-destructive-soft px-2 py-0.5 text-micro font-medium text-destructive-strong">Deleted</span>
    default:
      return <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">{status}</span>
  }
}
