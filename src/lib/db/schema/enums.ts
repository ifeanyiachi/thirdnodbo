import { pgEnum } from 'drizzle-orm/pg-core'

export const userStatusEnum = pgEnum('user_status', [
  'active',
  'suspended',
  'banned',
])

export const adminRoleEnum = pgEnum('admin_role', [
  'super_admin',
  'admin',
  'support_agent',
])

export const nodStatusEnum = pgEnum('nod_status', [
  'draft',
  'scheduled',
  'pending_checkout',
  'published',
  'hidden',
  'deleted',
])

export const nodTypeEnum = pgEnum('nod_type', ['individual', 'group'])

export const deliveryChannelEnum = pgEnum('delivery_channel', [
  'email',
  'whatsapp',
  'sms',
  'social_media',
])

export const deliveryStatusEnum = pgEnum('delivery_status', [
  'pending',
  'sent',
  'delivered',
  'failed',
])

export const physicalDeliveryTypeEnum = pgEnum('physical_delivery_type', [
  'printed',
  'handwritten',
])

export const physicalDeliveryStatusEnum = pgEnum('physical_delivery_status', [
  'ordered',
  'in_production',
  'shipped',
  'delivered',
  'failed',
])

export const orderStatusEnum = pgEnum('order_status', [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
])

export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
  'partially_refunded',
])

export const paymentProviderEnum = pgEnum('payment_provider', [
  'paystack',
  'bachs',
  'stripe',
  'store_credit',
])

export const giftCardTxStatusEnum = pgEnum('gift_card_tx_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
])

export const productStatusEnum = pgEnum('product_status', [
  'draft',
  'active',
  'out_of_stock',
  'archived',
])

export const assetTypeEnum = pgEnum('asset_type', [
  'solid_color',
  'texture',
  'abstract',
  'softwash',
  'background',
])

export const paperTypeEnum = pgEnum('paper_type', [
  'solid_color',
  'texture',
])

export const flagReasonEnum = pgEnum('flag_reason', [
  'inappropriate',
  'harassment',
  'spam',
  'other',
])

export const flagStatusEnum = pgEnum('flag_status', [
  'pending',
  'dismissed',
  'action_taken',
])

export const moderationActionEnum = pgEnum('moderation_action', [
  'dismiss',
  'hide',
  'delete',
  'warn_sender',
  'suspend_sender',
])

export const notificationTypeEnum = pgEnum('notification_type', [
  'nod_received',
  'reaction',
  'response',
  'group_invite',
  'group_published',
  'schedule_sent',
  'delivery_update',
  'gift_delivered',
  'win_reaction',
  'recognition_received',
  'recognition_value_tagged',
  'budget_low',
  'milestone_upcoming',
  'reward_redeemed',
  'points_received',
  'points_voted',
  'allowance_granted',
  'redemption_status',
  'milestone_pile_on_reminder',
  'milestone_manager_nudge',
  'milestone_team_nudge',
])

export const claimMethodEnum = pgEnum('claim_method', [
  'email_match',
  'signup_claim',
  'claim_code',
])

export const visibilityEnum = pgEnum('visibility', ['public', 'private'])

export const winVisibilityEnum = pgEnum('win_visibility', [
  'public',
  'private',
])

export const cartItemTypeEnum = pgEnum('cart_item_type', [
  'gift_card',
  'shop_product',
  'physical_nod',
  'store_credit',
])

export const discountTypeEnum = pgEnum('discount_type', [
  'percentage',
  'fixed_amount',
])

export const stockChangeReasonEnum = pgEnum('stock_change_reason', [
  'new_shipment',
  'sale',
  'damaged',
  'correction',
  'return',
])

export const milestoneTypeEnum = pgEnum('milestone_type', [
  'birthday',
  'work_anniversary',
])

export const milestoneEventStatusEnum = pgEnum('milestone_event_status', [
  'pending',
  'auto_posted',
  'notified',
  'completed',
  'skipped',
])

export const rewardTypeEnum = pgEnum('reward_type', [
  'gift_card',
  'donation',
  'shop_product',
  'store_item',
])

export const donationStatusEnum = pgEnum('donation_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
])

export const integrationTypeEnum = pgEnum('integration_type', [
  'slack',
  'microsoft_teams',
  'whatsapp',
])

export const recognitionModeEnum = pgEnum('recognition_mode', [
  'cash',
  'points',
  'hybrid',
])

export const voteCostModeEnum = pgEnum('vote_cost_mode', [
  'allowance',
  'free_capped',
  'free',
])

export const pointsTxTypeEnum = pgEnum('points_tx_type', [
  'allowance_grant',
  'given',
  'received',
  'vote_given',
  'vote_received',
  'redeemed',
  'refund',
  'adjustment',
  'expired',
  'highlight_given',
  'highlight_received',
  'milestone_awarded',
])

export const pointsBalanceTypeEnum = pgEnum('points_balance_type', [
  'allowance',
  'redeemable',
])

export const storeFulfillmentModeEnum = pgEnum('store_fulfillment_mode', [
  'auto',
  'approval',
])

export const storeRedemptionStatusEnum = pgEnum('store_redemption_status', [
  'pending_approval',
  'approved',
  'fulfilled',
  'rejected',
  'cancelled',
])

export const workspaceRoleEnum = pgEnum('workspace_role', [
  'workspace_admin',
  'manager',
  'member',
])

export const workspaceInviteStatusEnum = pgEnum('workspace_invite_status', [
  'pending',
  'accepted',
  'declined',
  'expired',
])

export const subscriptionPlanEnum = pgEnum('subscription_plan', [
  'free',
  'basic',
  'premium',
])

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'active',
  'inactive',
  'past_due',
  'cancelled',
])

export const giftBudgetPeriodEnum = pgEnum('gift_budget_period', [
  'monthly',
  'quarterly',
  'annual',
])

export const productTypeEnum = pgEnum('product_type', [
  'physical',
  'digital',
  'store_credit',
])

export const storeCreditTxTypeEnum = pgEnum('store_credit_tx_type', [
  'purchase_self',
  'gift_claimed',
  'checkout_spend',
  'refund',
  'admin_adjustment',
  'expired',
])

export const giftLinkStatusEnum = pgEnum('gift_link_status', [
  'pending',
  'claimed',
  'expired',
  'cancelled',
])

export const wishlistItemTypeEnum = pgEnum('wishlist_item_type', [
  'custom',
  'store',
])

export const cronProviderEnum = pgEnum('cron_provider', [
  'cloudflare',
  'upstash',
  'manual',
])

export const cronRunStatusEnum = pgEnum('cron_run_status', [
  'success',
  'failure',
  'running',
])
