import { useState, useMemo } from 'react'
import DOMPurify from 'dompurify'
import { Plus, Loader2, X, Send, CheckCircle2, AlertCircle } from 'lucide-react'
import { sendTestTemplateEmail } from '@/lib/admin-settings.functions'
import { Button } from '@/components/ui/button'
import { ToggleField } from '@/components/admin/toggle-field'
import { cn } from '@/lib/utils'
import { textareaFieldClass, fieldClass } from '@/components/ui/input'
import { SidePanel, PanelActions } from '@/components/admin/panel'

const inputClass =
  fieldClass

export type TemplateVariable = { name: string; description: string; sample: string }

export type TemplateForm = {
  id?: string
  slug: string
  name: string
  subject: string
  htmlBody: string
  textBody: string
  variables: TemplateVariable[]
  isActive: boolean
}

export function TemplateEditor({
  form,
  onChange,
  onSave,
  onCancel,
  isPending,
}: {
  form: TemplateForm
  onChange: (f: TemplateForm) => void
  onSave: () => void
  onCancel: () => void
  isPending: boolean
}) {
  const [isTesting, setIsTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null)

  const previewHtml = useMemo(() => {
    let html = form.htmlBody
    for (const v of form.variables) {
      html = html.replace(
        new RegExp(`\\{\\{${v.name}\\}\\}`, 'g'),
        `<span style="background:#fef3c7;padding:1px 4px;border-radius:3px;">${v.sample || v.name}</span>`,
      )
    }
    return DOMPurify.sanitize(html)
  }, [form.htmlBody, form.variables])

  function addVariable() {
    onChange({
      ...form,
      variables: [...form.variables, { name: '', description: '', sample: '' }],
    })
  }

  function updateVariable(index: number, field: keyof TemplateVariable, value: string) {
    const updated = [...form.variables]
    updated[index] = { ...updated[index], [field]: value }
    onChange({ ...form, variables: updated })
  }

  function removeVariable(index: number) {
    onChange({
      ...form,
      variables: form.variables.filter((_, i) => i !== index),
    })
  }

  async function handleSendTest() {
    if (!form.id) return
    setIsTesting(true)
    setTestResult(null)
    try {
      const result = await sendTestTemplateEmail({
        data: { templateId: form.id },
      })
      setTestResult(result)
    } catch (err) {
      setTestResult({ ok: false, error: err instanceof Error ? err.message : 'Test failed' })
    } finally {
      setIsTesting(false)
    }
  }

  return (
    <SidePanel
      open
      onClose={onCancel}
      busy={isPending}
      title={form.id ? 'Edit email template' : 'New email template'}
      className="sm:max-w-3xl"
      footer={
        <PanelActions
          onCancel={onCancel}
          onSave={onSave}
          saving={isPending}
          disabled={!form.slug.trim() || !form.name.trim() || !form.htmlBody.trim()}
        />
      }
    >
      <div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="tpl-slug" className="block text-body font-medium text-foreground">Slug</label>
            <input
              type="text"
              id="tpl-slug"
              value={form.slug}
              onChange={(e) => onChange({ ...form, slug: e.target.value })}
              placeholder="nod-received"
              readOnly={!!form.id}
              className={cn(inputClass, form.id ? 'opacity-60' : '')}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="tpl-name" className="block text-body font-medium text-foreground">Name</label>
            <input
              type="text"
              id="tpl-name"
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
              placeholder="Nod Received"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="tpl-subject" className="block text-body font-medium text-foreground">Subject</label>
            <input
              type="text"
              id="tpl-subject"
              value={form.subject}
              onChange={(e) => onChange({ ...form, subject: e.target.value })}
              placeholder="{{senderName}} sent you a nod"
              className={inputClass}
            />
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <label className="block text-body font-medium text-foreground">Template Variables</label>
            <Button size="xs" variant="outline" onClick={addVariable} className="gap-1">
              <Plus className="size-3" />
              Add
            </Button>
          </div>
          {form.variables.length === 0 ? (
            <p className="text-caption text-muted-foreground">
              No variables defined. Use {'{{variableName}}'} syntax in the template body.
            </p>
          ) : (
            <div className="space-y-2">
              {form.variables.map((v, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={v.name}
                    onChange={(e) => updateVariable(i, 'name', e.target.value)}
                    placeholder="variableName"
                    className={cn(inputClass, 'w-36 font-mono text-caption')}
                  />
                  <input
                    type="text"
                    value={v.description}
                    onChange={(e) => updateVariable(i, 'description', e.target.value)}
                    placeholder="Description"
                    className={cn(inputClass, 'flex-1 text-caption')}
                  />
                  <input
                    type="text"
                    value={v.sample}
                    onChange={(e) => updateVariable(i, 'sample', e.target.value)}
                    placeholder="Sample value"
                    className={cn(inputClass, 'w-36 text-caption')}
                  />
                  <Button size="icon-xs" variant="ghost" onClick={() => removeVariable(i)}>
                    <X className="size-3 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-5 gap-4">
          <div className="col-span-3 space-y-1.5">
            <label htmlFor="tpl-html" className="block text-body font-medium text-foreground">HTML Body</label>
            <textarea
              id="tpl-html"
              value={form.htmlBody}
              onChange={(e) => onChange({ ...form, htmlBody: e.target.value })}
              placeholder="<div>Your email HTML here...</div>"
              className={cn(textareaFieldClass, 'h-80 resize-y font-mono')}
              spellCheck={false}
            />
          </div>
          <div className="col-span-2 space-y-1.5">
            <label className="block text-body font-medium text-foreground">Preview</label>
            <div className="h-80 overflow-auto border border-border bg-white p-4">
              <div
                style={{ maxWidth: 600, margin: '0 auto' }}
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <label htmlFor="tpl-text" className="block text-body font-medium text-foreground">Plain Text Body (optional)</label>
          <textarea
            id="tpl-text"
            value={form.textBody}
            onChange={(e) => onChange({ ...form, textBody: e.target.value })}
            placeholder="Plain text version of the email..."
            className={cn(textareaFieldClass, 'h-24 resize-y')}
          />
        </div>

        <div className="mt-5">
          <ToggleField
            label="Active"
            checked={form.isActive}
            onChange={(v) => onChange({ ...form, isActive: v })}
          />
        </div>
      </div>

      {form.id && (
        <div className="mt-6 border-t border-border pt-5">
          <h3 className="mb-4 text-body font-semibold text-foreground">
            Send Test Email
          </h3>
          <p className="mb-3 text-caption text-muted-foreground">
            Sends this template with sample variable values to your own address.
          </p>
          <Button
            onClick={handleSendTest}
            disabled={isTesting}
            variant="outline"
          >
            {isTesting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            {isTesting ? 'Sending...' : 'Send Test'}
          </Button>
          {testResult && (
            <div
              className={cn(
                'mt-3 flex items-center gap-2 text-caption',
                testResult.ok ? 'text-success-strong' : 'text-destructive',
              )}
            >
              {testResult.ok ? (
                <CheckCircle2 className="size-3.5 shrink-0" />
              ) : (
                <AlertCircle className="size-3.5 shrink-0" />
              )}
              {testResult.ok ? 'Test email sent successfully!' : testResult.error}
            </div>
          )}
        </div>
      )}
    </SidePanel>
  )
}
