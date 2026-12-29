import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Loader2, Check } from 'lucide-react'
import { saveDefaultDesignConfig } from '@/lib/admin-content.functions'
import { Button } from '@/components/ui/button'
import { HEX_COLOR_RE } from '@/lib/constants'
import { cn } from '@/lib/utils'

import type { getAdminContentData } from '@/lib/admin-content.functions'
type Asset = Awaited<ReturnType<typeof getAdminContentData>>['assets'][number]
type Swatch = Awaited<ReturnType<typeof getAdminContentData>>['swatches'][number]
type Font = Awaited<ReturnType<typeof getAdminContentData>>['fonts'][number]

export function DefaultDesignSection({
  assets,
  swatches,
  fonts,
  initialConfig,
}: {
  assets: Asset[]
  swatches: Swatch[]
  fonts: Font[]
  initialConfig: { backgroundId?: string; swatchId?: string; fontId?: string }
}) {
  const router = useRouter()
  const [bgId, setBgId] = useState(initialConfig.backgroundId ?? '')
  const [swatchId, setSwatchId] = useState(initialConfig.swatchId ?? '')
  const [fontId, setFontId] = useState(initialConfig.fontId ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  // Only what senders can use.
  const usableAssets = assets.filter((a) => a.isActive && (a.fileUrl || HEX_COLOR_RE.test(a.colorHex ?? '')))
  const usableSwatches = swatches.filter((s) => s.isActive && (s.previewUrl || HEX_COLOR_RE.test(s.colorHex ?? '')))

  const handleSave = async () => {
    setSaving(true)
    setSaved(false)
    setError('')
    try {
      await saveDefaultDesignConfig({
        data: {
          backgroundId: bgId || undefined,
          swatchId: swatchId || undefined,
          fontId: fontId || undefined,
        },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the defaults')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-body-lg font-semibold text-foreground">Default design</h2>
        <p className="mt-0.5 text-body text-muted-foreground">
          Used when a nod has no theme of its own, and for any part a preset leaves on Default.
        </p>
      </div>

      {/* Default Background */}
      <div>
        <h3 className="mb-3 text-body font-medium text-foreground">Default Background</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBgId('')}
            className={cn(
              'flex size-12 items-center justify-center rounded-lg border-2 text-micro text-muted-foreground transition-colors',
              bgId === '' ? 'border-brand bg-brand/5' : 'border-border',
            )}
          >
            None
          </button>
          {usableAssets.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setBgId(a.id)}
              title={a.name}
              className={cn(
                'relative size-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all',
                bgId === a.id ? 'border-brand ring-2 ring-brand/30' : 'border-border',
              )}
              style={
                a.colorHex
                  ? { backgroundColor: a.colorHex }
                  : a.thumbnailUrl
                    ? { backgroundImage: `url(${a.thumbnailUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                    : a.fileUrl
                      ? { backgroundImage: `url(${a.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                      : {}
              }
            >
              {bgId === a.id && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                  <Check className="size-4 text-white" />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Default Swatch */}
      <div>
        <h3 className="mb-3 text-body font-medium text-foreground">Default Nod Swatch</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSwatchId('')}
            className={cn(
              'flex size-12 items-center justify-center rounded-lg border-2 text-micro text-muted-foreground transition-colors',
              swatchId === '' ? 'border-brand bg-brand/5' : 'border-border',
            )}
          >
            None
          </button>
          {usableSwatches.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSwatchId(s.id)}
              title={s.name}
              className={cn(
                'relative size-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all',
                swatchId === s.id ? 'border-brand ring-2 ring-brand/30' : 'border-border',
              )}
              style={
                s.previewUrl
                  ? { backgroundImage: `url(${s.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : { backgroundColor: s.colorHex ?? '#f7f5f2' }
              }
            >
              {swatchId === s.id && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                  <Check className="size-4 text-white" />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Default Font */}
      <div>
        <h3 className="mb-3 text-body font-medium text-foreground">Default Font</h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFontId('')}
            className={cn(
              'rounded-lg border-2 px-3 py-2 text-body transition-colors',
              fontId === '' ? 'border-brand bg-brand/5' : 'border-border',
            )}
          >
            System default
          </button>
          {fonts.filter((f) => f.isActive).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFontId(f.id)}
              className={cn(
                'rounded-lg border-2 px-3 py-2 text-body transition-colors',
                fontId === f.id ? 'border-brand bg-brand/5' : 'border-border',
              )}
            >
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="text-body text-destructive">{error}</p>}
      <Button variant="brand" onClick={handleSave} disabled={saving} className="gap-1.5">
        {saving ? (
          <><Loader2 className="size-3.5 animate-spin" /> Saving...</>
        ) : saved ? (
          'Saved!'
        ) : (
          'Save defaults'
        )}
      </Button>
    </div>
  )
}
