CREATE TABLE "rakoi_account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "rakoi_session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "rakoi_user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "rakoi_user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "rakoi_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_billing_period" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"period_start" timestamp NOT NULL,
	"period_end" timestamp NOT NULL,
	"total_amount" integer NOT NULL,
	"expense_id" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_category" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"color" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_exchange_rate" (
	"id" text PRIMARY KEY NOT NULL,
	"base_currency" text NOT NULL,
	"quote_currency" text NOT NULL,
	"rate" numeric(18, 8) NOT NULL,
	"rate_date" date NOT NULL,
	"fetched_at" timestamp NOT NULL,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_expense_payer" (
	"id" text PRIMARY KEY NOT NULL,
	"expense_id" text NOT NULL,
	"member_id" text NOT NULL,
	"amount" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_expense_split" (
	"id" text PRIMARY KEY NOT NULL,
	"expense_id" text NOT NULL,
	"member_id" text NOT NULL,
	"amount" integer NOT NULL,
	"extra_amount" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_expense" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"description" text NOT NULL,
	"amount" integer NOT NULL,
	"currency_code" text DEFAULT 'PEN' NOT NULL,
	"image_url" text,
	"split_type" text DEFAULT 'even' NOT NULL,
	"created_by_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"is_auto_generated" boolean DEFAULT false NOT NULL,
	"billing_period_id" text,
	"category_id" text
);
--> statement-breakpoint
CREATE TABLE "rakoi_friendship" (
	"id" text PRIMARY KEY NOT NULL,
	"requester_id" text NOT NULL,
	"addressee_id" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_group_invite" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"code" text NOT NULL,
	"created_by" text NOT NULL,
	"max_uses" integer,
	"use_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp,
	"deactivated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_group_member" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"user_id" text,
	"display_name" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"nickname" text,
	"is_offline" boolean DEFAULT false NOT NULL,
	"invited_by" text,
	"claimed_at" timestamp,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	"left_at" timestamp,
	"pinned_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rakoi_group" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"currency_code" text DEFAULT 'PEN' NOT NULL,
	"base_currency" text DEFAULT 'PEN' NOT NULL,
	"created_by_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"type" text DEFAULT 'standard' NOT NULL,
	"category" text DEFAULT 'other' NOT NULL,
	"pinned_at" timestamp,
	"important_at" timestamp,
	"archived_at" timestamp,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rakoi_settlement" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"debtor_id" text NOT NULL,
	"creditor_id" text NOT NULL,
	"original_amount" integer NOT NULL,
	"remaining_amount" integer NOT NULL,
	"overpayment_amount" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"from_currency" text,
	"to_currency" text,
	"rate" numeric(18, 8),
	"rate_source" text,
	"billing_period_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rakoi_payment" (
	"id" text PRIMARY KEY NOT NULL,
	"settlement_id" text NOT NULL,
	"amount" integer NOT NULL,
	"method" text NOT NULL,
	"status" text DEFAULT 'payment_submitted' NOT NULL,
	"submitted_by" text NOT NULL,
	"note" text,
	"dispute_reason" text,
	"submitted_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	"disputed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rakoi_notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"data" text,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_share_summary" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"created_by" text NOT NULL,
	"slug" text NOT NULL,
	"snapshot" text NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp,
	"deactivated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_recurring_config" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text NOT NULL,
	"name" text NOT NULL,
	"amount" integer NOT NULL,
	"frequency" text NOT NULL,
	"billing_day" integer NOT NULL,
	"split_mode" text DEFAULT 'equal' NOT NULL,
	"custom_splits" text,
	"payer_id" text NOT NULL,
	"member_ids" text,
	"start_date" timestamp NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rakoi_ledger_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'PEN' NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"date" timestamp NOT NULL,
	"receipt_url" text,
	"note" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_id" text,
	"sync_status" text DEFAULT 'detached' NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"confirmed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rakoi_recurring_bill" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'PEN' NOT NULL,
	"category" text DEFAULT 'services' NOT NULL,
	"type" text DEFAULT 'expense' NOT NULL,
	"due_day_of_month" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "rakoi_recurring_bill_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"recurring_bill_id" text NOT NULL,
	"user_id" text NOT NULL,
	"month" text NOT NULL,
	"due_date" timestamp NOT NULL,
	"paid_at" timestamp,
	"ledger_entry_id" text,
	"amount_override" integer,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "rakoi_account" ADD CONSTRAINT "rakoi_account_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_session" ADD CONSTRAINT "rakoi_session_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_billing_period" ADD CONSTRAINT "rakoi_billing_period_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_billing_period" ADD CONSTRAINT "rakoi_billing_period_expense_id_rakoi_expense_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."rakoi_expense"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_category" ADD CONSTRAINT "rakoi_category_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_expense_payer" ADD CONSTRAINT "rakoi_expense_payer_expense_id_rakoi_expense_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."rakoi_expense"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_expense_payer" ADD CONSTRAINT "rakoi_expense_payer_member_id_rakoi_group_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."rakoi_group_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_expense_split" ADD CONSTRAINT "rakoi_expense_split_expense_id_rakoi_expense_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."rakoi_expense"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_expense_split" ADD CONSTRAINT "rakoi_expense_split_member_id_rakoi_group_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."rakoi_group_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_expense" ADD CONSTRAINT "rakoi_expense_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_expense" ADD CONSTRAINT "rakoi_expense_created_by_id_rakoi_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."rakoi_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_friendship" ADD CONSTRAINT "rakoi_friendship_requester_id_rakoi_user_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_friendship" ADD CONSTRAINT "rakoi_friendship_addressee_id_rakoi_user_id_fk" FOREIGN KEY ("addressee_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_group_invite" ADD CONSTRAINT "rakoi_group_invite_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_group_invite" ADD CONSTRAINT "rakoi_group_invite_created_by_rakoi_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."rakoi_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_group_member" ADD CONSTRAINT "rakoi_group_member_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_group_member" ADD CONSTRAINT "rakoi_group_member_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_group_member" ADD CONSTRAINT "rakoi_group_member_invited_by_rakoi_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."rakoi_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_group" ADD CONSTRAINT "rakoi_group_created_by_id_rakoi_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_settlement" ADD CONSTRAINT "rakoi_settlement_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_settlement" ADD CONSTRAINT "rakoi_settlement_debtor_id_rakoi_group_member_id_fk" FOREIGN KEY ("debtor_id") REFERENCES "public"."rakoi_group_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_settlement" ADD CONSTRAINT "rakoi_settlement_creditor_id_rakoi_group_member_id_fk" FOREIGN KEY ("creditor_id") REFERENCES "public"."rakoi_group_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_payment" ADD CONSTRAINT "rakoi_payment_settlement_id_rakoi_settlement_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."rakoi_settlement"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_payment" ADD CONSTRAINT "rakoi_payment_submitted_by_rakoi_group_member_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."rakoi_group_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_notification" ADD CONSTRAINT "rakoi_notification_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_share_summary" ADD CONSTRAINT "rakoi_share_summary_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_share_summary" ADD CONSTRAINT "rakoi_share_summary_created_by_rakoi_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."rakoi_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_recurring_config" ADD CONSTRAINT "rakoi_recurring_config_group_id_rakoi_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."rakoi_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_recurring_config" ADD CONSTRAINT "rakoi_recurring_config_payer_id_rakoi_group_member_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."rakoi_group_member"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_ledger_entry" ADD CONSTRAINT "rakoi_ledger_entry_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_recurring_bill" ADD CONSTRAINT "rakoi_recurring_bill_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_recurring_bill_entry" ADD CONSTRAINT "rakoi_recurring_bill_entry_recurring_bill_id_rakoi_recurring_bill_id_fk" FOREIGN KEY ("recurring_bill_id") REFERENCES "public"."rakoi_recurring_bill"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_recurring_bill_entry" ADD CONSTRAINT "rakoi_recurring_bill_entry_user_id_rakoi_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."rakoi_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rakoi_recurring_bill_entry" ADD CONSTRAINT "rakoi_recurring_bill_entry_ledger_entry_id_rakoi_ledger_entry_id_fk" FOREIGN KEY ("ledger_entry_id") REFERENCES "public"."rakoi_ledger_entry"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "rakoi_account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "rakoi_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "rakoi_verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "billingPeriod_groupId_idx" ON "rakoi_billing_period" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "billingPeriod_status_idx" ON "rakoi_billing_period" USING btree ("status");--> statement-breakpoint
CREATE INDEX "category_userId_idx" ON "rakoi_category" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exchangeRate_pair_date_uq" ON "rakoi_exchange_rate" USING btree ("base_currency","quote_currency","rate_date");--> statement-breakpoint
CREATE INDEX "exchangeRate_lookup_idx" ON "rakoi_exchange_rate" USING btree ("quote_currency","rate_date");--> statement-breakpoint
CREATE INDEX "expensePayer_expenseId_idx" ON "rakoi_expense_payer" USING btree ("expense_id");--> statement-breakpoint
CREATE UNIQUE INDEX "expensePayer_expenseId_memberId_idx" ON "rakoi_expense_payer" USING btree ("expense_id","member_id");--> statement-breakpoint
CREATE INDEX "expenseSplit_expenseId_idx" ON "rakoi_expense_split" USING btree ("expense_id");--> statement-breakpoint
CREATE UNIQUE INDEX "expenseSplit_expenseId_memberId_idx" ON "rakoi_expense_split" USING btree ("expense_id","member_id");--> statement-breakpoint
CREATE INDEX "expense_groupId_idx" ON "rakoi_expense" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "expense_createdById_idx" ON "rakoi_expense" USING btree ("created_by_id");--> statement-breakpoint
CREATE INDEX "expense_createdAt_idx" ON "rakoi_expense" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "friendship_requester_addressee_idx" ON "rakoi_friendship" USING btree ("requester_id","addressee_id");--> statement-breakpoint
CREATE INDEX "friendship_requesterId_status_idx" ON "rakoi_friendship" USING btree ("requester_id","status");--> statement-breakpoint
CREATE INDEX "friendship_addresseeId_status_idx" ON "rakoi_friendship" USING btree ("addressee_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "groupInvite_code_idx" ON "rakoi_group_invite" USING btree ("code");--> statement-breakpoint
CREATE INDEX "groupInvite_groupId_idx" ON "rakoi_group_invite" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "groupMember_groupId_userId_idx" ON "rakoi_group_member" USING btree ("group_id","user_id");--> statement-breakpoint
CREATE INDEX "groupMember_groupId_idx" ON "rakoi_group_member" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "groupMember_userId_idx" ON "rakoi_group_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "group_createdById_idx" ON "rakoi_group" USING btree ("created_by_id");--> statement-breakpoint
CREATE INDEX "settlement_groupId_idx" ON "rakoi_settlement" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "settlement_debtorId_idx" ON "rakoi_settlement" USING btree ("debtor_id");--> statement-breakpoint
CREATE INDEX "settlement_creditorId_idx" ON "rakoi_settlement" USING btree ("creditor_id");--> statement-breakpoint
CREATE INDEX "payment_settlementId_idx" ON "rakoi_payment" USING btree ("settlement_id");--> statement-breakpoint
CREATE INDEX "payment_submittedBy_idx" ON "rakoi_payment" USING btree ("submitted_by");--> statement-breakpoint
CREATE INDEX "payment_status_idx" ON "rakoi_payment" USING btree ("status");--> statement-breakpoint
CREATE INDEX "notification_userId_isRead_idx" ON "rakoi_notification" USING btree ("user_id","is_read");--> statement-breakpoint
CREATE UNIQUE INDEX "shareSummary_slug_idx" ON "rakoi_share_summary" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "shareSummary_groupId_idx" ON "rakoi_share_summary" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "recurringConfig_groupId_idx" ON "rakoi_recurring_config" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "recurringConfig_payerId_idx" ON "rakoi_recurring_config" USING btree ("payer_id");--> statement-breakpoint
CREATE INDEX "ledgerEntry_userId_idx" ON "rakoi_ledger_entry" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ledgerEntry_sourceId_idx" ON "rakoi_ledger_entry" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "ledgerEntry_date_idx" ON "rakoi_ledger_entry" USING btree ("date");--> statement-breakpoint
CREATE INDEX "ledgerEntry_userId_status_idx" ON "rakoi_ledger_entry" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "recurringBill_userId_idx" ON "rakoi_recurring_bill" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "recurringBill_userId_active_idx" ON "rakoi_recurring_bill" USING btree ("user_id","active");--> statement-breakpoint
CREATE INDEX "recurringBillEntry_userId_idx" ON "rakoi_recurring_bill_entry" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "recurringBillEntry_userId_month_idx" ON "rakoi_recurring_bill_entry" USING btree ("user_id","month");--> statement-breakpoint
CREATE UNIQUE INDEX "recurringBillEntry_billId_month_uniq" ON "rakoi_recurring_bill_entry" USING btree ("recurring_bill_id","month");