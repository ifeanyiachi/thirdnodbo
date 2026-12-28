import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { aiAgentSettings, aiAgentUsage } from './db/schema'
import { requireAdmin } from './admin-session'
import { logAdminAction } from './admin-audit.functions'

function maskApiKey(key: string | null): string | null {
  if (!key) return null
  if (key.length <= 8) return '***'
  return key.slice(0, 6) + '...' + key.slice(-3)
}

export const getAdminAiSettings = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const [settings] = await db
      .select()
      .from(aiAgentSettings)
      .where(eq(aiAgentSettings.id, 'default'))
      .limit(1)

    if (!settings) return null

    return {
      ...settings,
      openrouterApiKey: maskApiKey(settings.openrouterApiKey),
      hasApiKey: !!settings.openrouterApiKey,
      createdAt: settings.createdAt?.toISOString() ?? null,
      updatedAt: settings.updatedAt?.toISOString() ?? null,
      userLimitExpiresAt: settings.userLimitExpiresAt?.toISOString() ?? null,
    }
  },
)

const upsertSchema = z.object({
  openrouterApiKey: z.string().optional(),
  modelSlotA: z.string().max(200).nullable().optional(),
  modelSlotB: z.string().max(200).nullable().optional(),
  activeModelSlot: z.enum(['a', 'b']).optional(),
  systemInstructions: z.string().nullable().optional(),
  greetingMessage: z.string().nullable().optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(64).max(16384).optional(),
  allowAddGiftsFromChat: z.boolean().optional(),
  visibility: z
    .record(
      z.string(),
      z.object({ enabled: z.boolean(), requireAuth: z.boolean() }),
    )
    .optional(),
  sessionMessageLimit: z.number().int().min(1).nullable().optional(),
  userMessageLimit: z.number().int().min(1).nullable().optional(),
  userLimitPeriod: z.enum(['daily', 'weekly', 'monthly']).nullable().optional(),
  userLimitExpiresAt: z.iso.datetime().nullable().optional(),
  guestMessageLimit: z.number().int().min(1).nullable().optional(),
  guestLimitPeriod: z.enum(['hourly', 'daily']).nullable().optional(),
})

export const saveAdminAiSettings = createServerFn({ method: 'POST' })
  .validator((data: unknown) => upsertSchema.parse(data))
  .handler(async ({ data }) => {
    // The key and models decide where users' messages go and what they cost.
    const changesConnection = [
      data.openrouterApiKey,
      data.modelSlotA,
      data.modelSlotB,
      data.activeModelSlot,
    ].some((value) => value !== undefined)
    const { userId } = changesConnection
      ? await requireAdmin('super_admin', { recentCode: true })
      : await requireAdmin('admin')

    const updateData: Record<string, unknown> = { updatedAt: new Date() }

    if (data.openrouterApiKey !== undefined) {
      updateData.openrouterApiKey = data.openrouterApiKey || null
    }
    if (data.modelSlotA !== undefined) updateData.modelSlotA = data.modelSlotA
    if (data.modelSlotB !== undefined) updateData.modelSlotB = data.modelSlotB
    if (data.activeModelSlot !== undefined) updateData.activeModelSlot = data.activeModelSlot
    if (data.systemInstructions !== undefined) updateData.systemInstructions = data.systemInstructions
    if (data.greetingMessage !== undefined) updateData.greetingMessage = data.greetingMessage
    if (data.temperature !== undefined) updateData.temperature = data.temperature
    if (data.maxTokens !== undefined) updateData.maxTokens = data.maxTokens
    if (data.allowAddGiftsFromChat !== undefined) updateData.allowAddGiftsFromChat = data.allowAddGiftsFromChat
    if (data.visibility !== undefined) updateData.visibility = data.visibility
    if (data.sessionMessageLimit !== undefined) updateData.sessionMessageLimit = data.sessionMessageLimit
    if (data.userMessageLimit !== undefined) updateData.userMessageLimit = data.userMessageLimit
    if (data.userLimitPeriod !== undefined) updateData.userLimitPeriod = data.userLimitPeriod
    if (data.userLimitExpiresAt !== undefined)
      updateData.userLimitExpiresAt = data.userLimitExpiresAt ? new Date(data.userLimitExpiresAt) : null
    if (data.guestMessageLimit !== undefined) updateData.guestMessageLimit = data.guestMessageLimit
    if (data.guestLimitPeriod !== undefined) updateData.guestLimitPeriod = data.guestLimitPeriod

    const [existing] = await db
      .select({ id: aiAgentSettings.id })
      .from(aiAgentSettings)
      .where(eq(aiAgentSettings.id, 'default'))
      .limit(1)

    if (existing) {
      await db
        .update(aiAgentSettings)
        .set(updateData)
        .where(eq(aiAgentSettings.id, 'default'))
    } else {
      await db.insert(aiAgentSettings).values({
        id: 'default',
        ...updateData,
      })
    }

    await logAdminAction(userId, 'ai_settings_update', 'ai_agent_settings', 'default')
    return { success: true }
  })

export const testAdminAiConnection = createServerFn({ method: 'POST' }).handler(
  async () => {
    await requireAdmin('super_admin')

    const [settings] = await db
      .select()
      .from(aiAgentSettings)
      .where(eq(aiAgentSettings.id, 'default'))
      .limit(1)

    if (!settings?.openrouterApiKey) {
      return { success: false, error: 'No API key configured', model: '' }
    }

    const activeModel =
      settings.activeModelSlot === 'b' ? settings.modelSlotB : settings.modelSlotA

    if (!activeModel) {
      return { success: false, error: 'No model configured for active slot', model: '' }
    }

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${settings.openrouterApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: activeModel,
          messages: [{ role: 'user', content: 'Say "ok" and nothing else.' }],
          max_tokens: 5,
        }),
      })

      if (!response.ok) {
        const body = await response.text()
        return { success: false, error: `HTTP ${response.status}: ${body.slice(0, 200)}`, model: activeModel }
      }

      return { success: true, model: activeModel }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error'
      return { success: false, error: message, model: activeModel }
    }
  },
)

export const getAiUsageStats = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin('support_agent')

    const usage = await db
      .select({
        messageCount: aiAgentUsage.messageCount,
        periodStart: aiAgentUsage.periodStart,
      })
      .from(aiAgentUsage)

    const totalMessages = usage.reduce((sum, u) => sum + u.messageCount, 0)
    const activeUsers = usage.filter((u) => u.messageCount > 0).length

    return { totalMessages, activeUsers, totalUsers: usage.length }
  },
)
