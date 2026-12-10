ALTER TABLE `messages` ADD `notification_id` text REFERENCES notifications(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `messages` ADD `title` text;
