import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import { AlertTriangle, CheckCircle, XCircle, EyeOff, Trash2, Ban, MessageCircle } from 'lucide-react'
import {
  getFlaggedNods,
  reviewFlagReport,
} from '@/lib/admin-moderation.functions'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui/sonner'
import { textareaFieldClass } from '@/components/ui/input'
import { Page, PageHeader, EmptyState, DataTable, THead, Th, TBody, Td, OpenRow, OpenCell } from '@/components/admin/page'
import { SidePanel } from '@/components/admin/panel'
import { chipVariants } from '@/components/ui/chip'

export const Route = createFileRoute('/_admin/moderation')({
  loader: () => getFlaggedNods({ data: {} }),
  component: ModerationPage,
})

type FlagRowData = Awaited<ReturnType<typeof getFlaggedNods>>['items'][number]

function ModerationPage() {
  const initialData = Route.useLoaderData()

  const [flags, setFlags] = useState<FlagRowData[]>(initialData.items)
  const [total, setTotal] = useState(initialData.total)
  const [statusFilter, setStatusFilter] = useState('pending')
  const [loading, setLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const fetchFlags = useCallback(
    async (status?: string) => {
      setLoading(true)
      try {
        const result = await getFlaggedNods({
          data: { status: status ?? statusFilter },
        })
        setFlags(result.items)
        setTotal(result.total)
      } finally {
        setLoading(false)
      }
    },
    [statusFilter],
  )

  const handleFilterChange = (status: string) => {
    setStatusFilter(status)
    fetchFlags(status)
  }

  const handleReview = async (
    flagId: string,
    action: 'dismiss' | 'hide' | 'delete' | 'warn_sender' | 'suspend_sender',
    actionNote?: string,
  ) => {
    await reviewFlagReport({ data: { flagId, action, actionNote } })
    setFlags((prev) => prev.filter((f) => f.id !== flagId))
    setTotal((prev: number) => Math.max(0, prev - 1))
    setOpenId(null)
  }

  const openFlag = flags.find((f) => f.id === openId)

  return (
    <Page>
      <PageHeader title="Moderation" count={total} description="Nods people have reported" />

      <div role="group" aria-label="Show" className="mt-5 flex flex-wrap gap-2">
        {(['pending', 'action_taken', 'dismissed', 'all'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={statusFilter === s}
            onClick={() => handleFilterChange(s)}
            className={chipVariants({ selected: statusFilter === s })}
          >
            {s === 'pending' ? 'Pending' : s === 'action_taken' ? 'Actioned' : s === 'dismissed' ? 'Dismissed' : 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-16 text-center text-muted-foreground">Loading...</p>
      ) : flags.length === 0 ? (
        statusFilter === 'pending' ? (
          <EmptyState icon={CheckCircle} title="All clear" description="No pending reports to review." />
        ) : (
          <EmptyState icon={AlertTriangle} title="No reports found" />
        )
      ) : (
        <DataTable>
          <THead>
            <Th>Report</Th>
            <Th className="hidden sm:table-cell">Reported by</Th>
            <Th className="hidden sm:table-cell">Sender</Th>
            <Th>Status</Th>
            <Th className="hidden lg:table-cell">Date</Th>
            <Th><span className="sr-only">Open</span></Th>
          </THead>
          <TBody>
            {flags.map((flag) => (
              <OpenRow key={flag.id} selected={openId === flag.id} onOpen={() => setOpenId(flag.id)}>
                <Td>
                  <div className="flex items-center gap-3">
                    <ReasonIcon reason={flag.reason} />
                    <div>
                      <p className="font-medium text-foreground">{reasonLabel(flag.reason)}</p>
                      {flag.recipientName && <p className="text-caption text-muted-foreground">Nod for {flag.recipientName}</p>}
                    </div>
                  </div>
                </Td>
                <Td className="hidden text-muted-foreground sm:table-cell">{flag.reporterName ?? 'Unknown'}</Td>
                <Td className="hidden text-muted-foreground sm:table-cell">{flag.senderName ?? 'Unknown'}</Td>
                <Td><FlagStatusBadge status={flag.status} actionTaken={flag.actionTaken} /></Td>
                <Td className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                  {flag.createdAt
                    ? new Date(flag.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    : '—'}
                </Td>
                <OpenCell label={`Open report: ${reasonLabel(flag.reason)}`} onOpen={() => setOpenId(flag.id)} />
              </OpenRow>
            ))}
          </TBody>
        </DataTable>
      )}

      <SidePanel
        open={openFlag !== undefined}
        onClose={() => setOpenId(null)}
        title={openFlag ? reasonLabel(openFlag.reason) : 'Report'}
        description={openFlag && `Reported by ${openFlag.reporterName ?? 'Unknown'} · Sent by ${openFlag.senderName ?? 'Unknown'}`}
      >
        {openFlag && <FlagDetailPanel key={openFlag.id} flag={openFlag} onReview={handleReview} />}
      </SidePanel>
    </Page>
  )
}

function reasonLabel(reason: string | null) {
  if (reason === 'inappropriate') return 'Inappropriate content'
  if (reason === 'harassment') return 'Harassment'
  if (reason === 'spam') return 'Spam'
  return 'Other'
}

function FlagDetailPanel({ flag, onReview }: { flag: FlagRowData; onReview: (flagId: string, action: 'dismiss' | 'hide' | 'delete' | 'warn_sender' | 'suspend_sender', note?: string) => Promise<void> | void }) {
  const [actionNote, setActionNote] = useState('')
  const [acting, setActing] = useState(false)

  const handleAction = async (action: 'dismiss' | 'hide' | 'delete' | 'warn_sender' | 'suspend_sender') => {
    setActing(true)
    try {
      await onReview(flag.id, action, actionNote.trim() || undefined)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the review')
    } finally {
      setActing(false)
    }
  }

  const isPending = flag.status === 'pending'

  return (
      <div className="space-y-6">
        <div className="space-y-4">
          <div>
            <h3 className="text-body font-semibold text-foreground">Report Details</h3>
            {flag.description && <p className="mt-2 rounded-lg bg-muted/50 p-3 text-caption text-foreground/70">"{flag.description}"</p>}
          </div>
          <div>
            <h3 className="text-body font-semibold text-foreground">Nod Content</h3>
            <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3">
              {flag.nodSummary && <p className="text-caption font-medium text-foreground">{flag.nodSummary}</p>}
              <p className="mt-1 line-clamp-6 text-caption leading-relaxed text-foreground/70">{flag.nodMessage}</p>
              <p className="mt-2 text-micro text-muted-foreground">Nod status: <span className="font-medium">{flag.nodStatus}</span></p>
            </div>
          </div>
          {flag.actionTaken && (
            <div>
              <h3 className="text-body font-semibold text-foreground">Resolution</h3>
              <div className="mt-2 space-y-1 text-caption">
                <p className="text-foreground">Action: <span className="font-medium">{flag.actionTaken.replace('_', ' ')}</span></p>
                {flag.reviewerName && <p className="text-muted-foreground">Reviewed by {flag.reviewerName}</p>}
                {flag.actionNote && <p className="mt-1 rounded-lg bg-muted/50 p-2 text-foreground/70">{flag.actionNote}</p>}
              </div>
            </div>
          )}
        </div>

        {isPending && (
          <div className="space-y-4">
            <div>
              <h3 className="text-body font-semibold text-foreground">Take Action</h3>
              <textarea
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Add a note about this action (optional)..."
                rows={2}
                className={cn(textareaFieldClass, 'mt-2')}
              />
            </div>
            <div className="space-y-2">
              <ActionButton icon={XCircle} label="Dismiss" description="Report is not valid, no action needed" variant="neutral" disabled={acting} onClick={() => handleAction('dismiss')} />
              <ActionButton icon={EyeOff} label="Hide nod" description="Hide from Wall of Gratitude but keep accessible via link" variant="warning" disabled={acting} onClick={() => handleAction('hide')} />
              <ActionButton icon={Trash2} label="Delete nod" description="Soft-delete the nod entirely" variant="danger" disabled={acting} onClick={() => handleAction('delete')} />
              <ActionButton icon={Ban} label="Suspend sender" description="Suspend the sender's account and delete the nod" variant="danger" disabled={acting} onClick={() => handleAction('suspend_sender')} />
            </div>
          </div>
        )}
      </div>
  )
}

function ActionButton({ icon: Icon, label, description, variant, disabled, onClick }: { icon: typeof XCircle; label: string; description: string; variant: 'neutral' | 'warning' | 'danger'; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors disabled:opacity-50',
        variant === 'neutral' && 'border-border hover:bg-muted',
        variant === 'warning' && 'border-warning/30 hover:bg-warning-soft',
        variant === 'danger' && 'border-destructive/30 hover:bg-destructive-soft',
      )}
    >
      <Icon className={cn('size-4 shrink-0', variant === 'neutral' && 'text-muted-foreground', variant === 'warning' && 'text-warning-strong', variant === 'danger' && 'text-destructive-strong')} />
      <div>
        <p className="text-caption font-medium text-foreground">{label}</p>
        <p className="text-micro text-muted-foreground">{description}</p>
      </div>
    </button>
  )
}

function ReasonIcon({ reason }: { reason: string | null }) {
  return (
    <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', reason === 'harassment' ? 'bg-destructive-soft text-destructive-strong' : reason === 'spam' ? 'bg-info-soft text-info-strong' : 'bg-warning-soft text-warning-strong')}>
      {reason === 'spam' ? <MessageCircle className="size-4" /> : <AlertTriangle className="size-4" />}
    </div>
  )
}

function FlagStatusBadge({ status, actionTaken }: { status: string | null; actionTaken: string | null }) {
  if (status === 'pending') return <span className="rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-strong">Pending</span>
  if (status === 'dismissed') return <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground"><XCircle className="size-3" />Dismissed</span>
  if (status === 'action_taken') return <span className="flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-strong"><CheckCircle className="size-3" />{actionTaken?.replace('_', ' ') ?? 'Actioned'}</span>
  return null
}
