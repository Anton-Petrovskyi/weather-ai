ALTER TABLE `messages` ADD `kind` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `strip_json` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `action_json` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `clarification_json` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `trace_json` text;--> statement-breakpoint
ALTER TABLE `places` ADD `kind` text DEFAULT 'saved' NOT NULL;--> statement-breakpoint
ALTER TABLE `places` ADD `aliases` text DEFAULT '[]' NOT NULL;