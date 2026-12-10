CREATE TABLE `activity_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`activity_key` text NOT NULL,
	`start_place_id` text,
	`end_place_id` text,
	`target_time` text NOT NULL,
	`weekday` text NOT NULL,
	`local_date` text NOT NULL,
	`offered` integer DEFAULT false NOT NULL,
	`asked_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`start_place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`end_place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `routine_offer_dismissals` (
	`user_id` text NOT NULL,
	`activity_key` text NOT NULL,
	`kind` text NOT NULL,
	`until` integer,
	PRIMARY KEY(`user_id`, `activity_key`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
