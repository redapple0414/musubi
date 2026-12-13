CREATE TABLE `profile_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_a` text NOT NULL,
	`owner_b` text NOT NULL,
	`place` text DEFAULT '' NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `connections_pair` ON `profile_connections` (`owner_a`,`owner_b`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`owner` text PRIMARY KEY NOT NULL,
	`metadata` text NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `encounters` ADD `wish` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `encounters` ADD `connection_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `encounters_owner_connection` ON `encounters` (`owner`,`connection_id`);--> statement-breakpoint
ALTER TABLE `shared_gifts` ADD `recipient_seed` text;--> statement-breakpoint
ALTER TABLE `shared_gifts` ADD `meeting_place` text;