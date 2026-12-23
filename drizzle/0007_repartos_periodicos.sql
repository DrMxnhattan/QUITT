ALTER TABLE "recurring" ADD COLUMN "split" text DEFAULT 'equal' NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_members" ADD COLUMN "value" bigint;