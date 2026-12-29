import { useState, useEffect, useCallback } from 'react'
import { CheckCircle2, XCircle, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastType = 'success' | 'error'
type ToastItem = { id: number; message: string; type: ToastType }

let _addToast: ((message: string, type: ToastType) => void) | null = null
let _nextId = 0

export const toast = {
  success: (message: string) => _addToast?.(message, 'success'),
  error: (message: string) => _addToast?.(message, 'error'),
}

export function Toaster() {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const addToast = useCallback((message: string, type: ToastType) => {
    const id = ++_nextId
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4000)
  }, [])

  useEffect(() => {
    _addToast = addToast
    return () => { _addToast = null }
  }, [addToast])

  if (!toasts.length) return null

  return (
    <div className="fixed top-4 right-4 z-[99999] flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'flex items-center gap-2.5 rounded-lg border px-4 py-3 shadow-lg text-body animate-in slide-in-from-top-2 fade-in duration-200',
            t.type === 'success'
              ? 'border-success/30 bg-success-soft text-success-strong'
              : 'border-destructive/30 bg-destructive-soft text-destructive-strong',
          )}
        >
          {t.type === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <XCircle className="size-4 shrink-0" />
          )}
          <span className="flex-1">{t.message}</span>
          <button
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
