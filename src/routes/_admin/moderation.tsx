import { createFileRoute } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  AlertTriangle,
  CheckCircle,
  XCircle,
  EyeOff,
  Trash2,
  Ban,
  MessageCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import {
  getFlaggedNods,
  reviewFlagReport,
} from '@/lib/admin-moderation.functions'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui/sonner'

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
  const [expandedId, setExpandedId] = useState<string | null>(null)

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
    setExpandedId(null)
  }

  const pendingCount = flags.filter((f) => f.status === 'pending').length

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Moderation</h1>
          {pendingCount > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium tabular-nums text-amber-700">
              {pendingCount} pending
            </span>
          )}
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {total} total
          </span>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-1 self-start rounded-lg border border-border bg-background p-0.5">
        {(['pending', 'action_taken', 'dismissed', 'all'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => handleFilterChange(s)}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              statusFilter === s ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {s === 'pending' ? 'Pending' : s === 'action_taken' ? 'Actioned' : s === 'dismissed' ? 'Dismissed' : 'All'}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-1.5">
        {loading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading...</p>
        ) : flags.length === 0 ? (
          <EmptyState status={statusFilter} />
        ) : (
          flags.map((flag) => (
            <div key={flag.id}>
              <FlagRowItem
                flag={flag}
                expanded={expandedId === flag.id}
                onToggle={() => setExpandedId(expandedId === flag.id ? null : flag.id)}
              />
              {expandedId === flag.id && <FlagDetailPanel flag={flag} onReview={handleReview} />}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function FlagRowItem({ flag, expanded, onToggle }: { flag: FlagRowData; expanded: boolean; onToggle: () => void }) {
  const date = flag.createdAt ? new Date(flag.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null

  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex w-full items-center gap-4 rounded-xl border px-5 py-3.5 text-left transition-colors',
        expanded ? 'border-ring bg-muted/60' : 'border-border bg-card hover:bg-muted/40',
      )}
    >
      <ReasonIcon reason={flag.reason} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">
          {flag.reason === 'inappropriate' ? 'Inappropriate content' : flag.reason === 'harassment' ? 'Harassment' : flag.reason === 'spam' ? 'Spam' : 'Other'}
          {flag.recipientName && <span className="ml-2 text-xs text-muted-foreground">Nod for {flag.recipientName}</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">Reported by {flag.reporterName ?? 'Unknown'} · Sender: {flag.senderName ?? 'Unknown'}</p>
      </div>
      <FlagStatusBadge status={flag.status} actionTaken={flag.actionTaken} />
      {date && <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">{date}</span>}
      {expanded ? <ChevronUp className="size-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="size-4 shrink-0 text-muted-foreground" />}
    </button>
  )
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
    <div className="mb-2 ml-5 rounded-b-xl border border-t-0 border-border bg-card px-6 py-5">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Report Details</h3>
            {flag.description && <p className="mt-2 rounded-lg bg-muted/50 p-3 text-xs text-foreground/70">"{flag.description}"</p>}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Nod Content</h3>
            <div className="mt-2 rounded-lg border border-border bg-muted/30 p-3">
              {flag.nodSummary && <p className="text-xs font-medium text-foreground">{flag.nodSummary}</p>}
              <p className="mt-1 line-clamp-6 text-xs leading-relaxed text-foreground/70">{flag.nodMessage}</p>
              <p className="mt-2 text-[10px] text-muted-foreground">Nod status: <span className="font-medium">{flag.nodStatus}</span></p>
            </div>
          </div>
          {flag.actionTaken && (
            <div>
              <h3 className="text-sm font-semibold text-foreground">Resolution</h3>
              <div className="mt-2 space-y-1 text-xs">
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
              <h3 className="text-sm font-semibold text-foreground">Take Action</h3>
              <textarea
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Add a note about this action (optional)..."
                rows={2}
                className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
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
        variant === 'warning' && 'border-amber-200 hover:bg-amber-50',
        variant === 'danger' && 'border-red-200 hover:bg-red-50',
      )}
    >
      <Icon className={cn('size-4 shrink-0', variant === 'neutral' && 'text-muted-foreground', variant === 'warning' && 'text-amber-600', variant === 'danger' && 'text-red-600')} />
      <div>
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className="text-[11px] text-muted-foreground">{description}</p>
      </div>
    </button>
  )
}

function ReasonIcon({ reason }: { reason: string | null }) {
  return (
    <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', reason === 'harassment' ? 'bg-red-100 text-red-600' : reason === 'spam' ? 'bg-blue-100 text-blue-600' : 'bg-amber-100 text-amber-600')}>
      {reason === 'spam' ? <MessageCircle className="size-4" /> : <AlertTriangle className="size-4" />}
    </div>
  )
}

function FlagStatusBadge({ status, actionTaken }: { status: string | null; actionTaken: string | null }) {
  if (status === 'pending') return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">Pending</span>
  if (status === 'dismissed') return <span className="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600"><XCircle className="size-3" />Dismissed</span>
  if (status === 'action_taken') return <span className="flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-700"><CheckCircle className="size-3" />{actionTaken?.replace('_', ' ') ?? 'Actioned'}</span>
  return null
}

function EmptyState({ status }: { status: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl bg-muted/40 py-16 text-center">
      {status === 'pending' ? (
        <>
          <CheckCircle className="size-10 text-green-400" />
          <h2 className="mt-4 text-lg font-semibold text-foreground">All clear</h2>
          <p className="mt-1 text-sm text-muted-foreground">No pending reports to review.</p>
        </>
      ) : (
        <>
          <AlertTriangle className="size-8 text-muted-foreground/40" />
          <p className="mt-3 text-sm text-muted-foreground">No reports found.</p>
        </>
      )}
    </div>
  )
}
