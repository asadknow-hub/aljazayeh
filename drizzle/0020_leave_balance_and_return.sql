ALTER TABLE "organization_settings" ADD COLUMN "annual_leave_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_members" ADD COLUMN "leave_opening_balance" numeric(6, 1) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_members" ADD COLUMN "leave_opening_date" date;--> statement-breakpoint
ALTER TABLE "vacation_requests" ADD COLUMN "returned_on" date;--> statement-breakpoint
ALTER TABLE "vacation_requests" ADD COLUMN "return_note" text DEFAULT '' NOT NULL;