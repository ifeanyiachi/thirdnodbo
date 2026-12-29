import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

/**
 * The main app's button (its DESIGN.md, "Buttons"): always a pill, always semibold. The sizes run one
 * step smaller here, because this panel is mostly toolbars, rows and dialog footers.
 */
const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 pointer-coarse:after:absolute pointer-coarse:after:-inset-1 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** Black: account and navigation actions. */
        default: 'bg-primary text-primary-foreground hover:bg-primary/85',
        /** Coral: the one main action on a screen (create, save, send). */
        brand: 'bg-brand text-brand-foreground hover:bg-brand-strong',
        /** Everything beside the main action. */
        outline: 'border-border bg-card text-foreground hover:bg-muted aria-expanded:bg-muted',
        /** Quiet text actions next to a real button. */
        ghost: 'text-foreground hover:bg-muted',
        destructive: 'bg-destructive-soft text-destructive-strong hover:bg-brand-soft',
      },
      size: {
        default: "h-9 gap-2 px-4 text-body [&_svg:not([class*='size-'])]:size-4",
        sm: "h-8 gap-1.5 px-3 text-body-sm [&_svg:not([class*='size-'])]:size-3.5",
        xs: "h-7 gap-1 px-2.5 text-caption [&_svg:not([class*='size-'])]:size-3",
        lg: "h-11 gap-2 px-5 text-body [&_svg:not([class*='size-'])]:size-4",
        icon: "size-9 [&_svg:not([class*='size-'])]:size-4",
        'icon-xs': "size-7 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
