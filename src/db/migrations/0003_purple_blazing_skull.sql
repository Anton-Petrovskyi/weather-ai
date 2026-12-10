ALTER TABLE `notifications` ADD `activity_id` text REFERENCES activities(id);--> statement-breakpoint
ALTER TABLE `notifications` ADD `title` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` ADD `risk` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` ADD `rain_starts_at` text;--> statement-breakpoint
ALTER TABLE `routines` ADD `name` text;--> statement-breakpoint
ALTER TABLE `user_activity_settings` ADD `warn_at` real;--> statement-breakpoint
ALTER TABLE `user_activity_settings` ADD `not_needed_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `user_activity_settings` ADD `warn_at_changed_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_notification_id_unique` ON `feedback` (`notification_id`);