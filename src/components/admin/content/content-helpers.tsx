import type { UploadResult } from '@/components/admin/multi-image-uploader'
import { nameFromFilename } from '@/components/admin/multi-image-uploader'

export const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export function isDuplicateName(
  name: string,
  items: { id: string; name: string }[],
  editId?: string,
): boolean {
  const lower = name.trim().toLowerCase()
  return items.some(
    (i) => i.name.toLowerCase() === lower && i.id !== editId,
  )
}

export function deduplicateBulk(
  results: UploadResult[],
  existingNames: string[],
): { unique: UploadResult[]; skipped: number } {
  const seen = new Set(existingNames.map((n) => n.toLowerCase()))
  const unique: UploadResult[] = []
  let skipped = 0
  for (const r of results) {
    const name = nameFromFilename(r.filename).toLowerCase()
    if (seen.has(name)) {
      skipped++
    } else {
      seen.add(name)
      unique.push(r)
    }
  }
  return { unique, skipped }
}

export function Empty({ label }: { label: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}
