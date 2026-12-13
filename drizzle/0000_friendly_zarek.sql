CREATE TABLE `encounters` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`country` text NOT NULL,
	`place` text NOT NULL,
	`likes` text NOT NULL,
	`photo` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `encounters_owner_created` ON `encounters` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `shared_gifts` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`encounter` text,
	`metadata` text NOT NULL,
	`image` text,
	`audio` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `gifts_owner_created` ON `shared_gifts` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `upload_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires` integer NOT NULL
);
