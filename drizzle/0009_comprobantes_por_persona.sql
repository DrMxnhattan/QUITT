CREATE TABLE "transfer_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"recurring_id" uuid,
	"expense_id" uuid,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "transfer_receipts_one_charge" CHECK (("transfer_receipts"."recurring_id" is null) <> ("transfer_receipts"."expense_id" is null))
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "expense_id" uuid;--> statement-breakpoint
ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_recurring_id_recurring_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_receipts" ADD CONSTRAINT "transfer_receipts_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transfer_receipts_recurring_idx" ON "transfer_receipts" USING btree ("recurring_id","member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transfer_receipts_expense_idx" ON "transfer_receipts" USING btree ("expense_id","member_id");--> statement-breakpoint
CREATE INDEX "transfer_receipts_member_idx" ON "transfer_receipts" USING btree ("member_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_expense_from_idx" ON "payments" USING btree ("expense_id","from_id");--> statement-breakpoint
-- What people had already paid when a charge was made was saved in its same transaction, so at the same instant, for the first charge.
UPDATE "payments" p SET "expense_id" = (
  SELECT e."id" FROM "expenses" e JOIN "expense_shares" s ON s."expense_id" = e."id" AND s."member_id" = p."from_id"
  WHERE e."ledger_id" = p."ledger_id" AND e."payer_id" = p."to_id" AND e."recurring_id" IS NOT NULL AND e."created_at" = p."created_at"
  ORDER BY e."spent_on" LIMIT 1
);
