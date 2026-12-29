import { useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import { uploadImage } from '@/lib/upload.functions'
import { nameFromFilename } from '@/components/admin/multi-image-uploader'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface ImageUploaderProps {
  label: string
  value: string
  onChange: (url: string) => void
  onName?: (name: string) => void
  folder: string
  required?: boolean
}

export function ImageUploader({
  label,
  value,
  onChange,
  onName,
  folder,
  required,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'uploading' | 'error'>('idle')
  const [errorMsg, setErrorMsg] = useState('')

  async function handleFile(file: File) {
    setStatus('uploading')
    setErrorMsg('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('folder', folder)

      const { publicUrl } = await uploadImage({ data: formData })

      onChange(publicUrl)
      onName?.(nameFromFilename(file.name))
      setStatus('idle')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed')
      setStatus('error')
    }
  }

  return (
    <div className="space-y-1.5">
      <Label className="text-body font-medium text-foreground">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>

      {value && (
        <div className="relative mb-1.5 h-20 w-full overflow-hidden rounded-lg border border-border bg-muted/50">
          <img src={value} alt="preview" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange('')}
            className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-background/80 text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      <div
        onClick={() => inputRef.current?.click()}
        className={cn(
          'flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2.5 text-body transition-colors hover:bg-muted/60',
          status === 'uploading' && 'pointer-events-none opacity-60',
        )}
      >
        <Upload className="size-4 shrink-0 text-muted-foreground" />
        <span className="text-muted-foreground">
          {status === 'uploading' ? 'Uploading…' : value ? 'Replace file' : 'Choose file'}
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) handleFile(file)
          e.target.value = ''
        }}
      />

      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Or paste a URL…"
        className="text-caption"
      />

      {status === 'error' && (
        <p className="text-caption text-destructive">{errorMsg}</p>
      )}
    </div>
  )
}
