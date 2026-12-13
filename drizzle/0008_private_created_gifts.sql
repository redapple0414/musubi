CREATE TABLE `private_created_gifts` (
	`owner` text NOT NULL,
	`client_id` text NOT NULL,
	`metadata` text NOT NULL,
	`image` text,
	`audio` text,
	`original_image` text,
	`fingerprint` text NOT NULL,
	`revision` integer NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`deleted` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`owner`, `client_id`)
);
--> statement-breakpoint
CREATE INDEX `private_created_owner_created` ON `private_created_gifts` (`owner`,`created`);