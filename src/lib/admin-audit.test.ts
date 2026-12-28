import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { requestHeaders } from '@/test/request'
import {
  deleteAdminInternalNote,
  getAdminAuditLogs,
  getAdminInternalNotes,
  getAuditFilterOptions,
  upsertAdminInternalNote,
} from './admin-audit.functions'
import { logAdminAction } from './admin-log'
import { updateFeatureFlag } from './admin-settings.functions'
import { adminActionLogs, adminInternalNotes, featureFlags } from './db/schema'

let adminId: string
const target = { targetType: 'user', targetId: crypto.randomUUID() }

beforeAll(async () => {
  await createTables()
  const admin = await createUser({ adminRole: 'admin' })
  adminId = admin.id
  await signInAs(admin.email)
})

beforeEach(async () => {
  await testDb.delete(adminActionLogs)
  await testDb.delete(adminInternalNotes)
})

describe('audit log', () => {
  it('records a real admin action and shows it on the page', async () => {
    const [flag] = await testDb.insert(featureFlags).values({ key: 'test_flag' }).returning()
    await updateFeatureFlag({ data: { id: flag.id, enabled: true } })

    const { items, total } = await getAdminAuditLogs({ data: {} })
    expect(total).toBe(1)
    expect(items[0]).toMatchObject({
      adminId,
      action: 'update_feature_flag',
      targetId: flag.id,
      details: { key: 'test_flag', enabled: { from: false, to: true } },
    })
    expect(await getAuditFilterOptions()).toMatchObject({
      actions: ['update_feature_flag'],
      targetTypes: ['feature_flag'],
      admins: [{ id: adminId }],
    })
  })

  it('records targets that are not UUIDs', async () => {
    await logAdminAction(adminId, 'ai_settings_update', 'ai_agent_settings', 'default')
    expect((await getAdminAuditLogs({ data: { targetType: 'ai_agent_settings' } })).items[0].targetId).toBe('default')
  })

  it('reports a lost entry without failing the action or printing its details', async () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      logAdminAction(crypto.randomUUID(), 'update_product', 'product', null, { note: 'private-text' }),
    ).resolves.toBeUndefined()
    expect(report).toHaveBeenCalledOnce()
    expect(JSON.stringify(report.mock.calls[0])).toContain('update_product')
    expect(JSON.stringify(report.mock.calls[0])).not.toContain('private-text')
    report.mockRestore()
  })
})

describe('internal notes', () => {
  it('can be added, edited, found and deleted, with each step logged', async () => {
    await upsertAdminInternalNote({ data: { ...target, content: ' First ' } })
    const [note] = (await getAdminInternalNotes({ data: { targetType: 'user' } })).items
    expect(note).toMatchObject({ ...target, adminId, content: 'First' })

    await upsertAdminInternalNote({ data: { ...target, id: note.id, content: 'Second' } })
    expect((await getAdminInternalNotes({ data: { search: 'second' } })).total).toBe(1)

    await deleteAdminInternalNote({ data: { id: note.id } })
    expect((await getAdminInternalNotes({ data: {} })).total).toBe(0)

    const logs = await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.targetId, target.targetId))
    expect(logs.map((l) => l.action).sort()).toEqual([
      'create_internal_note',
      'delete_internal_note',
      'update_internal_note',
    ])
  })

  it('log an edit against the real target, whatever the browser sends', async () => {
    await upsertAdminInternalNote({ data: { ...target, content: 'First' } })
    const [{ id }] = await testDb.select().from(adminInternalNotes)
    await upsertAdminInternalNote({
      data: { id, targetType: 'order', targetId: crypto.randomUUID(), content: 'Edited' },
    })
    const [log] = await testDb.select().from(adminActionLogs).where(eq(adminActionLogs.action, 'update_internal_note'))
    expect(log).toMatchObject(target)
  })

  it('can be changed by a support agent only if they wrote them, and the log keeps the old text', async () => {
    await upsertAdminInternalNote({ data: { ...target, content: 'By admin' } })
    const [{ id }] = await testDb.select().from(adminInternalNotes)
    const denied = 'You can only change your own notes'

    const agent = await createUser({ adminRole: 'support_agent' })
    const admin = requestHeaders.current
    try {
      await signInAs(agent.email)
      await expect(upsertAdminInternalNote({ data: { ...target, id, content: 'x' } })).rejects.toThrow(denied)
      await expect(deleteAdminInternalNote({ data: { id } })).rejects.toThrow(denied)
      await upsertAdminInternalNote({ data: { ...target, content: 'By agent' } })
      const [own] = await testDb.select().from(adminInternalNotes).where(eq(adminInternalNotes.adminId, agent.id))
      await upsertAdminInternalNote({ data: { ...target, id: own.id, content: 'Edited' } })
      requestHeaders.current = admin
      await deleteAdminInternalNote({ data: { id: own.id } })
    } finally {
      requestHeaders.current = admin
    }

    expect(await testDb.select().from(adminInternalNotes)).toMatchObject([{ id, content: 'By admin' }])
    const changes = (await testDb.select().from(adminActionLogs)).filter((l) => /^(update|delete)_/.test(l.action))
    expect(changes.map((l) => (l.details as { previousContent: string }).previousContent).sort()).toEqual([
      'By agent',
      'Edited',
    ])
  })

  it('explain a bad target id and a missing note', async () => {
    await expect(upsertAdminInternalNote({ data: { ...target, targetId: 'abc', content: 'x' } })).rejects.toThrow(
      'Target ID must be a UUID',
    )
    await expect(
      upsertAdminInternalNote({ data: { ...target, id: crypto.randomUUID(), content: 'x' } }),
    ).rejects.toThrow('Note not found')
  })
})
