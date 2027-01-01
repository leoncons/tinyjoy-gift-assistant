CREATE TABLE `api_cache` (
	`kind` text NOT NULL,
	`key` text NOT NULL,
	`payload` text NOT NULL,
	`fetched_at` integer NOT NULL,
	PRIMARY KEY(`kind`, `key`)
);
--> statement-breakpoint
CREATE INDEX `api_cache_fetched_at` ON `api_cache` (`fetched_at`);--> statement-breakpoint
CREATE TABLE `saved_deals` (
	`id` text PRIMARY KEY NOT NULL,
	`property` text NOT NULL,
	`scenario` text NOT NULL,
	`hold_plan` text NOT NULL,
	`saved_at` integer NOT NULL
);
