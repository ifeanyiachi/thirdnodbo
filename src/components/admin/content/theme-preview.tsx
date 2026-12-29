import { useEffect } from 'react'
import type { getAdminContentData } from '@/lib/admin-content.functions'

type Content = Awaited<ReturnType<typeof getAdminContentData>>
export type Asset = Content['assets'][number]
export type Swatch = Content['swatches'][number]
export type Font = Content['fonts'][number]

// The main app's built-in colours for a part nobody has set.
const FALLBACK_BACKGROUND = '#fde8da'
const FALLBACK_PAPER = '#f7f5f2'

const cover = (url: string) => ({
  backgroundImage: `url("${url}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
})

export function backgroundStyle(asset: Asset | null | undefined): React.CSSProperties {
  if (asset?.colorHex) return { backgroundColor: asset.colorHex }
  if (asset?.fileUrl) return cover(asset.fileUrl)
  return { backgroundColor: FALLBACK_BACKGROUND }
}

export function paperStyle(paper: Swatch | null | undefined): React.CSSProperties {
  if (paper?.previewUrl) return cover(paper.previewUrl)
  return { backgroundColor: paper?.colorHex ?? FALLBACK_PAPER }
}

function safeFamily(name: string) {
  return name.replace(/[^a-zA-Z0-9 _-]/g, '')
}

export function fontFamily(font: Font | null | undefined) {
  return font ? `'${safeFamily(font.familyName)}', sans-serif` : undefined
}

/** Loads a font row the way the main app does: "google:Family", a Google Fonts link, or a font file. */
export function useFontFace(font: Font | null | undefined) {
  useEffect(() => {
    if (!font) return
    const family = safeFamily(font.familyName)
    const id = `font-${family.replace(/\s+/g, '-')}`
    if (!family || document.getElementById(id)) return
    const google = font.fileUrl.startsWith('google:')
      ? `https://fonts.googleapis.com/css2?family=${font.fileUrl.slice(7).replace(/[^a-zA-Z0-9+ -]/g, '')}:wght@400;500;600;700&display=swap`
      : font.fileUrl.startsWith('https://fonts.googleapis.com/')
        ? font.fileUrl
        : null
    if (google) {
      const link = document.createElement('link')
      link.id = id
      link.rel = 'stylesheet'
      link.href = google
      document.head.appendChild(link)
    } else if (font.fileUrl.startsWith('https://')) {
      const style = document.createElement('style')
      style.id = id
      style.textContent = `@font-face { font-family: '${family}'; src: url('${CSS.escape(font.fileUrl)}'); font-display: swap; }`
      document.head.appendChild(style)
    }
  }, [font])
}

/** Light ink on a dark solid paper, as the recipient sees it. */
function inkFor(paper: Swatch | null | undefined) {
  const hex = !paper?.previewUrl && paper?.colorHex
  if (!hex) return '#1e1a17'
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r! * 0.299 + g! * 0.587 + b! * 0.114 < 128 ? '#f1f5f9' : '#1e1a17'
}

/** A sample nod in the given theme, like the card in the nod creator. */
export function ThemePreview({
  background,
  paper,
  font,
  compact,
  message,
}: {
  background: Asset | null | undefined
  paper: Swatch | null | undefined
  font: Font | null | undefined
  /** A small tile for the preset list. */
  compact?: boolean
  /** Shown instead of the sample text. */
  message?: string
}) {
  useFontFace(font)
  return (
    <div className={compact ? 'p-4' : 'rounded-2xl p-4'} style={backgroundStyle(background)}>
      <div
        className={compact ? 'h-28 overflow-hidden rounded-md p-3 text-body' : 'min-h-80 rounded-[10px] p-8 text-body-lg shadow-md'}
        style={{ ...paperStyle(paper), color: inkFor(paper), fontFamily: fontFamily(font), lineHeight: 1.6 }}
      >
        {compact ? (
          'Thank you for always showing up.'
        ) : message ? (
          <p className="whitespace-pre-wrap break-words">{message}</p>
        ) : (
          <>
            <p>Dear Ada,</p>
            <p className="mt-3">
              Thank you for always showing up, even on the days nobody asked you to. It meant more than I said at the time.
            </p>
            <p className="mt-3">With love, Tobi</p>
          </>
        )}
      </div>
    </div>
  )
}
