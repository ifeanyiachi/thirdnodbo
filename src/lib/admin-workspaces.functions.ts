import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, ilike, or, count, sql, type SQL } from 'drizzle-orm'
import { changes, logAdminAction } from './admin-log'
import { requireAdmin } from './admin-session'
import { forRole } from './personal-data'
import { checked, filter, offset, search } from './input'
import { db } from './db'
import {
  workspaces,
  workspaceMembers,
  workspaceInvitations,
  workspaceBudgetUsage,
  workspaceValues,
  workspaceIntegrations,
  workspaceStoreProducts,
  workspaceStoreRedemptions,
  milestoneEvents,
  charities,
  donations,
  pointsTransactions,
  users,
} from './db/schema'
import { escapeLike, isEnumValue } from './utils'

const PAGE_SIZE = 25

export const getAdminWorkspaces = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ search, plan: filter, status: filter, offset })))
  .handler(async ({ data: filters }) => {
    const { role } = await requireAdmin('support_agent')

    const conditions: SQL[] = []

    if (filters.plan && isEnumValue(workspaces.subscriptionPlan.enumValues, filters.plan)) {
      conditions.push(eq(workspaces.subscriptionPlan, filters.plan))
    }

    if (filters.status && isEnumValue(workspaces.subscriptionStatus.enumValues, filters.status)) {
      conditions.push(eq(workspaces.subscriptionStatus, filters.status))
    }

    if (filters.search?.trim()) {
      const term = `%${escapeLike(filters.search.trim())}%`
      conditions.push(
        or(
          ilike(workspaces.name, term),
          ilike(workspaces.slug, term),
        )!,
      )
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [totalRow], [statsRow]] = await Promise.all([
      db
        .select({
          id: workspaces.id,
          name: workspaces.name,
          slug: workspaces.slug,
          logoUrl: workspaces.logoUrl,
          brandColor: workspaces.brandColor,
          subscriptionPlan: workspaces.subscriptionPlan,
          subscriptionStatus: workspaces.subscriptionStatus,
          maxSeats: workspaces.maxSeats,
          currencyCode: workspaces.currencyCode,
          giftBudgetTotal: workspaces.giftBudgetTotal,
          giftBudgetRemaining: workspaces.giftBudgetRemaining,
          recognitionMode: workspaces.recognitionMode,
          createdAt: workspaces.createdAt,
          ownerName: users.name,
          ownerEmail: users.email,
          memberCount: sql<number>`coalesce(member_agg.cnt, 0)`.mapWith(Number),
        })
        .from(workspaces)
        .leftJoin(users, eq(workspaces.ownerId, users.id))
        .leftJoin(
          sql`(SELECT workspace_id, count(*) AS cnt FROM workspace_members WHERE status = 'active' GROUP BY workspace_id) AS member_agg`,
          sql`member_agg.workspace_id = ${workspaces.id}`,
        )
        .where(where)
        .orderBy(desc(workspaces.createdAt))
        .limit(PAGE_SIZE + 1)
        .offset(filters.offset ?? 0),
      db.select({ value: count() }).from(workspaces).where(where),
      db
        .select({
          total: count(),
          active: sql<number>`count(*) filter (where ${workspaces.subscriptionStatus} = 'active')`.mapWith(Number),
          totalMembers: sql<number>`coalesce((select count(*) from workspace_members where status = 'active'), 0)`.mapWith(Number),
        })
        .from(workspaces),
    ])

    const hasMore = rows.length > PAGE_SIZE
    const items = rows.slice(0, PAGE_SIZE)

    return forRole(role, {
      items,
      total: totalRow?.value ?? 0,
      hasMore,
      nextOffset: hasMore ? (filters.offset ?? 0) + PAGE_SIZE : null,
      stats: {
        totalWorkspaces: statsRow?.total ?? 0,
        activeSubscriptions: statsRow?.active ?? 0,
        totalMembers: statsRow?.totalMembers ?? 0,
      },
    })
  })

export const getAdminWorkspaceDetail = createServerFn({ method: 'GET' })
  .validator(checked(z.object({ workspaceId: z.uuid() })))
  .handler(async ({ data }) => {
    const { role } = await requireAdmin('support_agent')

    const [workspace] = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        logoUrl: workspaces.logoUrl,
        description: workspaces.description,
        brandColor: workspaces.brandColor,
        subscriptionPlan: workspaces.subscriptionPlan,
        subscriptionStatus: workspaces.subscriptionStatus,
        maxSeats: workspaces.maxSeats,
        currencyCode: workspaces.currencyCode,
        giftBudgetTotal: workspaces.giftBudgetTotal,
        giftBudgetRemaining: workspaces.giftBudgetRemaining,
        giftBudgetPerEmployee: workspaces.giftBudgetPerEmployee,
        giftBudgetPeriod: workspaces.giftBudgetPeriod,
        allowPublicWall: workspaces.allowPublicWall,
        showLeaderboard: workspaces.showLeaderboard,
        joinLinkEnabled: workspaces.joinLinkEnabled,
        defaultJoinRole: workspaces.defaultJoinRole,
        allowedEmailDomains: workspaces.allowedEmailDomains,
        autoCelebrateBirthdays: workspaces.autoCelebrateBirthdays,
        autoCelebrateAnniversaries: workspaces.autoCelebrateAnniversaries,
        celebrationMode: workspaces.celebrationMode,
        allowDonationRewards: workspaces.allowDonationRewards,
        recognitionMode: workspaces.recognitionMode,
        pointValue: workspaces.pointValue,
        monthlyPointsAllowance: workspaces.monthlyPointsAllowance,
        voteCostMode: workspaces.voteCostMode,
        maxVotesPerRecognition: workspaces.maxVotesPerRecognition,
        pointsExpireMonths: workspaces.pointsExpireMonths,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
        ownerName: users.name,
        ownerEmail: users.email,
        ownerId: workspaces.ownerId,
      })
      .from(workspaces)
      .leftJoin(users, eq(workspaces.ownerId, users.id))
      .where(eq(workspaces.id, data.workspaceId))
      .limit(1)

    if (!workspace) throw new Error('Workspace not found')

    const [
      members,
      invitations,
      budgetUsage,
      values,
      integrations,
      storeProducts,
      redemptions,
      milestones,
      charitiesList,
      donationsList,
      recentPointsTx,
    ] = await Promise.all([
      db
        .select({
          id: workspaceMembers.id,
          userId: workspaceMembers.userId,
          role: workspaceMembers.role,
          jobTitle: workspaceMembers.jobTitle,
          department: workspaceMembers.department,
          status: workspaceMembers.status,
          giftBudgetUsed: workspaceMembers.giftBudgetUsed,
          pointsAllowanceRemaining: workspaceMembers.pointsAllowanceRemaining,
          pointsRedeemableBalance: workspaceMembers.pointsRedeemableBalance,
          pointsEarnedLifetime: workspaceMembers.pointsEarnedLifetime,
          joinedAt: workspaceMembers.joinedAt,
          userName: users.name,
          userEmail: users.email,
          userImage: users.image,
        })
        .from(workspaceMembers)
        .leftJoin(users, eq(workspaceMembers.userId, users.id))
        .where(eq(workspaceMembers.workspaceId, data.workspaceId))
        .orderBy(desc(workspaceMembers.joinedAt)),

      db
        .select({
          id: workspaceInvitations.id,
          email: workspaceInvitations.email,
          role: workspaceInvitations.role,
          status: workspaceInvitations.status,
          expiresAt: workspaceInvitations.expiresAt,
          createdAt: workspaceInvitations.createdAt,
          invitedByName: users.name,
        })
        .from(workspaceInvitations)
        .leftJoin(users, eq(workspaceInvitations.invitedByUserId, users.id))
        .where(eq(workspaceInvitations.workspaceId, data.workspaceId))
        .orderBy(desc(workspaceInvitations.createdAt)),

      db
        .select({
          id: workspaceBudgetUsage.id,
          userId: workspaceBudgetUsage.userId,
          month: workspaceBudgetUsage.month,
          year: workspaceBudgetUsage.year,
          amountUsed: workspaceBudgetUsage.amountUsed,
          userName: users.name,
        })
        .from(workspaceBudgetUsage)
        .leftJoin(users, eq(workspaceBudgetUsage.userId, users.id))
        .where(eq(workspaceBudgetUsage.workspaceId, data.workspaceId))
        .orderBy(desc(workspaceBudgetUsage.year), desc(workspaceBudgetUsage.month))
        .limit(50),

      db
        .select({
          id: workspaceValues.id,
          name: workspaceValues.name,
          description: workspaceValues.description,
          emoji: workspaceValues.emoji,
          color: workspaceValues.color,
          displayOrder: workspaceValues.displayOrder,
          isActive: workspaceValues.isActive,
        })
        .from(workspaceValues)
        .where(eq(workspaceValues.workspaceId, data.workspaceId))
        .orderBy(workspaceValues.displayOrder),

      db
        .select({
          id: workspaceIntegrations.id,
          type: workspaceIntegrations.type,
          isActive: workspaceIntegrations.isActive,
          externalTeamId: workspaceIntegrations.externalTeamId,
          createdAt: workspaceIntegrations.createdAt,
          connectedByName: users.name,
        })
        .from(workspaceIntegrations)
        .leftJoin(users, eq(workspaceIntegrations.connectedByUserId, users.id))
        .where(eq(workspaceIntegrations.workspaceId, data.workspaceId)),

      db
        .select({
          id: workspaceStoreProducts.id,
          name: workspaceStoreProducts.name,
          description: workspaceStoreProducts.description,
          imageUrl: workspaceStoreProducts.imageUrl,
          category: workspaceStoreProducts.category,
          pointsPrice: workspaceStoreProducts.pointsPrice,
          stockQuantity: workspaceStoreProducts.stockQuantity,
          fulfillmentMode: workspaceStoreProducts.fulfillmentMode,
          isActive: workspaceStoreProducts.isActive,
          displayOrder: workspaceStoreProducts.displayOrder,
          deletedAt: workspaceStoreProducts.deletedAt,
          createdAt: workspaceStoreProducts.createdAt,
        })
        .from(workspaceStoreProducts)
        .where(eq(workspaceStoreProducts.workspaceId, data.workspaceId))
        .orderBy(workspaceStoreProducts.displayOrder),

      db
        .select({
          id: workspaceStoreRedemptions.id,
          memberId: workspaceStoreRedemptions.memberId,
          storeProductId: workspaceStoreRedemptions.storeProductId,
          pointsSpent: workspaceStoreRedemptions.pointsSpent,
          status: workspaceStoreRedemptions.status,
          fulfillmentNote: workspaceStoreRedemptions.fulfillmentNote,
          createdAt: workspaceStoreRedemptions.createdAt,
          fulfilledAt: workspaceStoreRedemptions.fulfilledAt,
          memberName: users.name,
        })
        .from(workspaceStoreRedemptions)
        .leftJoin(workspaceMembers, eq(workspaceStoreRedemptions.memberId, workspaceMembers.id))
        .leftJoin(users, eq(workspaceMembers.userId, users.id))
        .where(eq(workspaceStoreRedemptions.workspaceId, data.workspaceId))
        .orderBy(desc(workspaceStoreRedemptions.createdAt))
        .limit(50),

      db
        .select({
          id: milestoneEvents.id,
          memberId: milestoneEvents.memberId,
          type: milestoneEvents.type,
          eventDate: milestoneEvents.eventDate,
          yearsOfService: milestoneEvents.yearsOfService,
          status: milestoneEvents.status,
          createdAt: milestoneEvents.createdAt,
          memberName: users.name,
        })
        .from(milestoneEvents)
        .leftJoin(workspaceMembers, eq(milestoneEvents.memberId, workspaceMembers.id))
        .leftJoin(users, eq(workspaceMembers.userId, users.id))
        .where(eq(milestoneEvents.workspaceId, data.workspaceId))
        .orderBy(desc(milestoneEvents.eventDate))
        .limit(50),

      db
        .select({
          id: charities.id,
          workspaceId: charities.workspaceId,
          name: charities.name,
          description: charities.description,
          logoUrl: charities.logoUrl,
          countryCode: charities.countryCode,
          isActive: charities.isActive,
          createdAt: charities.createdAt,
        })
        .from(charities)
        .where(eq(charities.workspaceId, data.workspaceId)),

      db
        .select({
          id: donations.id,
          charityId: donations.charityId,
          amount: donations.amount,
          currencyCode: donations.currencyCode,
          status: donations.status,
          createdAt: donations.createdAt,
          donorName: users.name,
        })
        .from(donations)
        .leftJoin(workspaceMembers, eq(donations.donorMemberId, workspaceMembers.id))
        .leftJoin(users, eq(workspaceMembers.userId, users.id))
        .where(eq(donations.workspaceId, data.workspaceId))
        .orderBy(desc(donations.createdAt))
        .limit(50),

      db
        .select({
          id: pointsTransactions.id,
          memberId: pointsTransactions.memberId,
          balanceType: pointsTransactions.balanceType,
          type: pointsTransactions.type,
          points: pointsTransactions.points,
          createdAt: pointsTransactions.createdAt,
          memberName: users.name,
        })
        .from(pointsTransactions)
        .leftJoin(workspaceMembers, eq(pointsTransactions.memberId, workspaceMembers.id))
        .leftJoin(users, eq(workspaceMembers.userId, users.id))
        .where(eq(pointsTransactions.workspaceId, data.workspaceId))
        .orderBy(desc(pointsTransactions.createdAt))
        .limit(50),
    ])

    return forRole(role, {
      workspace,
      members,
      invitations,
      budgetUsage,
      values,
      integrations,
      storeProducts,
      redemptions,
      milestones,
      charities: charitiesList,
      donations: donationsList,
      recentPointsTx,
    })
  })

export const updateWorkspaceSubscription = createServerFn({ method: 'POST' })
  .validator(checked(z.object({
      workspaceId: z.uuid(),
      subscriptionPlan: z.enum(['free', 'basic', 'premium']).optional(),
      subscriptionStatus: z.enum(['active', 'inactive', 'past_due', 'cancelled']).optional(),
      maxSeats: z.number().int().min(0).max(1_000_000).nullish(),
    })))
  .handler(async ({ data }) => {
    const { userId } = await requireAdmin('admin')

    const updates: Record<string, unknown> = { updatedAt: new Date() }

    if (data.subscriptionPlan !== undefined) {
      updates.subscriptionPlan = data.subscriptionPlan
    }
    if (data.subscriptionStatus !== undefined) {
      updates.subscriptionStatus = data.subscriptionStatus
    }
    if (data.maxSeats !== undefined) {
      updates.maxSeats = data.maxSeats
    }

    const [before] = await db.select().from(workspaces).where(eq(workspaces.id, data.workspaceId)).limit(1)
    await db
      .update(workspaces)
      .set(updates)
      .where(eq(workspaces.id, data.workspaceId))

    await logAdminAction(userId, 'update_workspace_subscription', 'workspace', data.workspaceId, changes(before, updates))

    return { ok: true }
  })
