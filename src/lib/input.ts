import { z } from 'zod/v4'

/** A server function's validator. Checks the input at run time and drops fields the schema doesn't list. */
export function checked<S extends z.ZodType>(schema: S) {
  return (input: z.input<S>): z.output<S> => schema.parse(input)
}

export const text = (max: number) => z.string().trim().min(1).max(max)
/** A form field that may be left empty. */
export const optionalText = (max: number) => z.string().trim().max(max).optional()
export const optionalMoney = z.string().trim().regex(/^(\d{1,8}(\.\d{1,2})?)?$/, 'Enter an amount such as 1500 or 1500.50').optional()
export const optionalDate = z
  .string()
  .max(40)
  .refine((value) => value === '' || !Number.isNaN(Date.parse(value)), 'Enter a valid date')
  .nullish()
export const countryCode = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Use a 2-letter country code')
export const currencyCode = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code')

export const byId = z.object({ id: z.uuid() })
export const page = z.number().int().min(1).max(100_000).optional()
export const offset = z.number().int().min(0).max(1_000_000).optional()
export const search = z.string().max(200).optional()
/** A list filter, such as a status. Unknown values match nothing. */
export const filter = z.string().max(100).optional()
