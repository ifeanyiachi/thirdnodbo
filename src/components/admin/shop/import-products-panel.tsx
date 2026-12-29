import { useRef, useState } from 'react'
import { AlertTriangle, Download, FileSpreadsheet, Loader2, XCircle, type LucideIcon } from 'lucide-react'
import { PanelError, SidePanel } from '@/components/admin/panel'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import { checkProductImport, importProducts } from '@/lib/admin-products.functions'
import { decodeCsv } from '@/lib/csv'
import { downloadCsv } from '@/lib/download'
import {
  MAX_IMPORT_FILE_MB,
  MAX_IMPORT_ROWS,
  PRODUCT_COLUMNS,
  productsToCsv,
  readProductsCsv,
  type ImportRow,
} from '@/lib/product-csv'
import { cn } from '@/lib/utils'

type RowPlan = Awaited<ReturnType<typeof checkProductImport>>[number]
type Checked = { fileName: string; rows: ImportRow[]; ignored: string[]; plan: RowPlan[] }

const products = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'product' : 'products'}`

/** Choose a file, see what it would do, then save it. Nothing changes before the last step. */
export function ImportProductsPanel({
  open,
  onClose,
  onImported,
}: {
  open: boolean
  onClose: () => void
  onImported: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [checked, setChecked] = useState<Checked | null>(null)
  const [busy, setBusy] = useState<'checking' | 'importing' | null>(null)
  const [error, setError] = useState('')

  const broken = checked?.plan.filter((p) => p.errors.length > 0) ?? []
  const ready = checked?.plan.filter((p) => p.errors.length === 0) ?? []
  const toCreate = ready.filter((p) => p.action === 'create')
  const toUpdate = ready.filter((p) => p.action === 'update')
  const unchanged = ready.length - toCreate.length - toUpdate.length
  const total = toCreate.length + toUpdate.length

  function close() {
    onClose()
    setChecked(null)
    setError('')
  }

  async function choose(file: File | undefined) {
    if (!file) return
    setError('')
    setChecked(null)
    setBusy('checking')
    try {
      if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) throw new Error('This is a spreadsheet file. In Excel or Google Sheets, save it as CSV first.')
      if (file.size > MAX_IMPORT_FILE_MB * 1024 * 1024) throw new Error(`This file is too big. The limit is ${MAX_IMPORT_FILE_MB} MB.`)
      const { rows, ignored } = readProductsCsv(decodeCsv(await file.arrayBuffer()))
      const plan = await checkProductImport({ data: { rows } })
      setChecked({ fileName: file.name, rows, ignored, plan })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read this file')
    } finally {
      setBusy(null)
    }
  }

  async function save() {
    if (!checked) return
    setError('')
    setBusy('importing')
    try {
      const result = await importProducts({ data: { rows: checked.rows } })
      toast.success(`Import finished: ${result.created} added, ${result.updated} updated`)
      onImported()
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import the products. Nothing was saved.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <SidePanel
      open={open}
      onClose={close}
      busy={busy === 'importing'}
      title="Import products"
      description="Add new products, or change existing ones, from a CSV file"
      className="sm:max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={busy === 'importing'}>Cancel</Button>
          {checked && (
            <Button variant="brand" onClick={save} disabled={busy !== null || broken.length > 0 || total === 0}>
              {busy === 'importing' ? 'Importing...' : total > 0 ? `Import ${products(total)}` : 'Nothing to import'}
            </Button>
          )}
        </>
      }
    >
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        aria-label="CSV file"
        className="hidden"
        onChange={(e) => {
          void choose(e.target.files?.[0])
          // So choosing the same file again, once fixed, counts as a change.
          e.target.value = ''
        }}
      />
      <PanelError>{error}</PanelError>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-4">
        <FileSpreadsheet className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate font-medium text-foreground">{checked?.fileName ?? 'Choose a CSV file'}</p>
          <p className="text-body-sm text-muted-foreground">
            {checked ? `${products(checked.rows.length)} in this file` : `Up to ${MAX_IMPORT_ROWS.toLocaleString('en-US')} products at a time`}
          </p>
        </div>
        <Button variant={checked ? 'outline' : 'brand'} size="sm" disabled={busy !== null} onClick={() => input.current?.click()}>
          {busy === 'checking' && <Loader2 className="animate-spin" />}
          {busy === 'checking' ? 'Checking...' : checked ? 'Choose again' : 'Choose file'}
        </Button>
      </div>

      {checked ? (
        <div className="mt-5 space-y-5" aria-live="polite">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Count label="To add" value={toCreate.length} />
            <Count label="To update" value={toUpdate.length} />
            <Count label="No change" value={unchanged} />
            <Count label="To fix" value={broken.length} bad={broken.length > 0} />
          </div>

          {checked.ignored.length > 0 && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-body-sm text-warning-strong">
              These columns aren’t in the template, so they are ignored: {checked.ignored.join(', ')}
            </p>
          )}

          {broken.length > 0 ? (
            <>
              <p className="text-foreground">Nothing has been saved. Fix these rows in your file, then choose it again.</p>
              <RowList plans={broken} />
            </>
          ) : (
            <RowList plans={[...ready].filter((p) => p.action !== 'unchanged' || p.warnings.length > 0)} />
          )}
        </div>
      ) : (
        <Guide />
      )}
    </SidePanel>
  )
}

function Count({ label, value, bad = false }: { label: string; value: number; bad?: boolean }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-body-sm text-muted-foreground">{label}</p>
      <p className={cn('text-title tabular-nums', bad ? 'text-destructive-strong' : 'text-foreground')}>{value.toLocaleString('en-US')}</p>
    </div>
  )
}

const FIRST_ROWS = 50

function RowList({ plans }: { plans: RowPlan[] }) {
  const [all, setAll] = useState(false)
  if (plans.length === 0) return null

  // Rows that need a look come first.
  const sorted = [...plans].sort((a, b) => Number(b.warnings.length > 0) - Number(a.warnings.length > 0) || a.row - b.row)
  const shown = all ? sorted : sorted.slice(0, FIRST_ROWS)

  return (
    <div>
      <ul className="divide-y divide-border rounded-xl border border-border">
        {shown.map((p) => (
          <li key={p.row} className="px-4 py-3">
            <div className="flex items-baseline gap-3">
              <span className="w-14 shrink-0 text-body-sm tabular-nums text-muted-foreground">Row {p.row}</span>
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{p.name}</span>
              <span className="shrink-0 text-body-sm text-muted-foreground">
                {p.errors.length > 0 ? '' : p.action === 'create' ? 'New' : p.action === 'update' ? 'Update' : 'No change'}
              </span>
            </div>
            <div className="space-y-1 pl-17 text-body-sm">
              {p.errors.map((e) => <Note key={e} icon={XCircle} className="text-destructive-strong">{e}</Note>)}
              {p.warnings.map((w) => <Note key={w} icon={AlertTriangle} className="text-warning-strong">{w}</Note>)}
              {p.errors.length === 0 && p.changes.map((c) => (
                <p key={c.column} className="break-words text-muted-foreground">
                  {c.column}: {c.from} → <span className="text-foreground">{c.to}</span>
                </p>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {!all && sorted.length > FIRST_ROWS && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(true)}>
          Show all {sorted.length.toLocaleString('en-US')} rows
        </Button>
      )}
    </div>
  )
}

function Note({ icon: Icon, className, children }: { icon: LucideIcon; className: string; children: string }) {
  return (
    <p className={cn('mt-1 flex gap-1.5', className)}>
      <Icon className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

function Guide() {
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-title-sm text-foreground">The template</h3>
        <Button variant="outline" size="sm" onClick={() => downloadCsv(productsToCsv([]), 'thirdnod-products-template.csv')}>
          <Download />
          Download template
        </Button>
      </div>
      <p className="mt-2 text-muted-foreground">
        To change products you already have, use Export CSV on the Products page. It gives you this same file, filled in.
        You’ll see every change before it is saved.
      </p>
      <p className="mt-2 text-muted-foreground">
        For existing products, a column you leave out isn’t touched. An empty cell clears the SKU, categories, description,
        commission, sale price or weight.
      </p>
      <dl className="mt-4 divide-y divide-border rounded-xl border border-border">
        {PRODUCT_COLUMNS.map((c) => (
          <div key={c.key} className="gap-4 px-4 py-2.5 sm:flex">
            <dt className="w-36 shrink-0 font-medium text-foreground">{c.header}</dt>
            <dd className="text-muted-foreground">{c.help}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
