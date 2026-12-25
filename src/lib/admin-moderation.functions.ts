import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, count, sql } from 'drizzle-orm'
import { requireAdmin } from './auth.functions'
import { logAdminAction } from './admin-audit.functions'
import { db } from './db'
import { users, nods, nodRecipients, flagReports } from './db/schema'

export const getFlaggedNods = createServerFn({ method: 'GET' })
  .validator(
    (input: { status?: string; offset?: number }) => input,
  )
  .handler(async ({ data: filters }) => {
    await requireAdmin()

    const statusFilter = filters.status ?? 'pending'
    const conditions =
      statusFilter !== 'all'
        ? [eq(flagReports.status, statusFilter as 'pending' | 'dismissed' | 'action_taken')]
        : []

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow]] = await Promise.all([
      db
        .select({
          id: flagReports.id,
          nodId: flagReports.nodId,
          reason: flagReports.reason,
          description: flagReports.description,
          status: flagReports.status,
          actionTaken: flagReports.actionTaken,
          actionNote: flagReports.actionNote,
          createdAt: flagReports.createdAt,
          reviewedAt: flagReports.reviewedAt,
          reporterName: sql<string>`reporter.name`.as('reporter_name'),
          reviewerName: sql<string>`reviewer.name`.as('reviewer_name'),
          nodSummary: nods.summary,
          nodMessage: nods.messageBody,
          nodStatus: nods.status,
          senderName: sql<string>`coalesce(sender.name, ${nods.senderName})`.as('sender_name'),
          senderId: nods.senderId,
          recipientName: nodRecipients.recipientName,
        })
        .from(flagReports)
        .innerJoin(nods, eq(nods.id, flagReports.nodId))
        .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .leftJoin(
          sql`users as reporter`,
          sql`reporter.id = ${flagReports.reportedByUserId}`,
        )
        .leftJoin(
          sql`users as reviewer`,
          sql`reviewer.id = ${flagReports.reviewedByUserId}`,
        )
        .leftJoin(
          sql`users as sender`,
          sql`sender.id = ${nods.senderId}`,
        )
        .where(where)
        .orderBy(desc(flagReports.createdAt))
        .limit(20)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(flagReports).where(where),
    ])

    return { items: rows, total: totalRow?.value ?? 0 }
  })

export const reviewFlagReport = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      flagId: string
      action: 'dismiss' | 'hide' | 'delete' | 'warn_sender' | 'suspend_sender'
      actionNote?: string
    }) => input,
  )
  .handler(async ({ data }) => {
    const { userId: adminId } = await requireAdmin()

    const [flag] = await db
      .select({ id: flagReports.id, nodId: flagReports.nodId, status: flagReports.status })
      .from(flagReports)
      .where(eq(flagReports.id, data.flagId))
      .limit(1)

    if (!flag) throw new Error('Flag report not found')
    if (flag.status !== 'pending') throw new Error('Already reviewed')

    const newStatus =
      data.action === 'dismiss' ? 'dismissed' : 'action_taken'

    await db
      .update(flagReports)
      .set({
        status: newStatus as 'pending' | 'dismissed' | 'action_taken',
        actionTaken: data.action,
        actionNote: data.actionNote ?? null,
        reviewedByUserId: adminId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(flagReports.id, data.flagId))

    if (data.action === 'hide') {
      await db
        .update(nods)
        .set({ hiddenFromWall: true, updatedAt: new Date() })
        .where(eq(nods.id, flag.nodId))
    } else if (data.action === 'delete') {
      await db
        .update(nods)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(nods.id, flag.nodId))
    } else if (data.action === 'suspend_sender') {
      const [nod] = await db
        .select({ senderId: nods.senderId })
        .from(nods)
        .where(eq(nods.id, flag.nodId))
        .limit(1)
      if (nod?.senderId) {
        await db
          .update(users)
          .set({ status: 'suspended', updatedAt: new Date() })
          .where(eq(users.id, nod.senderId))
      }
      await db
        .update(nods)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(nods.id, flag.nodId))
    }

    await logAdminAction(adminId, 'review_flag_report', 'flag_report', data.flagId, { action: data.action })

    return { ok: true }
  })
