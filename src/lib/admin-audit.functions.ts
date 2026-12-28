import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import {
  eq,
  and,
  desc,
  ilike,
  or,
  count,
  gte,
  lte,
  type SQL,
} from 'drizzle-orm'
import { requireAdmin } from './auth.functions'
import { db } from './db'
import { adminActionLogs, adminInternalNotes, users } from './db/schema'
import { hasRoleAtLeast, type AdminRole } from './roles'
import { escapeLike } from './utils'

const PAGE_SIZE = 50

export async function logAdminAction(
  adminId: string,
  action: string,
  targetType: string,
  targetId?: string | null,
  details?: Record<string, unknown>,
) {
  try {
    await db.insert(adminActionLogs).values({
      adminId,
      action,
      targetType,
      targetId: targetId ?? undefined,
      details: details ?? {},
    })
  } catch (error) {
    // Logging must not break the main operation, but a lost entry must be visible.
    // Report the cause: the query error itself repeats the entry's details.
    console.error(`Audit log entry lost: ${action}`, error instanceof Error ? (error.cause ?? error) : error)
  }
}

export const getAdminAuditLogs = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      search?: string
      action?: string
      targetType?: string
      adminId?: string
      dateFrom?: string
      dateTo?: string
      offset?: number
    }) => input,
  )
  .handler(async ({ data: filters }) => {
    await requireAdmin('support_agent')

    const conditions: SQL[] = []

    if (filters.action && filters.action !== 'all') {
      conditions.push(eq(adminActionLogs.action, filters.action))
    }

    if (filters.targetType && filters.targetType !== 'all') {
      conditions.push(eq(adminActionLogs.targetType, filters.targetType))
    }

    if (filters.adminId && filters.adminId !== 'all') {
      conditions.push(eq(adminActionLogs.adminId, filters.adminId))
    }

    if (filters.dateFrom) {
      conditions.push(gte(adminActionLogs.createdAt, new Date(filters.dateFrom)))
    }

    if (filters.dateTo) {
      const to = new Date(filters.dateTo)
      to.setHours(23, 59, 59, 999)
      conditions.push(lte(adminActionLogs.createdAt, to))
    }

    if (filters.search?.trim()) {
      const term = `%${escapeLike(filters.search.trim())}%`
      conditions.push(
        or(
          ilike(adminActionLogs.action, term),
          ilike(adminActionLogs.targetType, term),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: adminActionLogs.id,
          adminId: adminActionLogs.adminId,
          adminName: users.name,
          adminEmail: users.email,
          action: adminActionLogs.action,
          targetType: adminActionLogs.targetType,
          targetId: adminActionLogs.targetId,
          details: adminActionLogs.details,
          ipAddress: adminActionLogs.ipAddress,
          createdAt: adminActionLogs.createdAt,
        })
        .from(adminActionLogs)
        .leftJoin(users, eq(adminActionLogs.adminId, users.id))
        .where(where)
        .orderBy(desc(adminActionLogs.createdAt))
        .limit(PAGE_SIZE + 1)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(adminActionLogs).where(where),
    ])

    const hasMore = rows.length > PAGE_SIZE
    const items = rows.slice(0, PAGE_SIZE).map((r) => ({
      ...r,
      details: (r.details ?? {}) as Record<string, string | number | boolean | null>,
    }))

    return {
      items,
      total: totalRow?.value ?? 0,
      hasMore,
      nextOffset: hasMore ? (filters.offset ?? 0) + PAGE_SIZE : null,
    }
  })

export const getAuditFilterOptions = createServerFn({ method: 'GET' })
  .handler(async () => {
    await requireAdmin('support_agent')

    const [actions, targetTypes, admins] = await Promise.all([
      db
        .selectDistinct({ value: adminActionLogs.action })
        .from(adminActionLogs)
        .orderBy(adminActionLogs.action),
      db
        .selectDistinct({ value: adminActionLogs.targetType })
        .from(adminActionLogs)
        .orderBy(adminActionLogs.targetType),
      db
        .selectDistinct({
          id: users.id,
          name: users.name,
          email: users.email,
        })
        .from(adminActionLogs)
        .innerJoin(users, eq(adminActionLogs.adminId, users.id))
        .orderBy(users.name),
    ])

    return {
      actions: actions.map((a) => a.value),
      targetTypes: targetTypes.map((t) => t.value),
      admins: admins.map((a) => ({ id: a.id, name: a.name, email: a.email })),
    }
  })

export const getAdminInternalNotes = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      search?: string
      targetType?: string
      offset?: number
    }) => input,
  )
  .handler(async ({ data: filters }) => {
    await requireAdmin('support_agent')

    const conditions: SQL[] = []

    if (filters.targetType && filters.targetType !== 'all') {
      conditions.push(eq(adminInternalNotes.targetType, filters.targetType))
    }

    if (filters.search?.trim()) {
      const term = `%${escapeLike(filters.search.trim())}%`
      conditions.push(ilike(adminInternalNotes.content, term))
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: adminInternalNotes.id,
          adminId: adminInternalNotes.adminId,
          adminName: users.name,
          adminEmail: users.email,
          targetType: adminInternalNotes.targetType,
          targetId: adminInternalNotes.targetId,
          content: adminInternalNotes.content,
          createdAt: adminInternalNotes.createdAt,
          updatedAt: adminInternalNotes.updatedAt,
        })
        .from(adminInternalNotes)
        .leftJoin(users, eq(adminInternalNotes.adminId, users.id))
        .where(where)
        .orderBy(desc(adminInternalNotes.createdAt))
        .limit(PAGE_SIZE + 1)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(adminInternalNotes).where(where),
    ])

    const hasMore = rows.length > PAGE_SIZE
    const items = rows.slice(0, PAGE_SIZE)

    return {
      items,
      total: totalRow?.value ?? 0,
      hasMore,
      nextOffset: hasMore ? (filters.offset ?? 0) + PAGE_SIZE : null,
    }
  })

/** Support agents may change only their own notes. The log keeps the old text of any change. */
async function getNoteToChange(caller: { userId: string; role: AdminRole }, noteId: string) {
  const [note] = await db
    .select({
      adminId: adminInternalNotes.adminId,
      targetType: adminInternalNotes.targetType,
      targetId: adminInternalNotes.targetId,
      content: adminInternalNotes.content,
    })
    .from(adminInternalNotes)
    .where(eq(adminInternalNotes.id, noteId))
    .limit(1)
  if (!note) throw new Error('Note not found')
  if (note.adminId !== caller.userId && !hasRoleAtLeast(caller.role, 'admin')) {
    throw new Error('You can only change your own notes')
  }
  return note
}

const internalNoteSchema = z.object({
  id: z.uuid().optional(),
  targetType: z.string().trim().min(1).max(50),
  targetId: z.string().trim(),
  content: z.string().trim().min(1).max(5000),
})

export const upsertAdminInternalNote = createServerFn({ method: 'POST' })
  .validator((input: z.input<typeof internalNoteSchema>) => internalNoteSchema.parse(input))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')

    // An edit keeps the note's own target, so the log cannot name a different record.
    let target: { targetType: string; targetId: string }
    let previousContent: string | undefined
    if (data.id) {
      const note = await getNoteToChange(caller, data.id)
      target = note
      previousContent = note.content
      await db
        .update(adminInternalNotes)
        .set({ content: data.content, updatedAt: new Date() })
        .where(eq(adminInternalNotes.id, data.id))
    } else {
      if (!z.uuid().safeParse(data.targetId).success) throw new Error('Target ID must be a UUID')
      target = { targetType: data.targetType, targetId: data.targetId }
      await db.insert(adminInternalNotes).values({ adminId: caller.userId, ...target, content: data.content })
    }

    await logAdminAction(
      caller.userId,
      data.id ? 'update_internal_note' : 'create_internal_note',
      target.targetType,
      target.targetId,
      { noteContent: data.content, ...(previousContent !== undefined ? { previousContent } : {}) },
    )

    return { ok: true }
  })

export const deleteAdminInternalNote = createServerFn({ method: 'POST' })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')
    const note = await getNoteToChange(caller, data.id)

    await db.delete(adminInternalNotes).where(eq(adminInternalNotes.id, data.id))
    await logAdminAction(caller.userId, 'delete_internal_note', note.targetType, note.targetId, {
      previousContent: note.content,
    })

    return { ok: true }
  })
