CREATE TABLE `account_collections` (
	`account_hash` text PRIMARY KEY NOT NULL,
	`canonical_owner` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_collections_canonical_owner_unique` ON `account_collections` (`canonical_owner`);--> statement-breakpoint
CREATE TABLE `account_members` (
	`browser_owner` text PRIMARY KEY NOT NULL,
	`account_hash` text NOT NULL,
	`canonical_owner` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `account_members_account` ON `account_members` (`account_hash`);--> statement-breakpoint
CREATE INDEX `account_members_canonical` ON `account_members` (`canonical_owner`);