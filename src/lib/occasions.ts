/**
 * The seven occasions a gift-suggestion rule can target.
 * SYNC: keys and labels from the main repo's src/lib/occasions.ts.
 */
export const OCCASION_OPTIONS = [
  { key: 'congratulations', label: 'Congratulations' },
  { key: 'farewell', label: 'Farewell' },
  { key: 'thank_you', label: 'Thank You' },
  { key: 'birthday', label: 'Birthday' },
  { key: 'work_anniversary', label: 'Work Anniversary' },
  { key: 'just_because', label: 'Just Because' },
  { key: 'custom', label: 'Custom' },
] as const

export type OccasionKey = (typeof OCCASION_OPTIONS)[number]['key']

export function occasionLabel(key: string | null) {
  return OCCASION_OPTIONS.find((o) => o.key === key)?.label ?? null
}
