CREATE TABLE `photo_descriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text NOT NULL,
	`caption` text NOT NULL,
	`alt` text NOT NULL,
	`lease_token` text NOT NULL,
	`lease_expires_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
