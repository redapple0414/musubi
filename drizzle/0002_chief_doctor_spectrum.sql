CREATE TABLE `app_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`generation_limit` integer NOT NULL,
	`quota_period` text NOT NULL,
	`measured_from` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_visitors` (
	`id` text PRIMARY KEY NOT NULL,
	`first_seen` integer NOT NULL,
	`last_seen` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`category` text NOT NULL,
	`rating` integer,
	`message` text NOT NULL,
	`locale` text NOT NULL,
	`gift_type` text,
	`source` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `feedback_created` ON `feedback` (`created`);--> statement-breakpoint
CREATE TABLE `generation_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`visitor` text NOT NULL,
	`gift_type` text NOT NULL,
	`day` integer NOT NULL,
	`status` text NOT NULL,
	`started` integer NOT NULL,
	`lease_until` integer NOT NULL,
	`finished` integer
);
--> statement-breakpoint
CREATE INDEX `generation_visitor_day_status` ON `generation_runs` (`visitor`,`day`,`status`,`lease_until`);--> statement-breakpoint
CREATE INDEX `generation_status_finished` ON `generation_runs` (`status`,`finished`);