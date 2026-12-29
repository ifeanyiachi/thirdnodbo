import { useRef, type ReactNode } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { DialogOverlay } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type PanelProps = {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  /** Stays in view at the bottom, usually Cancel and Save. */
  footer?: ReactNode
  /** Set while saving, so the panel can't be closed halfway. */
  busy?: boolean
  /**
   * For panels that only show something: a click outside closes them. Forms leave it off, so a stray
   * click never throws away what was typed.
   */
  closeOnOutsideClick?: boolean
  /** Layout only, such as a wider `sm:max-w-*`. */
  className?: string
  children: ReactNode
}

/** A short form or a question, in the middle of the screen. */
export function Modal(props: PanelProps) {
  return (
    <Panel
      {...props}
      position="top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl sm:max-w-lg data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
    />
  )
}

/** A long form, or everything about one record, down the right-hand side. */
export function SidePanel(props: PanelProps) {
  return (
    <Panel
      {...props}
      position="inset-y-0 right-0 h-dvh w-full sm:max-w-xl data-open:animate-in data-open:slide-in-from-right data-closed:animate-out data-closed:slide-out-to-right"
    />
  )
}

function Panel({ position, ...props }: PanelProps & { position: string }) {
  // Pages clear their record as they close the panel. Keep showing it while the panel slides away.
  const lastOpen = useRef(props)
  if (props.open) lastOpen.current = props
  const { open, onClose, busy, closeOnOutsideClick = false, className } = props
  const { title, description, footer, children } = lastOpen.current

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => { if (!next && !busy) onClose() }}
      disablePointerDismissal={!closeOnOutsideClick}
    >
      <DialogPrimitive.Portal>
        {/* Forced, so a modal opened from a panel dims the panel too. */}
        <DialogOverlay forceRender />
        <DialogPrimitive.Popup
          className={cn(
            'fixed z-50 flex flex-col bg-card text-body text-card-foreground shadow-xl duration-200 outline-none',
            position,
            className,
          )}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-title-sm text-foreground">{title}</DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-body-sm text-muted-foreground">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              disabled={busy}
              render={<Button variant="ghost" size="icon-xs" className="-mr-1.5 text-muted-foreground" />}
            >
              <X />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-6 py-4">
              {footer}
            </div>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** The usual footer: Cancel, and the one main action. */
export function PanelActions({
  onCancel,
  onSave,
  form,
  saving = false,
  disabled = false,
  label = 'Save',
  savingLabel = 'Saving...',
  destructive = false,
}: {
  onCancel: () => void
  onSave?: () => void
  /** The id of the form to submit, instead of `onSave`. */
  form?: string
  saving?: boolean
  disabled?: boolean
  label?: string
  savingLabel?: string
  destructive?: boolean
}) {
  return (
    <>
      <Button variant="outline" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button
        type={form ? 'submit' : 'button'}
        form={form}
        variant={destructive ? 'destructive' : 'brand'}
        onClick={onSave}
        disabled={saving || disabled}
      >
        {saving ? savingLabel : label}
      </Button>
    </>
  )
}

/** Why the save didn't work, inside a form. */
export function PanelError({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="mb-4 rounded-lg bg-destructive-soft px-3 py-2 text-body-sm text-destructive-strong">
      {children}
    </p>
  )
}
