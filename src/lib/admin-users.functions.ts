import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, ilike, or, count, sql, isNull, isNotNull, type SQL } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { forRole, logView } from './personal-data'
import { checked, filter, offset, search } from './input'
import { changes, insertAdminLog } from './admin-log'
import { withTransaction } from './db/transaction'
import { db } from './db'
import { users, nods, nodRecipients, flagReports } from './db/schema'
import { getTwoFactorStatus } from './services/admin-two-factor'
import { setUserStatus } from './services/user-status'
import { escapeLike } from './utils'

const PAGE_SIZE = 30

export const getAdminUsers = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ search, status: filter, role: filter, offset })))
  .handler(async ({ data: filters }) => {
    const { role } = await requireAdmin('support_agent')

    const conditions: SQL[] = []

    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'deleted') {
        conditions.push(isNotNull(users.deletedAt))
      } else {
        conditions.push(eq(users.status, filters.status as 'active' | 'suspended' | 'banned'))
        conditions.push(isNull(users.deletedAt))
      }
    }

    if (filters.role === 'admin') {
      conditions.push(isNotNull(users.adminRole))
    } else if (filters.role === 'user') {
      conditions.push(isNull(users.adminRole))
    }

    if (filters.search?.trim()) {
      const term = `%${escapeLike(filters.search.trim())}%`
      conditions.push(
        or(
          ilike(users.name, term),
          ilike(users.email, term),
          ilike(users.username, term),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          username: users.username,
          displayName: users.displayName,
          image: users.image,
          status: users.status,
          adminRole: users.adminRole,
          emailVerified: users.emailVerified,
          createdAt: users.createdAt,
          deletedAt: users.deletedAt,
          nodsSent: sql<number>`coalesce(sent_agg.cnt, 0)`.mapWith(Number),
          nodsReceived: sql<number>`coalesce(recv_agg.cnt, 0)`.mapWith(Number),
        })
        .from(users)
        .leftJoin(
          sql`(SELECT sender_id, count(*) AS cnt FROM nods WHERE status = 'published' AND deleted_at IS NULL GROUP BY sender_id) AS sent_agg`,
          sql`sent_agg.sender_id = ${users.id}`,
        )
        .leftJoin(
          sql`(SELECT nr.email, count(*) AS cnt FROM nod_recipients nr INNER JOIN nods n ON n.id = nr.nod_id WHERE n.status = 'published' AND n.deleted_at IS NULL GROUP BY nr.email) AS recv_agg`,
          sql`recv_agg.email = ${users.email}`,
        )
        .where(where)
        .orderBy(desc(users.createdAt))
        .limit(PAGE_SIZE + 1)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(users).where(where),
    ])

    const hasMore = rows.length > PAGE_SIZE
    const items = rows.slice(0, PAGE_SIZE)

    return forRole(role, {
      items,
      total: totalRow?.value ?? 0,
      hasMore,
      nextOffset: hasMore ? (filters.offset ?? 0) + PAGE_SIZE : null,
    })
  })

export const getAdminUser = createServerFn({ method: 'GET' })
  .validator(checked(z.uuid()))
  .handler(async ({ data: userId }) => {
    const caller = await requireAdmin('support_agent')

    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        username: users.username,
        displayName: users.displayName,
        bio: users.bio,
        image: users.image,
        status: users.status,
        adminRole: users.adminRole,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!user) return null
    await logView(caller, 'user', userId)

    const [recentNods, flagCount, authenticatorOn] = await Promise.all([
      db
        .select({
          id: nods.id,
          summary: nods.summary,
          messageBody: nods.messageBody,
          status: nods.status,
          publishedAt: nods.publishedAt,
          recipientName: nodRecipients.recipientName,
        })
        .from(nods)
        .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .where(and(eq(nods.senderId, userId), isNull(nods.deletedAt)))
        .orderBy(desc(nods.createdAt))
        .limit(10),
      db
        .select({ value: count() })
        .from(flagReports)
        .innerJoin(nods, eq(nods.id, flagReports.nodId))
        .where(eq(nods.senderId, userId))
        .then((r) => r[0]?.value ?? 0),
      getTwoFactorStatus(userId).then((status) => status.on),
    ])

    return { user, recentNods, flagCount, authenticatorOn }
  })

export const updateUserStatus = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ userId: z.uuid(), status: z.enum(['active', 'suspended', 'banned']) })))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')

    await setUserStatus(caller, data.userId, data.status)

    return { ok: true }
  })

export const updateUserAdminRole = createServerFn({ method: 'POST' })
  .validator(checked(z.object({ userId: z.uuid(), adminRole: z.enum(['super_admin', 'admin', 'support_agent']).nullable() })))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('super_admin', { recentCode: true })

    if (caller.userId === data.userId) {
      throw new Error('Cannot modify your own admin role')
    }

    await withTransaction(async (tx) => {
      const [before] = await tx.select({ adminRole: users.adminRole }).from(users).where(eq(users.id, data.userId)).limit(1)
      if (!before) throw new Error('User not found')
      await tx.update(users).set({ adminRole: data.adminRole, updatedAt: new Date() }).where(eq(users.id, data.userId))
      await insertAdminLog(tx, caller.userId, 'update_admin_role', 'user', data.userId, changes(before, { adminRole: data.adminRole }))
    })

    return { ok: true }
  })
