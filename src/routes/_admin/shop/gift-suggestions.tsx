import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Package,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  deleteGiftSuggestionRule,
  getAiGiftSuggestionsEnabled,
  getGiftSuggestionProducts,
  getGiftSuggestionRules,
  previewGiftSuggestions,
  setAiGiftSuggestionsEnabled,
  setGiftSuggestionRuleActive,
  upsertGiftSuggestionRule,
} from '@/lib/admin-gift-suggestions.functions'
import { OCCASION_OPTIONS, occasionLabel } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'
import { RequireRole, useHasRole } from '@/components/admin/require-role'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'
const selectClass =
  'h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50'

export const Route = createFileRoute('/_admin/shop/gift-suggestions')({
  loader: async () => {
    const [rules, products, aiEnabled] = await Promise.all([
      getGiftSuggestionRules(),
      getGiftSuggestionProducts(),
      getAiGiftSuggestionsEnabled(),
    ])
    return { rules, products, aiEnabled }
  },
  component: GiftSuggestionsPage,
})

type Rule = Awaited<ReturnType<typeof getGiftSuggestionRules>>[number]
type Product = Awaited<ReturnType<typeof getGiftSuggestionProducts>>[number]
type Preview = Awaited<ReturnType<typeof previewGiftSuggestions>>

type FormState = {
  name: string
  occasion: string
  keywords: string[]
  startsOn: string
  endsOn: string
  priority: number
  isActive: boolean
  productIds: string[]
}

const DEFAULT_FORM: FormState = {
  name: '',
  occasion: '',
  keywords: [],
  startsOn: '',
  endsOn: '',
  priority: 0,
  isActive: true,
  productIds: [],
}

const today = () => new Date().toISOString().slice(0, 10)

function formatDay(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function windowLabel(rule: Pick<Rule, 'startsOn' | 'endsOn'>) {
  if (!rule.startsOn && !rule.endsOn) return 'Always'
  if (rule.startsOn && rule.endsOn) return `${formatDay(rule.startsOn)} – ${formatDay(rule.endsOn)}`
  return rule.startsOn ? `From ${formatDay(rule.startsOn)}` : `Until ${formatDay(rule.endsOn!)}`
}

function productPrice(p: Product) {
  const onSale = p.salePrice !== null && Number(p.salePrice) < Number(p.basePrice)
  return formatPrice(onSale ? p.salePrice! : p.basePrice, p.currencyCode)
}

function GiftSuggestionsPage() {
  const canEdit = useHasRole('admin')
  const { rules, products, aiEnabled } = Route.useLoaderData()
  const router = useRouter()
  const productMap = new Map(products.map((p) => [p.id, p]))

  const [editing, setEditing] = useState<Rule | 'new' | null>(null)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)
  const [keywordDraft, setKeywordDraft] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [isPending, setIsPending] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  function openAdd() {
    setForm(DEFAULT_FORM)
    setEditing('new')
    setSaveError('')
  }

  function openEdit(rule: Rule) {
    setForm({
      name: rule.name,
      occasion: rule.occasion ?? '',
      keywords: rule.keywords,
      startsOn: rule.startsOn ?? '',
      endsOn: rule.endsOn ?? '',
      priority: rule.priority,
      isActive: rule.isActive,
      productIds: rule.productIds,
    })
    setEditing(rule)
    setSaveError('')
  }

  function cancel() {
    setEditing(null)
    setKeywordDraft('')
    setProductSearch('')
    setSaveError('')
  }

  function addKeywords(text: string) {
    const words = text
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k && !form.keywords.includes(k))
    if (words.length) setForm((f) => ({ ...f, keywords: [...f.keywords, ...new Set(words)] }))
    setKeywordDraft('')
  }

  function moveProduct(index: number, by: -1 | 1) {
    setForm((f) => {
      const ids = [...f.productIds]
      const [id] = ids.splice(index, 1)
      ids.splice(index + by, 0, id)
      return { ...f, productIds: ids }
    })
  }

  async function handleSave() {
    if (!form.name.trim()) return
    if (form.startsOn && form.endsOn && form.endsOn < form.startsOn) {
      setSaveError('The window must end on or after it starts.')
      return
    }
    setSaveError('')
    setIsPending(true)
    try {
      await upsertGiftSuggestionRule({
        data: {
          id: editing && editing !== 'new' ? editing.id : undefined,
          name: form.name.trim(),
          occasion: form.occasion || null,
          // A keyword still in the box counts too.
          keywords: [...form.keywords, ...keywordDraft.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean)],
          startsOn: form.startsOn || null,
          endsOn: form.endsOn || null,
          priority: form.priority,
          isActive: form.isActive,
          productIds: form.productIds,
        },
      })
      await router.invalidate({ sync: true })
      cancel()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save rule')
    } finally {
      setIsPending(false)
    }
  }

  async function handleToggle(rule: Rule) {
    setIsPending(true)
    try {
      await setGiftSuggestionRuleActive({ data: { id: rule.id, isActive: !rule.isActive } })
      await router.invalidate({ sync: true })
    } finally {
      setIsPending(false)
    }
  }

  async function handleAiToggle() {
    setIsPending(true)
    try {
      await setAiGiftSuggestionsEnabled({ data: !aiEnabled })
      await router.invalidate({ sync: true })
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteGiftSuggestionRule({ data: id })
      await router.invalidate({ sync: true })
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  const search = productSearch.trim().toLowerCase()
  const searchResults = search
    ? products.filter((p) => !form.productIds.includes(p.id) && p.name.toLowerCase().includes(search)).slice(0, 8)
    : []

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Gift suggestions</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Choose which gifts the composer's Send row suggests. Keyword rules come first, then occasion rules, then
          the AI's picks (when on), then seasonal rules (a date window and no keywords), then featured gifts.
        </p>
      </div>

      <div className="grid flex-1 gap-6 px-8 py-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <div className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4">
            <div>
              <p id="ai-gift-suggestions-label" className="text-sm font-medium text-foreground">
                Use AI for gift suggestions
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                The AI reads the nod, detects its occasion for occasion rules, and picks gifts for any slots the
                keyword and occasion rules leave. Uses the AI Agent's model and limits. The preview below doesn't
                include AI picks.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiEnabled}
              aria-labelledby="ai-gift-suggestions-label"
              disabled={isPending || !canEdit}
              onClick={handleAiToggle}
              className={cn(
                'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors',
                aiEnabled ? 'bg-emerald-600' : 'bg-muted-foreground/30',
              )}
            >
              <span
                className={cn(
                  'absolute left-0 top-0.5 size-4 rounded-full bg-white shadow transition-transform',
                  aiEnabled ? 'translate-x-4' : 'translate-x-0.5',
                )}
              />
            </button>
          </div>

          {editing && (
            <div className="mb-6 rounded-xl border border-border bg-card p-6">
              <h3 className="mb-4 text-sm font-semibold text-foreground">
                {editing === 'new' ? 'Add rule' : 'Edit rule'}
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="rule-name" className="text-sm font-medium text-foreground">Name *</label>
                  <input
                    id="rule-name"
                    type="text"
                    value={form.name}
                    maxLength={120}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Birthdays"
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="rule-occasion" className="text-sm font-medium text-foreground">Occasion</label>
                  <select
                    id="rule-occasion"
                    value={form.occasion}
                    onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                    className={selectClass}
                  >
                    <option value="">None</option>
                    {OCCASION_OPTIONS.map((o) => (
                      <option key={o.key} value={o.key}>{o.label}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 space-y-1.5">
                  <label htmlFor="rule-keywords" className="text-sm font-medium text-foreground">Keywords</label>
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border px-2 py-1.5">
                    {form.keywords.map((k) => (
                      <span key={k} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs text-foreground">
                        {k}
                        <button
                          type="button"
                          aria-label={`Remove keyword ${k}`}
                          onClick={() => setForm({ ...form, keywords: form.keywords.filter((x) => x !== k) })}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      id="rule-keywords"
                      type="text"
                      value={keywordDraft}
                      onChange={(e) => setKeywordDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault()
                          addKeywords(keywordDraft)
                        } else if (e.key === 'Backspace' && !keywordDraft && form.keywords.length) {
                          setForm({ ...form, keywords: form.keywords.slice(0, -1) })
                        }
                      }}
                      onBlur={() => keywordDraft.trim() && addKeywords(keywordDraft)}
                      placeholder={form.keywords.length ? '' : 'birthday, bday, another year'}
                      className="min-w-32 flex-1 bg-transparent px-1 py-0.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Press Enter or comma to add. Whole words and phrases only: "day" won't match "today".
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="rule-starts" className="text-sm font-medium text-foreground">Starts on</label>
                  <input
                    id="rule-starts"
                    type="date"
                    value={form.startsOn}
                    onChange={(e) => setForm({ ...form, startsOn: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="rule-ends" className="text-sm font-medium text-foreground">Ends on</label>
                  <input
                    id="rule-ends"
                    type="date"
                    value={form.endsOn}
                    onChange={(e) => setForm({ ...form, endsOn: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="rule-priority" className="text-sm font-medium text-foreground">Priority</label>
                  <input
                    id="rule-priority"
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: Math.trunc(Number(e.target.value)) || 0 })}
                    className={inputClass}
                  />
                  <p className="text-xs text-muted-foreground">Higher wins when several rules match.</p>
                </div>

                <div className="col-span-2 space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Gifts, in the order they show</span>
                  {form.productIds.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No gifts yet. The Send row shows up to 3.</p>
                  ) : (
                    <ol className="divide-y divide-border rounded-lg border border-border">
                      {form.productIds.map((id, i) => {
                        const p = productMap.get(id)
                        return (
                          <li key={id} className="flex items-center gap-3 px-3 py-2">
                            <span className="w-4 text-xs text-muted-foreground">{i + 1}</span>
                            <ProductThumb product={p} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm text-foreground">{p?.name ?? 'Deleted product'}</p>
                              {p && <p className="text-xs text-muted-foreground">{productPrice(p)} · {p.stockQuantity ?? 0} in stock</p>}
                            </div>
                            {(!p || !p.available) && (
                              <span className="flex items-center gap-1 text-xs text-amber-700">
                                <AlertTriangle className="size-3.5" />
                                {!p ? 'Deleted' : (p.stockQuantity ?? 0) <= 0 ? 'Out of stock, skipped' : 'Not on sale, skipped'}
                              </span>
                            )}
                            <div className="flex gap-0.5">
                              <button
                                type="button"
                                aria-label={`Move ${p?.name ?? 'product'} up`}
                                disabled={i === 0}
                                onClick={() => moveProduct(i, -1)}
                                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                              >
                                <ArrowUp className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${p?.name ?? 'product'} down`}
                                disabled={i === form.productIds.length - 1}
                                onClick={() => moveProduct(i, 1)}
                                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                              >
                                <ArrowDown className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${p?.name ?? 'product'}`}
                                onClick={() => setForm({ ...form, productIds: form.productIds.filter((x) => x !== id) })}
                                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              >
                                <X className="size-3.5" />
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                  <div className="relative">
                    <input
                      type="search"
                      aria-label="Find a product to add"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Find a product to add…"
                      className={inputClass}
                    />
                    {searchResults.length > 0 && (
                      <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-border bg-background py-1 shadow-lg">
                        {searchResults.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setForm({ ...form, productIds: [...form.productIds, p.id] })
                                setProductSearch('')
                              }}
                              className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted"
                            >
                              <ProductThumb product={p} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm text-foreground">{p.name}</span>
                                <span className="block text-xs text-muted-foreground">
                                  {productPrice(p)} · {p.stockQuantity ?? 0} in stock
                                </span>
                              </span>
                              {!p.available && (
                                <span className="flex items-center gap-1 text-xs text-amber-700">
                                  <AlertTriangle className="size-3.5" />
                                  {(p.stockQuantity ?? 0) <= 0 ? 'Out of stock' : 'Not on sale'}
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="rounded border-border"
                  />
                  <span className="text-sm text-foreground">Active</span>
                </label>
                {saveError && <p role="alert" className="text-xs text-destructive">{saveError}</p>}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={cancel} disabled={isPending}>Cancel</Button>
                  <Button onClick={handleSave} disabled={isPending || !form.name.trim()}>
                    {isPending ? 'Saving…' : 'Save'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {rules.length} {rules.length === 1 ? 'rule' : 'rules'}
            </p>
            {!editing && (
              <RequireRole>
                <Button size="sm" onClick={openAdd} className="gap-1.5">
                  <Plus className="size-3.5" />
                  Add rule
                </Button>
              </RequireRole>
            )}
          </div>

          {rules.length === 0 ? (
            <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
              <div className="text-center">
                <Sparkles className="mx-auto mb-1 size-5 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No rules yet. The Send row shows featured gifts.</p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Occasion</th>
                    <th className="px-4 py-2.5 font-medium">Keywords</th>
                    <th className="px-4 py-2.5 font-medium">Window</th>
                    <th className="px-4 py-2.5 font-medium">Gifts</th>
                    <th className="px-4 py-2.5 font-medium">Priority</th>
                    <th className="px-4 py-2.5 font-medium">Active</th>
                    <th className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rules.map((rule) => {
                    const unavailable = rule.productIds.filter((id) => !productMap.get(id)?.available).length
                    return (
                      <tr key={rule.id} className="group">
                        <td className="px-4 py-3 font-medium text-foreground">{rule.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">{occasionLabel(rule.occasion) ?? '—'}</td>
                        <td className="px-4 py-3 text-muted-foreground" title={rule.keywords.join(', ')}>
                          {rule.keywords.length || '—'}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{windowLabel(rule)}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {rule.productIds.length}
                          {unavailable > 0 && (
                            <span className="ml-1.5 text-xs text-amber-700" title="Out of stock or not on sale; skipped">
                              ({unavailable} skipped)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{rule.priority}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.isActive}
                            aria-label={`${rule.name} active`}
                            disabled={isPending || !canEdit}
                            onClick={() => handleToggle(rule)}
                            className={cn(
                              'relative h-5 w-9 rounded-full transition-colors',
                              rule.isActive ? 'bg-emerald-600' : 'bg-muted-foreground/30',
                            )}
                          >
                            <span
                              className={cn(
                                'absolute left-0 top-0.5 size-4 rounded-full bg-white shadow transition-transform',
                                rule.isActive ? 'translate-x-4' : 'translate-x-0.5',
                              )}
                            />
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {confirmDeleteId === rule.id ? (
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-xs text-destructive">Delete?</span>
                              <button
                                type="button"
                                onClick={() => handleDelete(rule.id)}
                                disabled={isPending}
                                className="text-xs font-semibold text-destructive hover:underline"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-xs text-muted-foreground hover:underline"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <RequireRole>
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  aria-label={`Edit ${rule.name}`}
                                  onClick={() => openEdit(rule)}
                                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <Pencil className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${rule.name}`}
                                  onClick={() => setConfirmDeleteId(rule.id)}
                                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </RequireRole>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <PreviewBox />
      </div>
    </div>
  )
}

function ProductThumb({ product }: { product: Product | undefined }) {
  return product?.imageUrl ? (
    <img src={product.imageUrl} alt="" loading="lazy" decoding="async" className="size-8 shrink-0 rounded-md object-cover" />
  ) : (
    <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
      <Package className="size-3.5 text-muted-foreground" />
    </div>
  )
}

/** Paste a sample message and see which 3 gifts the Send row would show, and why. */
function PreviewBox() {
  const [message, setMessage] = useState('')
  const [date, setDate] = useState(today)
  const [result, setResult] = useState<Preview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    setLoading(true)
    setError('')
    try {
      setResult(await previewGiftSuggestions({ data: { message, date } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed')
    } finally {
      setLoading(false)
    }
  }

  const sourceLabel = (g: Preview['gifts'][number]) =>
    g.source === 'featured' ? 'Featured' : g.source === 'in_stock' ? 'In stock (fallback)' : `Rule: ${g.ruleName ?? 'unknown'}`

  return (
    <aside className="h-fit rounded-xl border border-border bg-card p-5">
      <h2 className="text-sm font-semibold text-foreground">Preview</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">Admins only. Uses saved rules.</p>
      <div className="mt-3 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="preview-message" className="text-sm font-medium text-foreground">Sample message</label>
          <textarea
            id="preview-message"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Happy birthday! Another year of you…"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="preview-date" className="text-sm font-medium text-foreground">Date</label>
          <input
            id="preview-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <Button onClick={run} disabled={loading || !date} className="w-full">
          {loading ? 'Checking…' : 'Preview'}
        </Button>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      </div>

      {result && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <ol className="space-y-2">
            {result.gifts.map((g, i) => (
              <li key={g.id} className="flex gap-2 text-sm">
                <span className="w-4 text-xs text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-foreground">{g.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatPrice(g.price, g.currencyCode)} · {sourceLabel(g)}
                  </span>
                </span>
              </li>
            ))}
            {result.gifts.length === 0 && <li className="text-xs text-muted-foreground">No gifts in stock.</li>}
          </ol>
          <div>
            <p className="text-xs font-medium text-foreground">Matching rules</p>
            {result.matches.length === 0 ? (
              <p className="text-xs text-muted-foreground">None, so featured gifts fill the row.</p>
            ) : (
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {result.matches.map((m) => (
                  <li key={m.ruleId}>
                    {m.name}:{' '}
                    {m.reason === 'keyword' ? `keyword "${m.keyword}"` : m.reason === 'occasion' ? 'occasion' : 'seasonal window'}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}
