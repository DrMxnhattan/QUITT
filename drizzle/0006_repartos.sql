ALTER TABLE "expense_shares" ADD COLUMN "parts" integer;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "split" text DEFAULT 'equal' NOT NULL;