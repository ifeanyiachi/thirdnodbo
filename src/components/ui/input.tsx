import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const inputVariants = cva(
  "w-full min-w-0 rounded-lg border-[1.5px] border-border bg-transparent transition-colors outline-none file:inline-flex file:border-0 file:bg-transparent file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-brand focus-visible:ring-1 focus-visible:ring-brand/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20",
  {
    variants: {
      size: {
        default: "h-9 px-3 py-2 text-body file:h-7 file:text-body",
        sm: "h-8 px-2.5 py-1.5 text-caption file:h-6 file:text-caption",
        /* The app's field size (DESIGN.md, "Fields"). 16px on touch screens only: iPhones zoom in on smaller text. */
        lg: "h-11 bg-card px-3.5 py-2.5 text-body font-normal text-foreground pointer-coarse:text-body-lg file:h-8 file:text-body",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

function Input({
  className,
  type,
  size = "default",
  ...props
}: Omit<React.ComponentProps<"input">, "size"> & VariantProps<typeof inputVariants>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(inputVariants({ size, className }))}
      {...props}
    />
  )
}

/** For native inputs and selects, select triggers and search boxes. */
const fieldClass = inputVariants({ size: "lg" })
const textareaFieldClass = cn(fieldClass, "h-auto min-h-20")
/** Filters and small fields that sit in a toolbar or a row. */
const filterClass = cn(inputVariants(), "w-auto bg-card py-0")

export { Input, inputVariants, fieldClass, textareaFieldClass, filterClass }
