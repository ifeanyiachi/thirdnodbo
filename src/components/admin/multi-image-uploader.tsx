import { useEffect, useRef, useState } from 'react'
import { Upload, X, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { uploadImage } from '@/lib/upload.functions'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface FileEntry {
  id: string
  file: File
  preview: string
  status: 'pending' | 'uploading' | 'done' | 'error'
  url?: string
  error?: string
}

export interface UploadResult {
  url: string
  filename: string
}

interface MultiImageUploaderProps {
  folder: string
  onComplete: (results: UploadResult[]) => void
  onCancel: () => void
}

export function nameFromFilename(filename: string): string {
  return (
    filename
      .replace(/\.[^.]+$/, '')
      .replace(/[-_.]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || filename
  )
}

export function MultiImageUploader({ folder, onComplete, onCancel }: MultiImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(true)
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [partialResults, setPartialResults] = useState<UploadResult[]>([])
  const [hasErrors, setHasErrors] = useState(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  function addFiles(files: FileList | File[]) {
    setEntries((prev) => [
      ...prev,
      ...Array.from(files).map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        preview: URL.createObjectURL(file),
        status: 'pending' as const,
      })),
    ])
  }

  function removeEntry(id: string) {
    setEntries((prev) => {
      const entry = prev.find((e) => e.id === id)
      if (entry?.preview) URL.revokeObjectURL(entry.preview)
      return prev.filter((e) => e.id !== id)
    })
  }

  async function handleUpload() {
    const toUpload = entries.filter((e) => e.status === 'pending')
    if (toUpload.length === 0) return

    setIsUploading(true)
    const results: UploadResult[] = []
    let errorCount = 0

    await Promise.allSettled(
      toUpload.map(async (entry) => {
        setEntries((prev) =>
          prev.map((e) => (e.id === entry.id ? { ...e, status: 'uploading' as const } : e)),
        )
        try {
          const formData = new FormData()
          formData.append('file', entry.file)
          formData.append('folder', folder)
          const { publicUrl } = await uploadImage({ data: formData })
          setEntries((prev) =>
            prev.map((e) =>
              e.id === entry.id ? { ...e, status: 'done' as const, url: publicUrl } : e,
            ),
          )
          results.push({ url: publicUrl, filename: entry.file.name })
        } catch (err) {
          errorCount++
          setEntries((prev) =>
            prev.map((e) =>
              e.id === entry.id
                ? {
                    ...e,
                    status: 'error' as const,
                    error: err instanceof Error ? err.message : 'Upload failed',
                  }
                : e,
            ),
          )
        }
      }),
    )

    if (!mountedRef.current) return

    setIsUploading(false)

    if (results.length > 0) {
      setPartialResults(results)
      if (errorCount > 0) setHasErrors(true)
    }
  }

  const pendingCount = entries.filter((e) => e.status === 'pending').length
  const doneCount = entries.filter((e) => e.status === 'done').length
  const errorCount = entries.filter((e) => e.status === 'error').length
  const allUploaded = entries.length > 0 && pendingCount === 0 && !isUploading

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          if (e.dataTransfer.files) addFiles(e.dataTransfer.files)
        }}
        onClick={entries.length === 0 ? () => inputRef.current?.click() : undefined}
        className={cn(
          'rounded-xl border-2 border-dashed transition-colors',
          entries.length === 0 && 'cursor-pointer',
          isDragging
            ? 'border-foreground bg-muted/60'
            : entries.length === 0
              ? 'border-border bg-muted/30 hover:bg-muted/50'
              : 'border-border',
        )}
      >
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <Upload className="size-8 text-muted-foreground" />
            <div>
              <p className="text-body font-medium text-foreground">
                Drop images here or click to browse
              </p>
              <p className="mt-0.5 text-caption text-muted-foreground">
                JPG, PNG, WebP, GIF, SVG · 10 MB each
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 lg:grid-cols-6">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted/50"
                >
                  <img
                    src={entry.preview}
                    alt={entry.file.name}
                    className="h-full w-full object-cover"
                  />

                  {entry.status === 'uploading' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-background/60">
                      <Loader2 className="size-4 animate-spin" />
                    </div>
                  )}
                  {entry.status === 'done' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-success/20">
                      <CheckCircle className="size-4 text-success-strong" />
                    </div>
                  )}
                  {entry.status === 'error' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-destructive/20 p-1">
                      <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                      <p className="line-clamp-2 text-center text-micro leading-tight text-destructive">
                        {entry.error}
                      </p>
                    </div>
                  )}
                  {entry.status === 'pending' && !isUploading && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeEntry(entry.id)
                      }}
                      className="absolute right-1 top-1 hidden size-5 items-center justify-center rounded-full bg-background/80 hover:bg-background group-hover:flex"
                    >
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              ))}

              {!isUploading && !hasErrors && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    inputRef.current?.click()
                  }}
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border text-muted-foreground transition-colors hover:bg-muted/40"
                >
                  <Upload className="size-4" />
                  <span className="text-micro">Add more</span>
                </button>
              )}
            </div>

            {(doneCount > 0 || errorCount > 0) && !isUploading && (
              <p className="mt-2.5 text-caption">
                {doneCount > 0 && (
                  <span className="text-success-strong">{doneCount} uploaded</span>
                )}
                {doneCount > 0 && errorCount > 0 && (
                  <span className="text-muted-foreground">, </span>
                )}
                {errorCount > 0 && (
                  <span className="text-destructive">{errorCount} failed</span>
                )}
              </p>
            )}
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files)
          e.target.value = ''
        }}
      />

      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={isUploading}>
          Cancel
        </Button>

        <div className="flex items-center gap-2">
          {allUploaded && partialResults.length === 0 && errorCount > 0 && (
            <>
              <span className="text-caption text-destructive">All uploads failed — check console</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setEntries((prev) =>
                    prev.map((e) =>
                      e.status === 'error' ? { ...e, status: 'pending', error: undefined } : e,
                    ),
                  )
                }
              >
                Retry
              </Button>
            </>
          )}

          {pendingCount > 0 && (
            <Button variant="brand" size="sm" onClick={handleUpload} disabled={isUploading}>
              {isUploading ? (
                <>
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  Uploading…
                </>
              ) : (
                `Upload ${pendingCount} ${pendingCount === 1 ? 'image' : 'images'}`
              )}
            </Button>
          )}

          {allUploaded && partialResults.length > 0 && (
            <Button variant="brand" size="sm" onClick={() => onComplete(partialResults)}>
              Save {partialResults.length}{' '}
              {partialResults.length === 1 ? 'item' : 'items'}
              {hasErrors && errorCount > 0 && ` (${errorCount} failed)`}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
