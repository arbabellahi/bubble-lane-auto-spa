CREATE TABLE `business_revisions` (
	`revision` integer PRIMARY KEY NOT NULL,
	`config` text NOT NULL,
	`changed_by` text NOT NULL,
	`changed_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `daily_close` (
	`day` text PRIMARY KEY NOT NULL,
	`gross` integer NOT NULL,
	`payments` integer NOT NULL,
	`cash` integer NOT NULL,
	`card` integer NOT NULL,
	`tips` integer NOT NULL,
	`packages` text NOT NULL,
	`revision` integer NOT NULL,
	`changed_at` text NOT NULL,
	`changed_by` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff_access` (
	`email` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`granted_at` text NOT NULL,
	`granted_by` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `bookings` ADD `contacted_at` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `lost_reason` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `submission_hash` text;