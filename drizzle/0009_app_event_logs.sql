CREATE TABLE `app_event_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `app_event_limits_expires` ON `app_event_limits` (`expires`);--> statement-breakpoint
CREATE TABLE `app_event_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`event` text NOT NULL,
	`status` integer,
	`code` text,
	`duration_ms` integer,
	`owner_hash` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `app_events_created_id` ON `app_event_logs` (`created`,`id`);