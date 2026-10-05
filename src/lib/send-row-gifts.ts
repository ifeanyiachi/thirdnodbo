/**
 * Picking the gifts for the composer's Send row. Pure, so it's unit-tested;
 * `getSendRowGifts` in shop.functions.ts loads the candidates and rules.
 *
 * Order: admin keyword rules, then occasion rules, then AI picks, then
 * seasonal rules, then featured gifts, then anything in stock.
 *
 * SYNC: the admin repo (thirdnodadmin) keeps a copy of this file for the
 * Gift suggestions preview. Change both together.
 */

export type SendRowCandidate = {
  id: string
  isFeatured: boolean
  /** The price a buyer pays: the sale price when it's lower. */
  price: number
  currencyCode: string
}

export type SendRowSource = 'featured' | 'in_stock' | 'ai' | `rule:${string}`

/**
 * Up to `count` products, featured first, spread across low, mid and high
 * prices where there's a choice. Featured products are spread among themselves;
 * any shortfall is filled with other in-stock products.
 */
export function pickSendRowGifts<T extends SendRowCandidate>(
  candidates: T[],
  count = 3,
): { product: T; source: SendRowSource }[] {
  const featured = candidates.filter((c) => c.isFeatured)
  const others = candidates.filter((c) => !c.isFeatured)

  const picks = spreadByPrice(featured, count).map((product) => ({ product, source: 'featured' as const }))
  const rest = spreadByPrice(others, count - picks.length).map((product) => ({ product, source: 'in_stock' as const }))
  return [...picks, ...rest].sort((a, b) => a.product.price - b.product.price)
}

/** `count` items evenly spaced through the list sorted by price (lowest and highest included). */
function spreadByPrice<T extends SendRowCandidate>(items: T[], count: number): T[] {
  if (count <= 0) return []
  const sorted = [...items].sort((a, b) => a.price - b.price)
  if (sorted.length <= count) return sorted
  if (count === 1) return [sorted[0]]
  const picked = new Set<number>()
  for (let i = 0; i < count; i++) {
    picked.add(Math.round((i * (sorted.length - 1)) / (count - 1)))
  }
  return [...picked].map((i) => sorted[i])
}

/**
 * The "from" price for the gift space: the lowest price in the store's
 * currency for the shopper's country, or in the most common currency when
 * nothing is priced in that one.
 */
export function lowestPrice(
  candidates: SendRowCandidate[],
  preferredCurrency: string | null,
): { amount: number; currencyCode: string } | null {
  if (candidates.length === 0) return null
  let currency = preferredCurrency
  if (!currency || !candidates.some((c) => c.currencyCode === currency)) {
    const tally = new Map<string, number>()
    for (const c of candidates) tally.set(c.currencyCode, (tally.get(c.currencyCode) ?? 0) + 1)
    currency = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0]
  }
  const amount = Math.min(...candidates.filter((c) => c.currencyCode === currency).map((c) => c.price))
  return { amount, currencyCode: currency }
}

export type SuggestionRule = {
  id: string
  name: string
  /** An OCCASIONS key, or null. */
  occasion: string | null
  /** Lowercase words or phrases. */
  keywords: string[]
  /** Inclusive window as YYYY-MM-DD, either end optional. */
  startsOn: string | null
  endsOn: string | null
  priority: number
  isActive: boolean
  /** Product ids in the order they show. */
  productIds: string[]
}

export type RuleMatch = {
  rule: SuggestionRule
  reason: 'keyword' | 'occasion' | 'seasonal'
  /** The keyword that matched, for a keyword rule. */
  keyword?: string
}

const normalize = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'")

/** Whole words or phrases only: "bday" matches "happy bday!", "day" doesn't match "today". */
export function keywordInMessage(message: string, keyword: string): boolean {
  const words = normalize(keyword).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return false
  const phrase = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
  return new RegExp(`(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, 'u').test(normalize(message))
}

function inWindow(rule: SuggestionRule, today: string) {
  return (!rule.startsOn || today >= rule.startsOn) && (!rule.endsOn || today <= rule.endsOn)
}

/**
 * The rules that apply to a nod, in the order their gifts are used: keyword
 * matches, then occasion matches, then seasonal rules (a date window and no
 * keywords). Within each group, higher priority first. `occasion` is the
 * nod's detected occasion, if any; occasions of matched keyword rules count too.
 */
export function matchSuggestionRules(
  rules: SuggestionRule[],
  { message, today, occasion = null }: { message: string; today: string; occasion?: string | null },
): RuleMatch[] {
  const live = rules
    .filter((r) => r.isActive && inWindow(r, today))
    .sort((a, b) => b.priority - a.priority)

  const matches: RuleMatch[] = []
  const used = new Set<string>()
  const occasions = new Set<string>(occasion ? [occasion] : [])

  for (const rule of live) {
    const keyword = rule.keywords.find((k) => keywordInMessage(message, k))
    if (keyword === undefined) continue
    matches.push({ rule, reason: 'keyword', keyword })
    used.add(rule.id)
    if (rule.occasion) occasions.add(rule.occasion)
  }
  for (const rule of live) {
    if (used.has(rule.id) || !rule.occasion || !occasions.has(rule.occasion)) continue
    matches.push({ rule, reason: 'occasion' })
    used.add(rule.id)
  }
  for (const rule of live) {
    if (used.has(rule.id) || rule.keywords.length > 0 || (!rule.startsOn && !rule.endsOn)) continue
    matches.push({ rule, reason: 'seasonal' })
    used.add(rule.id)
  }
  return matches
}

/**
 * The Send row: gifts from keyword and occasion rules, then the AI's picks,
 * then seasonal rules (skipping any not in `candidates`, i.e. out of stock or
 * inactive, and duplicates), then the featured / in-stock fallback for any
 * slots left.
 */
export function buildSendRow<T extends SendRowCandidate>(
  candidates: T[],
  rules: SuggestionRule[],
  context: { message: string; today: string; occasion?: string | null; aiProductIds?: string[] },
  count = 3,
): { product: T; source: SendRowSource }[] {
  const byId = new Map(candidates.map((c) => [c.id, c]))
  const picks: { product: T; source: SendRowSource }[] = []
  const picked = new Set<string>()
  const add = (ids: string[], source: SendRowSource) => {
    for (const id of ids) {
      if (picks.length >= count) break
      const product = byId.get(id)
      if (!product || picked.has(id)) continue
      picks.push({ product, source })
      picked.add(id)
    }
  }

  const matches = matchSuggestionRules(rules, context)
  for (const { rule } of matches.filter((m) => m.reason !== 'seasonal')) add(rule.productIds, `rule:${rule.id}`)
  add(context.aiProductIds ?? [], 'ai')
  for (const { rule } of matches.filter((m) => m.reason === 'seasonal')) add(rule.productIds, `rule:${rule.id}`)

  const rest = pickSendRowGifts(candidates.filter((c) => !picked.has(c.id)), count - picks.length)
  return [...picks, ...rest]
}
