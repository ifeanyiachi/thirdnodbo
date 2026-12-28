import { beforeAll, describe, expect, it } from 'vitest'
import { createUser, signInAs } from '@/test/auth'
import { createTables, testDb } from '@/test/db'
import { saveAdminAiSettings } from './admin-ai-agent.functions'
import { aiAgentSettings } from './db/schema'

beforeAll(createTables)

const connectionChanges = [
  { openrouterApiKey: 'sk-new' },
  { openrouterApiKey: '' },
  { modelSlotA: 'some/model' },
  { modelSlotB: null },
  { activeModelSlot: 'b' as const },
]

describe('AI settings', () => {
  it('let an admin change behaviour but not the key or models', async () => {
    await signInAs((await createUser({ adminRole: 'admin' })).email)
    await saveAdminAiSettings({ data: { greetingMessage: 'Hello', userMessageLimit: 20 } })
    for (const change of connectionChanges) {
      await expect(saveAdminAiSettings({ data: { greetingMessage: 'Changed', ...change } })).rejects.toThrow(
        'Insufficient permissions',
      )
    }
    const [settings] = await testDb.select().from(aiAgentSettings)
    expect(settings).toMatchObject({ greetingMessage: 'Hello', userMessageLimit: 20 })
  })

  it('let a super admin change the key and models', async () => {
    await signInAs((await createUser({ adminRole: 'super_admin' })).email)
    for (const change of connectionChanges) await saveAdminAiSettings({ data: change })
    expect((await testDb.select().from(aiAgentSettings))[0]).toMatchObject({ modelSlotA: 'some/model', activeModelSlot: 'b' })
  })
})
