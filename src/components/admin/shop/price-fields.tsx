import { fieldClass } from '@/components/ui/input'
import { commissionFor, percentText, priceWithCommission, type Commission, type CommissionRates } from '@/lib/commission'
import { formatPrice } from '@/lib/utils'
import { CommissionField } from './commission-field'

type Prices = { costPrice: string; commissionPercent: string; salePrice: string }

export function commissionSource({ percent, from, name }: Commission) {
  if (from === 'category') return `${percentText(percent)} from the ${name} category`
  if (from === 'vendor') return `${percentText(percent)} from ${name}, the vendor`
  return from === 'product' ? `${percentText(percent)}, set on this product` : 'None set'
}

/** Cost and commission make the shop price. Only the shop price is ever shown to customers. */
export function PriceFields({
  currencyCode,
  vendorId,
  rates,
  value,
  onChange,
}: {
  currencyCode: string
  vendorId: string | null
  rates: CommissionRates
  value: Prices & { categoryIds: string[] }
  onChange: (prices: Partial<Prices>) => void
}) {
  const commission = commissionFor({ ...value, vendorId }, rates)
  const inherited = commissionFor({ ...value, commissionPercent: null, vendorId }, rates)

  return (
    <>
      <div className="space-y-1.5">
        <label htmlFor="cost-price" className="block text-body font-medium text-foreground">Cost Price ({currencyCode}) *</label>
        <input
          id="cost-price"
          type="number"
          className={fieldClass}
          value={value.costPrice}
          onChange={(e) => onChange({ costPrice: e.target.value })}
          placeholder="0.00"
          step="0.01"
          min="0"
        />
      </div>
      <CommissionField
        value={value.commissionPercent}
        onChange={(commissionPercent) => onChange({ commissionPercent })}
        placeholder={inherited.from ? String(Number(inherited.percent)) : 'Not set'}
      />
      <div className="space-y-1.5">
        <p className="text-body font-medium text-foreground">Shop Price</p>
        <output htmlFor="cost-price commission-percent" className="block py-2.5 text-body font-semibold text-foreground">
          {value.costPrice ? formatPrice(priceWithCommission(value.costPrice, commission.percent), currencyCode) : 'Enter a cost price'}
        </output>
      </div>
      <p className="text-body-sm text-muted-foreground sm:col-span-3">
        Commission: {commissionSource(commission)}.{' '}
        {commission.from === 'product'
          ? 'Empty the field to use the category’s or vendor’s.'
          : 'Fill in the field to give this product its own.'}{' '}
        Customers only see the shop price.
      </p>
      <div className="space-y-1.5">
        <label htmlFor="sale-price" className="block text-body font-medium text-foreground">Sale Price</label>
        <input
          id="sale-price"
          type="number"
          className={fieldClass}
          value={value.salePrice}
          onChange={(e) => onChange({ salePrice: e.target.value })}
          placeholder="0.00"
          step="0.01"
          min="0"
          aria-describedby="sale-price-help"
        />
        <p id="sale-price-help" className="text-body-sm text-muted-foreground">What customers pay in a sale. No commission is added to it.</p>
      </div>
    </>
  )
}
