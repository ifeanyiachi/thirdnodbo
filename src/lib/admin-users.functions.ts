import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, ilike, or, count, sql, isNull, isNotNull, type SQL } from 'drizzle-orm'
import { requireAdmin, hasRoleAtLeast } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
import { db } from './db'
import { users, sessions, nods, nodRecipients, flagReports } from './db/schema'
import { escapeLike } from './utils'

const PAGE_SIZE = 30

export const getAdminUsers = createServerFn({ method: 'GET' })
  .validator(
    (input: {
      search?: string
      status?: string
      role?: string
      offset?: number
    }) => input,
  )
  .handler(async ({ data: filters }) => {
    await requireAdmin()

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

    return {
      items,
      total: totalRow?.value ?? 0,
      hasMore,
      nextOffset: hasMore ? (filters.offset ?? 0) + PAGE_SIZE : null,
    }
  })

export const getAdminUser = createServerFn({ method: 'GET' })
  .validator((input: string) => input)
  .handler(async ({ data: userId }) => {
    await requireAdmin()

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

    const [recentNods, flagCount] = await Promise.all([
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
    ])

    return { user, recentNods, flagCount }
  })

export const updateUserStatus = createServerFn({ method: 'POST' })
  .validator(
    (input: { userId: string; status: 'active' | 'suspended' | 'banned' }) => input,
  )
  .handler(async ({ data }) => {
    const caller = await requireAdmin()

    const [target] = await db
      .select({ adminRole: users.adminRole })
      .from(users)
      .where(eq(users.id, data.userId))
      .limit(1)

    if (
      target?.adminRole &&
      !hasRoleAtLeast(
        caller.role as 'super_admin' | 'admin' | 'support_agent',
        target.adminRole as 'super_admin' | 'admin' | 'support_agent',
      )
    ) {
      throw new Error('Cannot modify a user with equal or higher admin role')
    }

    await db
      .update(users)
      .set({ status: data.status, updatedAt: new Date() })
      .where(eq(users.id, data.userId))

    if (data.status === 'banned' || data.status === 'suspended') {
      await db.delete(sessions).where(eq(sessions.userId, data.userId))
    }

    await logAdminAction(caller.userId, 'update_user_status', 'user', data.userId, { status: data.status })

    return { ok: true }
  })

export const updateUserAdminRole = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      userId: string
      adminRole: 'super_admin' | 'admin' | 'support_agent' | null
    }) => input,
  )
  .handler(async ({ data }) => {
    const caller = await requireAdmin('super_admin')

    if (caller.userId === data.userId) {
      throw new Error('Cannot modify your own admin role')
    }

    await db
      .update(users)
      .set({ adminRole: data.adminRole, updatedAt: new Date() })
      .where(eq(users.id, data.userId))

    await logAdminAction(caller.userId, 'update_admin_role', 'user', data.userId, { adminRole: data.adminRole })

    return { ok: true }
  })
