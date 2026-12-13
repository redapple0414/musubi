CREATE TABLE `received_gifts` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`source` text NOT NULL,
	`metadata` text NOT NULL,
	`image` text,
	`audio` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `received_owner_created` ON `received_gifts` (`owner`,`created`);--> statement-breakpoint
CREATE UNIQUE INDEX `received_owner_source` ON `received_gifts` (`owner`,`source`);