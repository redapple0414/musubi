CREATE TABLE `gift_claims` (
	`source` text PRIMARY KEY NOT NULL,
	`recipient_owner` text NOT NULL,
	`created` integer NOT NULL
);
