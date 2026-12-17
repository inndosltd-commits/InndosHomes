/** MySQL dialect schema. PostgreSQL schema files remain unchanged. */
import { randomUUID } from "node:crypto";
import { mysqlTable, text, varchar, int, bigint, boolean, timestamp, decimal, json, index, uniqueIndex } from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// schema.ts
export const users = mysqlTable("users", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  name: text("name").notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  password: text("password").notNull(),
  role: text("role")
    .$type<"owner" | "tenant" | "admin" | "host" | "guest" | "developer">()
    .notNull()
    .default("tenant"),
  status: text("status")
    .$type<"active" | "pending" | "suspended">()
    .notNull()
    .default("active"),
  joinDate: text("join_date").notNull().$defaultFn(() => new Date().toISOString().slice(0, 10)),
  avatar: text("avatar"),
  phone: text("phone"),
  phoneVerified: boolean("phone_verified").notNull().default(false),
  idDocument: text("id_document"),
  idFront: text("id_front"),
  idBack: text("id_back"),
  resetToken: text("reset_token"),
  resetTokenExpiry: timestamp("reset_token_expiry"),
  isRegisteredFirm: boolean("is_registered_firm").notNull().default(false),
  firmType: text("firm_type").$type<"business_name" | "registered_company">(),
  businessName: text("business_name"),
  firmCertRegistration: text("firm_cert_registration"),
  firmCertIncorporation: text("firm_cert_incorporation"),
  firmCr12: text("firm_cr12"),
  firmDirectorIds: json("firm_director_ids").notNull().default([]),
  businessCertRegistration: text("business_cert_registration"),
  businessPermit: text("business_permit"),
});

export const properties = mysqlTable("properties", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  ownerId: varchar("owner_id", { length: 255 })
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  type: text("type")
    .$type<"rent" | "sale" | "bnb" | "hotel" | "hostel">()
    .notNull(),
  price: int("price").notNull(),
  address: text("address").notNull(),
  beds: int("beds").notNull().default(0),
  baths: int("baths").notNull().default(0),
  sqft: int("sqft").notNull().default(0),
  guests: int("guests"),
  image: text("image").notNull().default("/images/modern_apartment_exterior.png"),
  images: json("images").notNull().default([]),
  videos: json("videos").notNull().default([]),
  videoPosters: json("video_posters").notNull().default([]),
  details: json("details").$type<Record<string, unknown>>().notNull().default({}),
  description: text("description"),
  isVerified: boolean("is_verified").notNull().default(false),
  tags: json("tags").notNull().default([]),
  subtype: text("subtype"),
  hourlyRate: int("hourly_rate"),
  adminComment: text("admin_comment"),
  propertyStatus: text("property_status")
    .$type<"pending" | "approved" | "flagged" | "deactivated" | "sold">()
    .notNull()
    .default("pending"),
  approvedAt: timestamp("approved_at"),
  lat: decimal("lat", { precision: 10, scale: 7 }),
  lng: decimal("lng", { precision: 10, scale: 7 }),
  totalUnits: int("total_units").notNull().default(1),
  priceUnit: text("price_unit"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  isFeatured: boolean("is_featured").notNull().default(false),
  featuredAt: timestamp("featured_at"),
  featuredUntil: timestamp("featured_until"),
});

export const bookings = mysqlTable("bookings", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  propertyId: varchar("property_id", { length: 255 })
    .notNull()
    .references(() => properties.id),
  userId: varchar("user_id", { length: 255 })
    .notNull()
    .references(() => users.id),
  status: text("status")
    .$type<"pending" | "confirmed" | "cancelled">()
    .notNull()
    .default("pending"),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  totalPrice: int("total_price").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notifications = mysqlTable("notifications", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  userId: varchar("user_id", { length: 255 })
    .notNull()
    .references(() => users.id),
  type: text("type")
    .$type<"new_booking" | "booking_confirmed" | "booking_cancelled" | "booking_cancelled_by_guest" | "new_user" | "listing_submitted" | "subscription_reminder" | "subscription_expired" | "transaction_confirmation_prompt" | "transaction_confirmed" | "property_saved" | "new_referral" | "review_received" | "marketer_added">()
    .notNull()
    .default("new_booking"),
  message: text("message").notNull(),
  bookingId: varchar("booking_id", { length: 255 }).references(() => bookings.id),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const favorites = mysqlTable(
  "favorites",
  {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
    userId: varchar("user_id", { length: 255 })
      .notNull()
      .references(() => users.id),
    propertyId: varchar("property_id", { length: 255 })
      .notNull()
      .references(() => properties.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("favorites_user_property_idx").on(table.userId, table.propertyId)],
);

export type Favorite = typeof favorites.$inferSelect;
export type InsertFavorite = typeof favorites.$inferInsert;

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

export const subscriptions = mysqlTable(
  "subscriptions",
  {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
    userId: varchar("user_id", { length: 255 })
      .notNull()
      .references(() => users.id),
    plan: text("plan")
      .$type<"free" | "basic" | "pro" | "enterprise">()
      .notNull()
      .default("free"),
    status: text("status")
      .$type<"active" | "expired" | "cancelled">()
      .notNull()
      .default("active"),
    billingCycle: text("billing_cycle")
      .$type<"monthly" | "yearly" | "custom">()
      .notNull()
      .default("monthly"),
    billingMonths: int("billing_months").notNull().default(1),
    amountPaid: int("amount_paid").notNull().default(0),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    featuredLimitOverride: int("featured_limit_override"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("subscriptions_user_status_idx").on(table.userId, table.status),
  ],
);

export type Subscription = typeof subscriptions.$inferSelect;
export type InsertSubscription = typeof subscriptions.$inferInsert;

export const subscriptionPlans = mysqlTable("subscription_plans", {
  name: varchar("name", { length: 255 }).primaryKey(),
  displayName: text("display_name").notNull(),
  pricePerMonth: int("price_per_month").notNull().default(0),
  listingLimit: int("listing_limit").notNull().default(3),
  imageLimit: int("image_limit").notNull().default(5),
  videoLimit: int("video_limit").notNull().default(0),
  featuredLimit: int("featured_limit").notNull().default(0),
  discoveryEnabled: boolean("discovery_enabled").notNull().default(false),
  searchBoost: int("search_boost").notNull().default(0),
  phoneSupport: boolean("phone_support").notNull().default(false),
  features: json("features").notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type SubscriptionPlan = typeof subscriptionPlans.$inferSelect;

export const featuredListingUses = mysqlTable(
  "featured_listing_uses",
  {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
    userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    propertyId: varchar("property_id", { length: 255 }).notNull().references(() => properties.id, { onDelete: "cascade" }),
    monthKey: text("month_key").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    revokedAt: timestamp("revoked_at"),
  },
  (table) => [
    uniqueIndex("featured_listing_uses_user_property_month_unique").on(
      table.userId,
      table.propertyId,
      table.monthKey,
    ),
  ],
);

export type FeaturedListingUse = typeof featuredListingUses.$inferSelect;

export const settings = mysqlTable("settings", {
  key: varchar("key", { length: 255 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Setting = typeof settings.$inferSelect;

export const payments = mysqlTable("payments", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  userId: varchar("user_id", { length: 255 }).notNull().references(() => users.id),
  subscriptionId: varchar("subscription_id", { length: 255 }).references(() => subscriptions.id),
  pesapalOrderId: varchar("pesapal_order_id", { length: 255 }),
  pesapalTrackingId: varchar("pesapal_tracking_id", { length: 255 }),
  merchantReference: varchar("merchant_reference", { length: 255 }),
  amount: int("amount").notNull(),
  currency: text("currency").notNull().default("KES"),
  plan: text("plan").$type<"basic" | "pro" | "enterprise">().notNull(),
  billingMonths: int("billing_months").notNull().default(1),
  status: text("status")
    .$type<"pending" | "completed" | "failed" | "cancelled">()
    .notNull()
    .default("pending"),
  paymentMethod: text("payment_method"),
  gatewayStatus: text("gateway_status"),
  gatewayDescription: text("gateway_description"),
  confirmedAt: timestamp("confirmed_at"),
  description: text("description"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type Payment = typeof payments.$inferSelect;
export type InsertPayment = typeof payments.$inferInsert;

export const propertyBlocks = mysqlTable("property_blocks", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  propertyId: varchar("property_id", { length: 255 })
    .notNull()
    .references(() => properties.id, { onDelete: "cascade" }),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type PropertyBlock = typeof propertyBlocks.$inferSelect;
export type InsertPropertyBlock = typeof propertyBlocks.$inferInsert;

// Private owner planning records. These are deliberately separate from public
// availability and do not participate in booking eligibility or conflict checks.
export const propertyManagementCalendarEntries = mysqlTable("property_management_calendar_entries", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  propertyId: varchar("property_id", { length: 255 }).notNull().references(() => properties.id, { onDelete: "cascade" }),
  bookingId: varchar("booking_id", { length: 255 }).references(() => bookings.id, { onDelete: "set null" }),
  ownerId: varchar("owner_id", { length: 255 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type PropertyManagementCalendarEntry =
  typeof propertyManagementCalendarEntries.$inferSelect;
export type InsertPropertyManagementCalendarEntry =
  typeof propertyManagementCalendarEntries.$inferInsert;

export const otpCodes = mysqlTable("otp_codes", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  phone: varchar("phone", { length: 255 }).notNull(),
  code: varchar("code", { length: 6 }).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
export type OtpCode = typeof otpCodes.$inferSelect;

// ─── Property Transaction Confirmation ────────────────────────────────────────
export const propertyTransactions = mysqlTable("property_transactions", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  bookingId: varchar("booking_id", { length: 255 }).references(() => bookings.id),
  propertyId: varchar("property_id", { length: 255 })
    .notNull()
    .references(() => properties.id),
  ownerId: varchar("owner_id", { length: 255 })
    .notNull()
    .references(() => users.id),
  tenantId: varchar("tenant_id", { length: 255 })
    .notNull()
    .references(() => users.id),
  transactionType: text("transaction_type")
    .$type<"rental" | "sale">()
    .notNull()
    .default("rental"),
  propertyTitle: text("property_title").notNull(),
  propertyAddress: text("property_address"),
  transactionValue: int("transaction_value"),
  ownerConfirmation: text("owner_confirmation")
    .$type<"pending" | "confirmed" | "not_completed" | "outside_inndos">()
    .notNull()
    .default("pending"),
  tenantConfirmation: text("tenant_confirmation")
    .$type<"pending" | "confirmed" | "not_completed" | "outside_inndos">()
    .notNull()
    .default("pending"),
  status: text("status")
    .$type<
      | "pending_confirmation"
      | "confirmed_by_owner_only"
      | "confirmed_by_tenant_only"
      | "fully_confirmed"
      | "disputed"
      | "cancelled"
      | "not_completed"
      | "confirmed_outside_inndos"
      | "sold_via_inndos"
      | "rented_via_inndos"
    >()
    .notNull()
    .default("pending_confirmation"),
  ownerConfirmedAt: timestamp("owner_confirmed_at"),
  tenantConfirmedAt: timestamp("tenant_confirmed_at"),
  reminder1SentAt: timestamp("reminder_1_sent_at"),
  reminder3SentAt: timestamp("reminder_3_sent_at"),
  adminResolvedBy: varchar("admin_resolved_by", { length: 255 }),
  adminResolvedAt: timestamp("admin_resolved_at"),
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type PropertyTransaction = typeof propertyTransactions.$inferSelect;
export type InsertPropertyTransaction = typeof propertyTransactions.$inferInsert;

export const insertUserSchema = createInsertSchema(users)
  .pick({ name: true, email: true, password: true, role: true })
  .extend({
    role: z.enum(["owner", "tenant", "admin", "host", "guest"]).optional(),
  });

const latLngField = z.preprocess(
  v => (v != null && v !== "" ? String(v) : undefined),
  z.string().optional()
);

export const insertPropertySchema = createInsertSchema(properties)
  .omit({ id: true, createdAt: true })
  .extend({
    type: z.enum(["rent", "sale", "bnb", "hotel", "hostel"]),
    title: z.string().min(1, "Title is required"),
    address: z.string().min(1, "Address is required"),
    price: z.number().int().positive("Price must be greater than 0"),
    beds: z.number().int().min(0, "Bedrooms cannot be negative"),
    baths: z.number().int().min(0, "Bathrooms cannot be negative"),
    sqft: z.number().int().min(0, "Square footage cannot be negative"),
    totalUnits: z.number().int().min(1, "Must have at least 1 unit").optional().default(1),
    lat: latLngField,
    lng: latLngField,
  });

export const insertBookingSchema = createInsertSchema(bookings).omit({
  id: true,
  createdAt: true,
});

export const contactInquiries = mysqlTable("contact_inquiries", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").$type<"new" | "read" | "replied">().notNull().default("new"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertContactInquirySchema = createInsertSchema(contactInquiries).omit({
  id: true,
  status: true,
  createdAt: true,
});

export type InsertContactInquiry = z.infer<typeof insertContactInquirySchema>;
export type ContactInquiry = typeof contactInquiries.$inferSelect;

// ─── Reviews / Ratings ────────────────────────────────────────────────────────
export const reviews = mysqlTable("reviews", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  propertyId: varchar("property_id", { length: 255 })
    .notNull()
    .references(() => properties.id, { onDelete: "cascade" }),
  reviewerId: varchar("reviewer_id", { length: 255 })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bookingId: varchar("booking_id", { length: 255 })
    .references(() => bookings.id, { onDelete: "set null" }),
  rating: int("rating").notNull(), // 1–5
  comment: text("comment"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
},
(t) => ({
  uniqueReviewPerBooking: uniqueIndex("reviews_booking_unique").on(t.bookingId),
}));

export type Review = typeof reviews.$inferSelect;
export type InsertReview = typeof reviews.$inferInsert;

// ─── Review Replies ───────────────────────────────────────────────────────────
export const reviewReplies = mysqlTable("review_replies", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  reviewId: varchar("review_id", { length: 255 })
    .notNull()
    .references(() => reviews.id, { onDelete: "cascade" }),
  ownerId: varchar("owner_id", { length: 255 })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reply: text("reply").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
},
(t) => ({
  uniqueReplyPerReview: uniqueIndex("review_replies_review_unique").on(t.reviewId),
}));

export type ReviewReply = typeof reviewReplies.$inferSelect;
export type InsertReviewReply = typeof reviewReplies.$inferInsert;

// ── Marketing / Referral Module ─────────────────────────────────────────────

export const marketers = mysqlTable("marketers", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  userId: varchar("user_id", { length: 255 }).notNull().unique().references(() => users.id),
  marketerCode: varchar("marketer_code", { length: 64 }).notNull().unique(), // MKT-00001
  referralCode: varchar("referral_code", { length: 128 }).notNull().unique(), // e.g. JOHN25
  status: text("status").$type<"active" | "inactive">().notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const referrals = mysqlTable("referrals", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  marketerId: varchar("marketer_id", { length: 255 }).notNull().references(() => marketers.id),
  referredUserId: varchar("referred_user_id", { length: 255 }).notNull().unique().references(() => users.id),
  referralCode: text("referral_code").notNull(), // historical snapshot
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const referralVisits = mysqlTable("referral_visits", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  marketerId: varchar("marketer_id", { length: 255 }).notNull().references(() => marketers.id),
  referralCode: text("referral_code").notNull(),
  sessionId: text("session_id"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  landingPage: text("landing_page"),
  visitedAt: timestamp("visited_at").notNull().defaultNow(),
  converted: boolean("converted").notNull().default(false),
  convertedAt: timestamp("converted_at"),
});

export const marketingAuditLog = mysqlTable("marketing_audit_log", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  adminId: varchar("admin_id", { length: 255 }).references(() => users.id),
  action: text("action").notNull(),
  targetMarketerId: varchar("target_marketer_id", { length: 255 }).references(() => marketers.id),
  targetUserId: varchar("target_user_id", { length: 255 }).references(() => users.id),
  details: text("details"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Marketer = typeof marketers.$inferSelect;
export type Referral = typeof referrals.$inferSelect;

// ── End of Marketing Module ──────────────────────────────────────────────────

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Property = typeof properties.$inferSelect;
export type InsertProperty = typeof properties.$inferInsert;
export type Booking = typeof bookings.$inferSelect;
export type InsertBooking = typeof bookings.$inferInsert;


// cms.ts



export const cmsPages = mysqlTable("cms_pages", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  label: text("label").notNull(),
  draft: json("draft").$type<Record<string, unknown>>().notNull().default({}),
  published: json("published").$type<Record<string, unknown>>(),
  publishedBackup: json("published_backup").$type<Record<string, unknown>>(),
  updatedBy: varchar("updated_by", { length: 255 }),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  publishedAt: timestamp("published_at"),
  publishedBackupAt: timestamp("published_backup_at"),
  previewedBy: varchar("previewed_by", { length: 255 }),
  previewedDraftHash: varchar("previewed_draft_hash", { length: 128 }),
  previewedAt: timestamp("previewed_at"),
});

export type CmsPage = typeof cmsPages.$inferSelect;
export type InsertCmsPage = typeof cmsPages.$inferInsert;

// listing-drafts.ts



export const listingDrafts = mysqlTable(
  "listing_drafts",
  {
    id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
    userId: varchar("user_id", { length: 255 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    data: json("data").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("listing_drafts_user_id_unique").on(table.userId)],
);

export const insertListingDraftSchema = createInsertSchema(listingDrafts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertListingDraft = z.infer<typeof insertListingDraftSchema>;
export type ListingDraft = typeof listingDrafts.$inferSelect;

export const notificationTemplates = mysqlTable("notification_templates", {
  id: varchar("id", { length: 255 }).primaryKey().$defaultFn(() => randomUUID()),
  key: varchar("key", { length: 255 }).notNull().unique(),
  category: text("category").notNull(),
  channel: text("channel").notNull(),
  label: text("label").notNull(),
  subject: text("subject"),
  body: text("body").notNull().default(""),
  ctaLabel: text("cta_label"),
  defaultSubject: text("default_subject"),
  defaultBody: text("default_body").notNull().default(""),
  defaultCtaLabel: text("default_cta_label"),
  variables: json("variables").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  updatedBy: varchar("updated_by", { length: 255 }),
  updatedAt: timestamp("updated_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const videoProcessingLeases = mysqlTable("video_processing_leases", {
  userId: varchar("user_id", { length: 255 })
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  token: varchar("token", { length: 36 }).notNull(),
  leaseUntil: timestamp("lease_until").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const videoProcessingEvents = mysqlTable(
  "video_processing_events",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    userId: varchar("user_id", { length: 255 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("video_processing_events_user_created_at_idx").on(table.userId, table.createdAt)],
);

// conversations.ts


export const conversations = mysqlTable("conversations", {
  id: int("id").autoincrement().primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true,
});

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;


// messages.ts




export const messages = mysqlTable("messages", {
  id: int("id").autoincrement().primaryKey(),
  conversationId: int("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
});

export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
