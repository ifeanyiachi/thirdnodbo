import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, count, sql } from 'drizzle-orm'
import { requireAdmin } from './admin-session'
import { checked, filter, offset, optionalText } from './input'
import { logAdminAction } from './admin-log'
import { db } from './db'
import { setUserStatus } from './services/user-status'
import { nods, nodRecipients, flagReports } from './db/schema'

export const getFlaggedNods = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ status: filter, offset })))
  .handler(async ({ data: filters }) => {
    await requireAdmin('support_agent')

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
  .validator(checked(z.object({
      flagId: z.uuid(),
      action: z.enum(['dismiss', 'hide', 'delete', 'warn_sender', 'suspend_sender']),
      actionNote: optionalText(1000),
    })))
  .handler(async ({ data }) => {
    const caller = await requireAdmin('support_agent')

    const [flag] = await db
      .select({ id: flagReports.id, nodId: flagReports.nodId, status: flagReports.status })
      .from(flagReports)
      .where(eq(flagReports.id, data.flagId))
      .limit(1)

    if (!flag) throw new Error('Flag report not found')
    if (flag.status !== 'pending') throw new Error('Already reviewed')

    // Before anything is saved, so a refused suspension leaves the report open.
    if (data.action === 'suspend_sender') {
      const [nod] = await db
        .select({ senderId: nods.senderId })
        .from(nods)
        .where(eq(nods.id, flag.nodId))
        .limit(1)
      if (nod?.senderId) await setUserStatus(caller, nod.senderId, 'suspended')
    }

    const newStatus =
      data.action === 'dismiss' ? 'dismissed' : 'action_taken'

    await db
      .update(flagReports)
      .set({
        status: newStatus as 'pending' | 'dismissed' | 'action_taken',
        actionTaken: data.action,
        actionNote: data.actionNote ?? null,
        reviewedByUserId: caller.userId,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(flagReports.id, data.flagId))

    if (data.action === 'hide') {
      await db
        .update(nods)
        .set({ hiddenFromWall: true, updatedAt: new Date() })
        .where(eq(nods.id, flag.nodId))
    } else if (data.action === 'delete' || data.action === 'suspend_sender') {
      await db
        .update(nods)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(nods.id, flag.nodId))
    }

    await logAdminAction(caller.userId, 'review_flag_report', 'flag_report', data.flagId, { action: data.action })

    return { ok: true }
  })
