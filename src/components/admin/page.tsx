import type { ComponentProps, ReactNode, SubmitEvent } from 'react'
import { ChevronRight, Search, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { filterClass } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** The centred column every page sits in. */
export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-8', className)}>{children}</div>
}

/** The page's title, with its actions on the right. */
export function PageHeader({
  title,
  count,
  description,
  actions,
  back,
}: {
  title: ReactNode
  /** How many records there are. */
  count?: number
  description?: ReactNode
  actions?: ReactNode
  /** A link to the list this record belongs to, above the title. */
  back?: ReactNode
}) {
  return (
    <div>
      {back && <div className="mb-3 text-body-sm text-muted-foreground">{back}</div>}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-title-lg text-foreground">
            {title}
            {count !== undefined && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-caption font-medium tracking-normal tabular-nums text-muted-foreground">
                {count.toLocaleString()}
              </span>
            )}
          </h1>
          {description && <p className="mt-1 max-w-3xl text-body text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}

/** Search and filters, between the title and the list. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="mt-5 flex flex-wrap items-center gap-2">{children}</div>
}

export function SearchField({
  value,
  onChange,
  onSubmit,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit?: (e: SubmitEvent<HTMLFormElement>) => void
  placeholder: string
}) {
  return (
    <form
      role="search"
      onSubmit={onSubmit ?? ((e) => e.preventDefault())}
      className="relative w-full sm:w-72"
    >
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(filterClass, 'w-full pl-9')}
      />
    </form>
  )
}

/** A bordered table that scrolls sideways when it doesn't fit. */
export function DataTable({ className, children, ...props }: ComponentProps<'table'>) {
  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
      {/* `relative`, or text for screen readers in the last column widens the page on phones. */}
      <div className="relative overflow-x-auto">
        <table className={cn('w-full text-body', className)} {...props}>
          {children}
        </table>
      </div>
    </div>
  )
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-border bg-muted/40">{children}</tr>
    </thead>
  )
}

export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn('px-4 py-2.5 text-left text-eyebrow whitespace-nowrap text-muted-foreground uppercase', className)}
      {...props}
    />
  )
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-border">{children}</tbody>
}

export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('px-4 py-3', className)} {...props} />
}

/**
 * A row that opens its record. The whole row takes a click; the button in `OpenCell` is what the
 * keyboard and screen readers use.
 */
export function OpenRow({
  onOpen,
  selected,
  children,
}: {
  onOpen: () => void
  selected?: boolean
  children: ReactNode
}) {
  return (
    <tr
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('a, button, input, select, label')) onOpen()
      }}
      className={cn('cursor-pointer transition-colors hover:bg-muted/40', selected && 'bg-muted/60')}
    >
      {children}
    </tr>
  )
}

/** The last cell of an `OpenRow`. */
export function OpenCell({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <td className="w-10 py-3 pr-3 text-right">
      <Button variant="ghost" size="icon-xs" aria-label={label} onClick={onOpen} className="text-muted-foreground">
        <ChevronRight />
      </Button>
    </td>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
        <Icon className="size-5" />
      </span>
      <p className="mt-4 text-body-lg font-semibold text-foreground">{title}</p>
      {description && <p className="mt-1 max-w-sm text-body text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Pagination({
  page,
  totalPages,
  loading,
  onPage,
}: {
  page: number
  totalPages: number
  loading?: boolean
  onPage: (page: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <div className="mt-4 flex items-center justify-between gap-4">
      <span className="text-body-sm tabular-nums text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  )
}

export function LoadMore({ loading, onClick }: { loading?: boolean; onClick: () => void }) {
  return (
    <div className="mt-4 flex justify-center">
      <Button variant="outline" disabled={loading} onClick={onClick}>
        {loading ? 'Loading...' : 'Load more'}
      </Button>
    </div>
  )
}
