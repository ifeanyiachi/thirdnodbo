import { cva } from 'class-variance-authority'

/**
 * Chips (the main app's DESIGN.md, "Chips"): filters and single choices, never actions. Always smaller
 * than a button. On touch screens the hit area grows without the chip growing.
 *
 *   <button type="button" aria-pressed={on} className={chipVariants({ selected: on })}>
 */
export const chipVariants = cva(
  "relative inline-flex h-7 max-w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 text-caption font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-0.5 pointer-coarse:after:-inset-y-2 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      selected: {
        true: 'border-brand bg-brand-soft text-brand-strong',
        false: 'border-border bg-card text-foreground hover:bg-muted',
      },
    },
    defaultVariants: { selected: false },
  },
)
