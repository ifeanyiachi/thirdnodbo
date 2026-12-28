import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, desc, count, and, isNull, ilike, or, sql } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { forRole } from './personal-data'
import { checked, filter, page, search, text } from './input'
import { changes, logAdminAction } from './admin-log'
import { db } from './db'
import { nods, users } from './db/schema'
import { escapeLike, isEnumValue } from './utils'

export const getAdminNods = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ page, status: filter, search })))
  .handler(async ({ data }) => {
    const { role } = await requireAdmin('support_agent')

    const page = data.page ?? 1
    const limit = 25
    const offset = (page - 1) * limit

    const conditions = [isNull(nods.deletedAt)]

    if (data.status && isEnumValue(nods.status.enumValues, data.status)) {
      conditions.push(eq(nods.status, data.status))
    }

    if (data.search) {
      const pattern = `%${escapeLike(data.search)}%`
      conditions.push(
        or(ilike(nods.summary, pattern), ilike(nods.messageBody, pattern))!,
      )
    }

    const where = and(...conditions)

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: nods.id,
          summary: nods.summary,
          status: nods.status,
          senderName: sql<string | null>`coalesce(${users.name}, ${nods.senderName})`,
          senderEmail: users.email,
          hiddenFromWall: nods.hiddenFromWall,
          createdAt: nods.createdAt,
          publishedAt: nods.publishedAt,
        })
        .from(nods)
        .leftJoin(users, eq(nods.senderId, users.id))
        .where(where)
        .orderBy(desc(nods.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ value: count() }).from(nods).where(where),
    ])

    return forRole(role, {
      nods: rows,
      total: totalRow?.value ?? 0,
      page,
      totalPages: Math.ceil((totalRow?.value ?? 0) / limit),
    })
  })

export const updateNodStatus = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ nodId: z.uuid(), status: text(50) })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    if (!isEnumValue(nods.status.enumValues, data.status)) {
      throw new Error(`Invalid nod status: ${data.status}`)
    }

    const [before] = await db.select({ status: nods.status }).from(nods).where(eq(nods.id, data.nodId)).limit(1)
    await db
      .update(nods)
      .set({ status: data.status, updatedAt: new Date() })
      .where(eq(nods.id, data.nodId))

    await logAdminAction(userId, 'update_nod_status', 'nod', data.nodId, changes(before, { status: data.status }))

    return { success: true }
  })
