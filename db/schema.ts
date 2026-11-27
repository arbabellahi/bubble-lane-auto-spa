import { integer, sqliteTable, text, index, primaryKey } from "drizzle-orm/sqlite-core";

export const owner = sqliteTable("owner", {
  id: integer("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  createdAt: text("created_at").notNull(),
});
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
export const photos = sqliteTable("photos", {
  id: text("id").primaryKey(),
  objectKey: text("object_key"),
  uploadFingerprint: text("upload_fingerprint"),
  assetPath: text("asset_path"),
  caption: text("caption").notNull(),
  alt: text("alt").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  contentType: text("content_type").notNull(),
  position: integer("position").notNull(),
  published: integer("published").notNull().default(1),
  createdAt: text("created_at").notNull(),
});
export const photoDescriptions = sqliteTable("photo_descriptions", {
  id: text("id").primaryKey(),
  status: text("status").notNull(),
  caption: text("caption").notNull(),
  alt: text("alt").notNull(),
  leaseToken: text("lease_token").notNull(),
  leaseExpiresAt: integer("lease_expires_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
export const bookings = sqliteTable("bookings", {
  id: text("id").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  createdAt: text("created_at").notNull(),
  status: text("status").notNull().default("new"),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  service: text("service").notNull(),
  vehicle: text("vehicle").notNull(),
  vehicleSize: text("vehicle_size").notNull(),
  preferredDate: text("preferred_date").notNull(),
  preferredTime: text("preferred_time").notNull(),
  menuEstimate: text("menu_estimate").notNull(),
  notes: text("notes").notNull(),
  emailStatus: text("email_status").notNull().default("pending"),
  pushStatus: text("push_status").notNull().default("pending"),
}, (table) => [index("bookings_created_idx").on(table.createdAt)]);
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  subscription: text("subscription").notNull(),
  createdAt: text("created_at").notNull(),
});
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: integer("expires_at").notNull(),
});
export const conversionCounts = sqliteTable("conversion_counts", {
  day: text("day").notNull(),
  event: text("event").notNull(),
  page: text("page").notNull(),
  count: integer("count").notNull().default(0),
}, (table) => [primaryKey({columns:[table.day, table.event, table.page]})]);
