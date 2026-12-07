import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  dateOfBirth: text('date_of_birth'),
  gender: text('gender'),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('customer'),
  loyaltyTier: text('loyalty_tier').notNull().default('Bronze'),
  rewardPoints: integer('reward_points').notNull().default(0),
  isEmailVerified: boolean('is_email_verified').notNull().default(false),
  authProvider: text('auth_provider').notNull().default('email'),
  googleSub: text('google_sub'),
  passwordChangedAt: timestamp('password_changed_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const refreshTokens = pgTable('refresh_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const otpVerifications = pgTable('otp_verifications', {
  id: serial('id').primaryKey(),
  phone: text('phone').notNull(),
  otpHash: text('otp_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  label: text('label').notNull().default('Home'),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  addressLine1: text('address_line_1').notNull(),
  addressLine2: text('address_line_2'),
  landmark: text('landmark'),
  city: text('city').notNull(),
  state: text('state').notNull(),
  pincode: text('pincode').notNull(),
  country: text('country').notNull().default('India'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  parentId: integer('parent_id'),
  description: text('description'),
  imageUrl: text('image_url'),
  bannerUrl: text('banner_url'),
  iconName: text('icon_name').default('sparkles'),
  displayOrder: integer('display_order').notNull().default(0),
  canvasX: integer('canvas_x'),
  canvasY: integer('canvas_y'),
  isPublished: boolean('is_published').notNull().default(true),
  showOnHomepage: boolean('show_on_homepage').notNull().default(true),
  showInNavigation: boolean('show_in_navigation').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  isArchived: boolean('is_archived').notNull().default(false),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  draftConfig: jsonb('draft_config').$type<Record<string, any> | null>(),
  lastPublishedAt: timestamp('last_published_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  subcategoryName: text('subcategory_name'),
  shortDescription: text('short_description'),
  fullDescription: text('full_description'),
  videoUrl: text('video_url'),
  fabricType: text('fabric_type').notNull().default('Pure Silk'),
  color: text('color').notNull().default('Maroon'),
  colorHex: text('color_hex').notNull().default('#7A0E2E'),
  borderType: text('border_type').notNull().default('Zari Woven'),
  weaveType: text('weave_type').notNull().default('Handloom'),
  occasion: text('occasion').notNull().default('Wedding'),
  sareeLength: text('saree_length').notNull().default('5.5 meters (Standard)'),
  blouseAvailable: boolean('blouse_available').notNull().default(true),
  blouseLength: text('blouse_length').notNull().default('0.8 m'),
  styleNotes: text('style_notes'),
  careInstructions: text('care_instructions'),
  regularPrice: numeric('regular_price', { precision: 12, scale: 2 }).notNull(),
  sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull(),
  discountPercent: integer('discount_percent').notNull().default(0),
  taxRate: numeric('tax_rate', { precision: 5, scale: 2 }).notNull().default('5.00'),
  stockQuantity: integer('stock_quantity').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  weightGrams: integer('weight_grams').notNull().default(650),
  packageDimensions: text('package_dimensions').notNull().default('36 x 28 x 5 cm'),
  status: text('status').notNull().default('published'),
  badge: text('badge'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isNewArrival: boolean('is_new_arrival').notNull().default(false),
  isBestseller: boolean('is_bestseller').notNull().default(false),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  imageUrl: text('image_url').notNull(),
  mediaType: text('media_type').notNull().default('image'),
  altText: text('alt_text'),
  sortOrder: integer('sort_order').notNull().default(0),
  isPrimary: boolean('is_primary').notNull().default(false),
});

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  sku: text('sku').notNull(),
  sareeLength: text('saree_length').notNull(),
  blouseOption: text('blouse_option').notNull(),
  colorVariant: text('color_variant').notNull(),
  priceDelta: numeric('price_delta', { precision: 12, scale: 2 }).notNull().default('0.00'),
  stockQuantity: integer('stock_quantity').notNull().default(0),
});

export const inventoryTransactions = pgTable('inventory_transactions', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  changeQuantity: integer('change_quantity').notNull(),
  reason: text('reason').notNull(),
  referenceId: text('reference_id'),
  createdBy: integer('created_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storefrontAnalyticsEvents = pgTable('storefront_analytics_events', {
  id: serial('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(),
  entityType: text('entity_type'),
  entityId: integer('entity_id'),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  path: text('path'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  sessionToken: text('session_token'),
  couponCode: text('coupon_code'),
  giftNote: text('gift_note'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable('cart_items', {
  id: serial('id').primaryKey(),
  cartId: integer('cart_id')
    .notNull()
    .references(() => carts.id, { onDelete: 'cascade' }),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  variantLabel: text('variant_label'),
  quantity: integer('quantity').notNull().default(1),
  savedForLater: boolean('saved_for_later').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wishlistItems = pgTable('wishlist_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  sessionToken: text('session_token'),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description'),
  discountType: text('discount_type').notNull().default('percentage'),
  discountValue: numeric('discount_value', { precision: 10, scale: 2 }).notNull(),
  minOrderAmount: numeric('min_order_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  maxDiscountAmount: numeric('max_discount_amount', { precision: 12, scale: 2 }),
  usageLimit: integer('usage_limit'),
  usedCount: integer('used_count').notNull().default(0),
  startsAt: timestamp('starts_at'),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  guestEmail: text('guest_email'),
  guestPhone: text('guest_phone'),
  customerName: text('customer_name').notNull(),
  orderStatus: text('order_status').notNull().default('Order Placed'),
  paymentStatus: text('payment_status').notNull().default('Pending'),
  fulfillmentStatus: text('fulfillment_status').notNull().default('Pending'),
  refundStatus: text('refund_status').notNull().default('None'),
  paymentMethod: text('payment_method').notNull(),
  deliveryMethod: text('delivery_method').notNull().default('Standard Delivery'),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
  discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  shippingFee: numeric('shipping_fee', { precision: 12, scale: 2 }).notNull().default('0.00'),
  taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
  freeShippingApplied: boolean('free_shipping_applied').notNull().default(false),
  appliedShippingThreshold: numeric('applied_shipping_threshold', { precision: 12, scale: 2 }),
  shippingRuleSnapshot: jsonb('shipping_rule_snapshot'),
  couponCode: text('coupon_code'),
  giftNote: text('gift_note'),
  orderNote: text('order_note'),
  documentUrl: text('document_url'),
  documentName: text('document_name'),
  estimatedDelivery: text('estimated_delivery'),
  shippingAddressJson: jsonb('shipping_address_json').notNull(),
  billingAddressJson: jsonb('billing_address_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  skuSnapshot: text('sku_snapshot').notNull(),
  productNameSnapshot: text('product_name_snapshot').notNull(),
  imageSnapshot: text('image_snapshot'),
  fabricSnapshot: text('fabric_snapshot'),
  colorSnapshot: text('color_snapshot'),
  variantSnapshot: text('variant_snapshot'),
  unitPriceSnapshot: numeric('unit_price_snapshot', { precision: 12, scale: 2 }).notNull(),
  taxRateSnapshot: numeric('tax_rate_snapshot', { precision: 5, scale: 2 }).notNull().default('5.00'),
  quantity: integer('quantity').notNull(),
  lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
});

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  note: text('note'),
  location: text('location'),
  changedBy: text('changed_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  gateway: text('gateway').notNull().default('razorpay'),
  gatewayOrderId: text('gateway_order_id'),
  gatewayPaymentId: text('gateway_payment_id'),
  gatewaySignature: text('gateway_signature'),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  method: text('method').notNull(),
  status: text('status').notNull().default('Created'),
  isTestMode: boolean('is_test_mode').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const shipments = pgTable('shipments', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  carrier: text('carrier').notNull().default('Keerthana Express Logistics'),
  trackingNumber: text('tracking_number').notNull(),
  trackingUrl: text('tracking_url'),
  currentLocation: text('current_location').notNull().default('Bengaluru Warehouse, Karnataka'),
  status: text('status').notNull().default('Processing'),
  shippedAt: timestamp('shipped_at'),
  deliveredAt: timestamp('delivered_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull().unique(),
  gstin: text('gstin').notNull().default('29AAACA1234B1Z5'),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
  taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull(),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
});

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    title: text('title'),
    comment: text('comment').notNull(),
    imageUrls: jsonb('image_urls').$type<string[]>().default([]).notNull(),
    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
    isApproved: boolean('is_approved').notNull().default(false),
    moderationStatus: text('moderation_status').notNull().default('pending'),
    isEdited: boolean('is_edited').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reviews_prod_user').on(table.productId, table.userId),
    index('idx_reviews_prod_approved').on(table.productId, table.isApproved),
  ]
);

export const emailOutbox = pgTable('email_outbox', {
  id: serial('id').primaryKey(),
  recipient: text('recipient').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  htmlBody: text('html_body'),
  eventKey: text('event_key').notNull().unique(),
  templateKey: text('template_key'),
  campaignId: integer('campaign_id'),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  category: text('category').notNull().default('transactional'),
  providerMessageId: text('provider_message_id'),
  metadata: jsonb('metadata'),
  status: text('status').notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  nextAttemptAt: timestamp('next_attempt_at').defaultNow().notNull(),
  sentAt: timestamp('sent_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  eyebrow: text('eyebrow'),
  ctaLabel: text('cta_label').notNull().default('Explore Collection'),
  ctaLink: text('cta_link').notNull().default('/sarees'),
  placement: text('placement').notNull().default('hero'),
  imageUrl: text('image_url'),
  dimensionsLabel: text('dimensions_label').notNull().default('1200 x 600'),
  status: text('status').notNull().default('Live'),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  customerName: text('customer_name').notNull(),
  city: text('city'),
  quote: text('quote').notNull(),
  rating: integer('rating').notNull().default(5),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contentPages = pgTable('content_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notificationCampaigns = pgTable(
  'notification_campaigns',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    shortMessage: text('short_message').notNull(),
    detailedContent: text('detailed_content'),
    category: text('category').notNull().default('general_announcement'),
    priority: text('priority').notNull().default('normal'),
    imageUrl: text('image_url'),
    iconKey: text('icon_key'),
    ctaLabel: text('cta_label'),
    destinationUrl: text('destination_url'),
    audienceType: text('audience_type').notNull().default('all'),
    targetConfig: jsonb('target_config'),
    displayPopup: boolean('display_popup').notNull().default(false),
    deliveryChannel: text('delivery_channel').notNull().default('in_app'),
    emailTemplateKey: text('email_template_key'),
    emailSentCount: integer('email_sent_count').notNull().default(0),
    scheduledAt: timestamp('scheduled_at'),
    publishedAt: timestamp('published_at'),
    expiresAt: timestamp('expires_at'),
    status: text('status').notNull().default('draft'),
    recipientCount: integer('recipient_count').notNull().default(0),
    createdByEmail: text('created_by_email'),
    createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notif_campaigns_status_sched').on(table.status, table.scheduledAt),
    index('idx_notif_campaigns_popup').on(table.displayPopup, table.status, table.expiresAt),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    campaignId: integer('campaign_id').references(() => notificationCampaigns.id, { onDelete: 'set null' }),
    audience: text('audience').notNull().default('customer'),
    eventType: text('event_type').notNull(),
    category: text('category').notNull().default('general'),
    priority: text('priority').notNull().default('normal'),
    title: text('title').notNull(),
    message: text('message').notNull(),
    detailedContent: text('detailed_content'),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    destinationUrl: text('destination_url'),
    imageUrl: text('image_url'),
    iconKey: text('icon_key'),
    ctaLabel: text('cta_label'),
    channel: text('channel').notNull().default('in_app'),
    deliveryStatus: text('delivery_status').notNull().default('delivered'),
    dedupKey: text('dedup_key'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at'),
    dismissedAt: timestamp('dismissed_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_user_audience_created').on(table.userId, table.audience, table.createdAt),
    index('idx_notifications_user_read').on(table.userId, table.isRead, table.dismissedAt),
    index('idx_notifications_dedup').on(table.userId, table.dedupKey),
  ]
);

export const notificationPopupDismissals = pgTable(
  'notification_popup_dismissals',
  {
    id: serial('id').primaryKey(),
    campaignId: integer('campaign_id')
      .notNull()
      .references(() => notificationCampaigns.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    sessionToken: text('session_token'),
    dontShowAgain: boolean('dont_show_again').notNull().default(false),
    dismissedAt: timestamp('dismissed_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_popup_dismiss_user').on(table.userId, table.campaignId),
    index('idx_popup_dismiss_session').on(table.sessionToken, table.campaignId),
  ]
);

export const articles = pgTable(
  'articles',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    excerpt: text('excerpt'),
    content: text('content').notNull(),
    featuredImageUrl: text('featured_image_url'),
    category: text('category').notNull().default('News & Stories'),
    ctaLabel: text('cta_label'),
    ctaUrl: text('cta_url'),
    status: text('status').notNull().default('draft'),
    publishedAt: timestamp('published_at'),
    authorName: text('author_name').default('Keerthana Editorial Desk'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_articles_status_pub').on(table.status, table.publishedAt)]
);

export const stockAlerts = pgTable(
  'stock_alerts',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notifiedAt: timestamp('notified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_stock_alerts_prod_notified').on(table.productId, table.notifiedAt)]
);

export const notificationTemplates = pgTable('notification_templates', {
  id: serial('id').primaryKey(),
  eventKey: text('event_key').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull().default('order_updates'),
  subject: text('subject').notNull(),
  bodyTemplate: text('body_template').notNull(),
  channels: jsonb('channels').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notificationPreferences = pgTable('notification_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  orderUpdates: boolean('order_updates').notNull().default(true),
  newCollections: boolean('new_collections').notNull().default(true),
  exclusiveOffers: boolean('exclusive_offers').notNull().default(true),
  wishlistAlerts: boolean('wishlist_alerts').notNull().default(true),
  newsletters: boolean('newsletters').notNull().default(false),
  announcementPopups: boolean('announcement_popups').notNull().default(true),
  accountSecurityAlerts: boolean('account_security_alerts').notNull().default(true),
  preferredChannel: text('preferred_channel').notNull().default('Email & SMS'),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  customerPhone: text('customer_phone'),
  orderNumber: text('order_number'),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('Open'),
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const returnRequests = pgTable('return_requests', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  requestType: text('request_type').notNull().default('Return'),
  reason: text('reason').notNull(),
  details: text('details'),
  status: text('status').notNull().default('Return Requested'),
  refundAmount: numeric('refund_amount', { precision: 12, scale: 2 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: jsonb('setting_value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminAuditLogs = pgTable('admin_audit_logs', {
  id: serial('id').primaryKey(),
  adminEmail: text('admin_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailOtpVerifications = pgTable(
  'email_otp_verifications',
  {
    id: serial('id').primaryKey(),
    purpose: text('purpose').notNull().default('registration'),
    email: text('email').notNull(),
    fullName: text('full_name'),
    phone: text('phone'),
    passwordHash: text('password_hash'),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    resendCount: integer('resend_count').notNull().default(0),
    lastSentAt: timestamp('last_sent_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_email_otp_email_purpose').on(table.email, table.purpose, table.createdAt)]
);

export const secureIntegrations = pgTable('secure_integrations', {
  id: serial('id').primaryKey(),
  integrationKey: text('integration_key').notNull().unique(),
  configJson: jsonb('config_json').notNull(),
  encryptedSecrets: text('encrypted_secrets'),
  isEnabled: boolean('is_enabled').notNull().default(false),
  statusLabel: text('status_label').notNull().default('Not Configured'),
  lastTestedAt: timestamp('last_tested_at'),
  lastTestStatus: text('last_test_status'),
  lastTestError: text('last_test_error'),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const emailTemplates = pgTable('email_templates', {
  id: serial('id').primaryKey(),
  templateKey: text('template_key').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull().default('transactional'),
  subject: text('subject').notNull(),
  preheader: text('preheader'),
  htmlBody: text('html_body').notNull(),
  textBody: text('text_body').notNull(),
  variablesJson: jsonb('variables_json').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailCampaigns = pgTable(
  'email_campaigns',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    subject: text('subject').notNull(),
    templateKey: text('template_key'),
    htmlBody: text('html_body').notNull(),
    textBody: text('text_body').notNull(),
    audienceType: text('audience_type').notNull().default('promotional_subscribers'),
    targetConfig: jsonb('target_config'),
    scheduledAt: timestamp('scheduled_at'),
    sentAt: timestamp('sent_at'),
    status: text('status').notNull().default('draft'),
    totalRecipients: integer('total_recipients').notNull().default(0),
    sentCount: integer('sent_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    createdByEmail: text('created_by_email'),
    createdById: integer('created_by_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_email_campaigns_status_sched').on(table.status, table.scheduledAt)]
);

export const emailCampaignRecipients = pgTable(
  'email_campaign_recipients',
  {
    id: serial('id').primaryKey(),
    campaignId: integer('campaign_id')
      .notNull()
      .references(() => emailCampaigns.id, { onDelete: 'cascade' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: text('email').notNull(),
    status: text('status').notNull().default('queued'),
    outboxId: integer('outbox_id').references(() => emailOutbox.id, { onDelete: 'set null' }),
    errorMessage: text('error_message'),
    sentAt: timestamp('sent_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_email_campaign_recip_cid').on(table.campaignId, table.status)]
);

export const automatedEmailRules = pgTable('automated_email_rules', {
  id: serial('id').primaryKey(),
  eventKey: text('event_key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull().default('transactional'),
  inAppEnabled: boolean('in_app_enabled').notNull().default(true),
  emailEnabled: boolean('email_enabled').notNull().default(true),
  templateKey: text('template_key'),
  notificationEventKey: text('notification_event_key'),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const attributeGroups = pgTable('attribute_groups', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  iconName: text('icon_name').default('sparkles'),
  selectionType: text('selection_type').notNull().default('single'),
  inputType: text('input_type').notNull().default('chips'),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const attributeValues = pgTable(
  'attribute_values',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .notNull()
      .references(() => attributeGroups.id, { onDelete: 'cascade' }),
    value: text('value').notNull(),
    slug: text('slug').notNull(),
    colorHex: text('color_hex'),
    displayOrder: integer('display_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_attr_values_group_slug').on(table.groupId, table.slug)]
);

export const categoryAttributes = pgTable(
  'category_attributes',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    groupId: integer('group_id')
      .notNull()
      .references(() => attributeGroups.id, { onDelete: 'cascade' }),
    isRequired: boolean('is_required').notNull().default(false),
    showInProduct: boolean('show_in_product').notNull().default(true),
    showInFilters: boolean('show_in_filters').notNull().default(true),
    isOverride: boolean('is_override').notNull().default(false),
    isInheritedDisabled: boolean('is_inherited_disabled').notNull().default(false),
    allowedValueIds: jsonb('allowed_value_ids').$type<number[] | null>(),
    displayOrder: integer('display_order').notNull().default(0),
  },
  (table) => [index('idx_cat_attr_cid_gid').on(table.categoryId, table.groupId)]
);

export const productAttributes = pgTable(
  'product_attributes',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    groupId: integer('group_id')
      .notNull()
      .references(() => attributeGroups.id, { onDelete: 'cascade' }),
    valueId: integer('value_id').references(() => attributeValues.id, { onDelete: 'set null' }),
    valueText: text('value_text').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_prod_attr_pid_gid').on(table.productId, table.groupId)]
);

export const announcementMessages = pgTable(
  'announcement_messages',
  {
    id: serial('id').primaryKey(),
    templateKey: text('template_key').unique(),
    message: text('message').notNull(),
    iconKey: text('icon_key').default('sparkles'),
    linkUrl: text('link_url'),
    linkLabel: text('link_label'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    isDefault: boolean('is_default').notNull().default(false),
    startAt: timestamp('start_at'),
    endAt: timestamp('end_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_announcement_active_sort').on(table.isActive, table.sortOrder)]
);

export const shippingSettings = pgTable('shipping_settings', {
  id: serial('id').primaryKey(),
  freeShippingEnabled: boolean('free_shipping_enabled').notNull().default(true),
  freeShippingThreshold: numeric('free_shipping_threshold', { precision: 12, scale: 2 }).notNull().default('2500.00'),
  standardShippingCharge: numeric('standard_shipping_charge', { precision: 12, scale: 2 }).notNull().default('149.00'),
  expressShippingCharge: numeric('express_shipping_charge', { precision: 12, scale: 2 }).notNull().default('99.00'),
  sameDayShippingCharge: numeric('same_day_shipping_charge', { precision: 12, scale: 2 }).notNull().default('199.00'),
  currency: text('currency').notNull().default('INR'),
  estimatedDeliveryText: text('estimated_delivery_text').notNull().default('4–6 business days across India'),
  applyThresholdAfterDiscount: boolean('apply_threshold_after_discount').notNull().default(true),
  returnsEnabled: boolean('returns_enabled').notNull().default(true),
  returnPeriodDays: integer('return_period_days').notNull().default(7),
  returnPolicySummary: text('return_policy_summary')
    .notNull()
    .default('Easy 7-day returns and exchanges on unworn sarees with original tags intact.'),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const shippingZones = pgTable('shipping_zones', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  statesOrPrefixes: text('states_or_prefixes').notNull(),
  chargeOverride: numeric('charge_override', { precision: 12, scale: 2 }),
  freeShippingAvailable: boolean('free_shipping_available').notNull().default(true),
  estimatedDays: text('estimated_days').notNull().default('4–6 business days'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
