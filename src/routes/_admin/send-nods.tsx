import { useEffect, useState } from 'react'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { ArrowLeft, Check, ClipboardPaste, Loader2, Plus, Shuffle, Trash2 } from 'lucide-react'
import { getAdminContentData, getDefaultDesignConfig, getThemePresets } from '@/lib/admin-content.functions'
import { sendBulkNods } from '@/lib/admin-bulk-nods.functions'
import {
  BULK_CHUNK, EMAIL_RE, MAX_BULK_NODS, MAX_MESSAGE,
  parsePastedRows, pickLeastUsed, type PastedRow,
} from '@/lib/bulk-nods'
import { inputClass } from '@/components/admin/content/content-helpers'
import { ThemePreview, backgroundStyle, paperStyle } from '@/components/admin/content/theme-preview'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { HEX_COLOR_RE } from '@/lib/constants'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_admin/send-nods')({
  beforeLoad: ({ context }) => {
    if (context.user.adminRole === 'support_agent') throw redirect({ to: '/nods' })
  },
  loader: async () => {
    const [content, presets, defaults] = await Promise.all([
      getAdminContentData(),
      getThemePresets(),
      getDefaultDesignConfig(),
    ])
    return { ...content, presets, defaults }
  },
  component: SendNodsPage,
})

type Row = PastedRow & {
  id: string
  /** A preset id, or null for the default design. */
  themeId: string | null
  status: 'draft' | 'sending' | 'sent' | 'failed'
  error?: string
}

const SHUFFLE = 'shuffle'
const DEFAULT = 'default'

const isBlank = (r: Row) => !r.name.trim() && !r.email.trim() && !r.message.trim()
const isOpen = (r: Row) => r.status === 'draft' || r.status === 'failed'

function problemWith(r: Row): string | null {
  if (!r.name.trim()) return 'Add a recipient name'
  if (r.name.trim().length > 255) return 'The recipient name is too long'
  if (!EMAIL_RE.test(r.email.trim())) return 'Add a valid email'
  if (!r.message.trim()) return 'Add a message'
  if (r.message.trim().length > MAX_MESSAGE) return `Keep the message under ${MAX_MESSAGE} characters`
  if (!r.sender.trim()) return 'Add a sender name'
  if (r.sender.trim().length > 100) return 'The sender name is too long'
  return null
}

function SendNodsPage() {
  const { assets, swatches, fonts, presets, defaults } = Route.useLoaderData()

  // Only what senders can use.
  const backgrounds = assets.filter((a) => a.isActive && (a.fileUrl || HEX_COLOR_RE.test(a.colorHex ?? '')))
  const papers = swatches.filter((s) => s.isActive && (s.previewUrl || HEX_COLOR_RE.test(s.colorHex ?? '')))
  const activeFonts = fonts.filter((f) => f.isActive)
  const usable = (list: { id: string }[], id: string | null) => !id || list.some((x) => x.id === id)
  const themes = presets.filter(
    (p) => p.isActive && usable(backgrounds, p.backgroundId) && usable(papers, p.swatchId) && usable(activeFonts, p.fontId),
  )
  const themeIds = themes.map((t) => t.id)

  /** The parts a theme gives a nod. Whatever a preset leaves out comes from the default design. */
  const partsOf = (themeId: string | null) => {
    const preset = themes.find((t) => t.id === themeId)
    const pick = <T extends { id: string }>(list: T[], id?: string | null, fallback?: string) =>
      list.find((x) => x.id === (id || fallback))
    return {
      background: pick(backgrounds, preset?.backgroundId, defaults.backgroundId),
      paper: pick(papers, preset?.swatchId, defaults.swatchId),
      font: pick(activeFonts, preset?.fontId, defaults.fontId),
    }
  }

  const [mode, setMode] = useState(SHUFFLE)

  const themeFor = (choice: string, used: Row[]) =>
    choice === SHUFFLE ? pickLeastUsed(themeIds, used.map((r) => r.themeId)) : choice === DEFAULT ? null : choice

  const withAdded = (rows: Row[], added: PastedRow[]) =>
    added.reduce<Row[]>((all, r) => [...all, {
      ...r,
      id: crypto.randomUUID(),
      themeId: themeFor(mode, all),
      status: 'draft',
    }], rows)

  const [rows, setRows] = useState<Row[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [pasting, setPasting] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!sending) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [sending])

  const filled = rows.filter((r) => !isBlank(r))
  const toSend = filled.filter(isOpen)
  const sent = rows.filter((r) => r.status === 'sent').length
  const failed = rows.filter((r) => r.status === 'failed').length
  const invalid = toSend.filter((r) => problemWith(r)).length
  const emails = filled.map((r) => r.email.trim().toLowerCase()).filter(Boolean)
  const repeated = new Set(emails.filter((e, i) => emails.indexOf(e) !== i))
  const active = rows.find((r) => r.id === activeId) ?? rows[0]
  const room = MAX_BULK_NODS - rows.length

  const update = (id: string, change: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...change } : r)))

  /** Gives every unsent nod a theme again. */
  const applyThemes = (choice: string) => {
    setMode(choice)
    setRows((all) =>
      all.reduce<Row[]>((done, r) => [...done, isOpen(r) ? { ...r, themeId: themeFor(choice, done) } : r], []),
    )
  }

  const pasted = parsePastedRows(pasteText)
  const addPasted = () => {
    setRows((all) => withAdded(all.filter((r) => !isBlank(r)), pasted))
    setPasteText('')
    setPasting(false)
  }

  async function send() {
    setConfirming(false)
    setSending(true)
    const batchId = crypto.randomUUID()
    for (let i = 0; i < toSend.length; i += BULK_CHUNK) {
      const group = toSend.slice(i, i + BULK_CHUNK)
      const ids = new Set(group.map((r) => r.id))
      setRows((all) => all.map((r) => (ids.has(r.id) ? { ...r, status: 'sending', error: undefined } : r)))
      try {
        const results = await sendBulkNods({
          data: {
            batchId,
            nods: group.map((r) => {
              const parts = partsOf(r.themeId)
              return {
                id: r.id,
                recipientName: r.name,
                email: r.email,
                message: r.message,
                senderName: r.sender,
                theme: {
                  backgroundId: parts.background?.id ?? null,
                  swatchId: parts.paper?.id ?? null,
                  fontId: parts.font?.id ?? null,
                },
              }
            }),
          },
        })
        const byId = new Map(results.map((r) => [r.id, r]))
        setRows((all) =>
          all.map((r) => {
            const result = byId.get(r.id)
            return result ? { ...r, status: result.ok ? 'sent' : 'failed', error: result.error } : r
          }),
        )
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Something went wrong'
        setRows((all) =>
          all.map((r) =>
            ids.has(r.id)
              ? { ...r, status: 'failed', error: `${reason}. Retrying is safe: a nod already sent isn't sent again.` }
              : r,
          ),
        )
      }
    }
    setSending(false)
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
      <Link to="/nods" className="flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3" />
        Nods
      </Link>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-foreground">Send nods</h1>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Send nods to up to {MAX_BULK_NODS} people at once. They appear on the public wall.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-foreground">
          Theme
          <select
            value={mode}
            disabled={sending}
            onChange={(e) => applyThemes(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
          >
            <option value={SHUFFLE}>Shuffle presets</option>
            <option value={DEFAULT}>Default design for all</option>
            {themes.map((t) => <option key={t.id} value={t.id}>{t.name} for all</option>)}
          </select>
        </label>
        {mode === SHUFFLE && themes.length > 1 && (
          <Button variant="outline" disabled={sending || toSend.length === 0} onClick={() => applyThemes(SHUFFLE)}>
            <Shuffle />
            Reshuffle
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" disabled={sending || room <= 0} onClick={() => setPasting(true)}>
            <ClipboardPaste />
            Paste from spreadsheet
          </Button>
          <Button
            variant="outline"
            disabled={sending || room <= 0}
            onClick={() => setRows((all) => withAdded(all, [{ name: '', email: '', message: '', sender: '' }]))}
          >
            <Plus />
            Add nod
          </Button>
        </div>
      </div>

      {themes.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          There are no active theme presets to shuffle, so every nod uses the default design.{' '}
          <Link to="/content" className="text-foreground underline">Add presets in Content</Link>
        </p>
      )}

      {rows.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-border bg-muted/30 py-16 text-center text-sm text-muted-foreground">
          Add a nod, or paste rows from a spreadsheet.
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <ol className="space-y-3">
            {rows.map((row, i) => {
              const locked = sending || row.status === 'sent'
              const problem = isBlank(row) ? null : problemWith(row)
              const parts = partsOf(row.themeId)
              const field = (key: 'name' | 'email' | 'message' | 'sender') => ({
                value: row[key],
                disabled: locked,
                onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(row.id, { [key]: e.target.value }),
                className: cn(inputClass, 'disabled:opacity-60'),
              })
              return (
                <li
                  key={row.id}
                  aria-label={`Nod ${i + 1}`}
                  onFocus={() => setActiveId(row.id)}
                  onClick={() => setActiveId(row.id)}
                  className={cn('rounded-xl border bg-card p-4', active?.id === row.id ? 'border-ring' : 'border-border')}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input aria-label="Recipient name" placeholder="Recipient name" {...field('name')} />
                    <input aria-label="Recipient email" type="email" placeholder="Email" {...field('email')} />
                    <textarea aria-label="Message" rows={3} placeholder="Message" {...field('message')} className={cn(inputClass, 'disabled:opacity-60 sm:col-span-2')} />
                    <input aria-label="Sender name" placeholder="From (sender name)" {...field('sender')} />
                    <div className="flex items-center gap-2">
                      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border" style={backgroundStyle(parts.background)}>
                        <span className="size-5 rounded-sm" style={paperStyle(parts.paper)} />
                      </span>
                      <select
                        aria-label="Theme"
                        value={row.themeId ?? DEFAULT}
                        disabled={locked}
                        onChange={(e) => update(row.id, { themeId: e.target.value === DEFAULT ? null : e.target.value })}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 text-sm disabled:opacity-60"
                      >
                        <option value={DEFAULT}>Default design</option>
                        {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                      {!locked && (
                        <Button variant="ghost" size="icon" aria-label={`Remove nod ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))}>
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>
                  <RowStatus
                    row={row}
                    problem={problem}
                    repeated={repeated.has(row.email.trim().toLowerCase())}
                  />
                </li>
              )
            })}
          </ol>
          {active && (
            <div className="lg:sticky lg:top-0">
              <p className="mb-2 text-sm font-medium text-foreground">
                Preview <span className="font-normal text-muted-foreground">nod {rows.indexOf(active) + 1}</span>
              </p>
              <ThemePreview {...partsOf(active.themeId)} message={active.message} />
            </div>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <div className="mt-6 flex items-center gap-4 border-t border-border pt-4">
          <p aria-live="polite" className="flex-1 text-sm text-muted-foreground">
            {sent > 0 && `${sent} sent. `}
            {failed > 0 && `${failed} failed. `}
            {!sending && toSend.length > 0 && (invalid > 0 ? `${invalid} of ${toSend.length} need fixing.` : `${toSend.length} ready to send.`)}
          </p>
          <Button variant="brand" size="lg" disabled={sending || toSend.length === 0 || invalid > 0} onClick={() => setConfirming(true)}>
            {sending && <Loader2 className="animate-spin" />}
            {sending ? 'Sending...' : toSend.length > 0 && toSend.every((r) => r.status === 'failed') ? `Retry ${toSend.length} failed` : `Send ${toSend.length}`}
          </Button>
        </div>
      )}

      <Dialog open={pasting} onOpenChange={setPasting}>
        <DialogContent className="sm:max-w-xl">
          <DialogTitle>Paste from spreadsheet</DialogTitle>
          <DialogDescription>
            Copy the columns in this order: name, email, message, sender (optional).
          </DialogDescription>
          <textarea
            aria-label="Spreadsheet rows"
            rows={10}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            className={inputClass}
          />
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm text-muted-foreground">
              {pasted.length > room
                ? `There is room for ${room} more of the ${pasted.length} rows pasted.`
                : pasted.length > 0 && `${pasted.length} ${pasted.length === 1 ? 'row' : 'rows'} found.`}
            </p>
            <Button disabled={pasted.length === 0 || pasted.length > room} onClick={addPasted}>Add rows</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogTitle>Send {toSend.length} {toSend.length === 1 ? 'nod' : 'nods'}?</DialogTitle>
          <DialogDescription>
            Each person is emailed right away. This can&apos;t be undone.
            {repeated.size > 0 && ` ${repeated.size} ${repeated.size === 1 ? 'address appears' : 'addresses appear'} more than once.`}
          </DialogDescription>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="brand" onClick={() => void send()}>Send now</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RowStatus({ row, problem, repeated }: { row: Row; problem: string | null; repeated: boolean }) {
  if (row.status === 'sent') {
    return (
      <p className="mt-2 flex items-center gap-1 text-xs text-green-700">
        <Check className="size-3" />
        Sent.{' '}
        <a
          href={`${import.meta.env.VITE_THIRDNOD_URL ?? 'https://thirdnod.com'}/n/${row.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          View nod
        </a>
      </p>
    )
  }
  if (row.status === 'sending') return <p className="mt-2 text-xs text-muted-foreground">Sending...</p>
  return (
    <>
      {row.error && <p role="alert" className="mt-2 text-xs text-destructive">{row.error}</p>}
      {problem && <p className="mt-2 text-xs text-amber-700">{problem}</p>}
      {repeated && <p className="mt-2 text-xs text-amber-700">This email is on more than one nod.</p>}
    </>
  )
}
