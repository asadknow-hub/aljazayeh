CREATE TABLE "company_holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"holiday_date" date NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company_holidays" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "staff_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"number" text DEFAULT '' NOT NULL,
	"expires_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "staff_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN "time_in" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN "time_out" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_settings" ADD COLUMN "work_starts_at" text DEFAULT '08:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_settings" ADD COLUMN "late_after_minutes" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "company_holidays" ADD CONSTRAINT "company_holidays_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_documents" ADD CONSTRAINT "staff_documents_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_documents" ADD CONSTRAINT "staff_documents_staff_id_staff_members_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "company_holidays_org_date_uidx" ON "company_holidays" USING btree ("organization_id","holiday_date");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_documents_staff_kind_uidx" ON "staff_documents" USING btree ("staff_id","kind");--> statement-breakpoint
CREATE INDEX "staff_documents_org_expiry_idx" ON "staff_documents" USING btree ("organization_id","expires_on");--> statement-breakpoint
CREATE POLICY "company_holidays_member_select" ON "company_holidays" AS PERMISSIVE FOR SELECT TO public USING (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "company_holidays_member_insert" ON "company_holidays" AS PERMISSIVE FOR INSERT TO public WITH CHECK (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "company_holidays_member_update" ON "company_holidays" AS PERMISSIVE FOR UPDATE TO public USING (app_user_is_org_member(organization_id)) WITH CHECK (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "company_holidays_member_delete" ON "company_holidays" AS PERMISSIVE FOR DELETE TO public USING (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "staff_documents_member_select" ON "staff_documents" AS PERMISSIVE FOR SELECT TO public USING (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "staff_documents_member_insert" ON "staff_documents" AS PERMISSIVE FOR INSERT TO public WITH CHECK (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "staff_documents_member_update" ON "staff_documents" AS PERMISSIVE FOR UPDATE TO public USING (app_user_is_org_member(organization_id)) WITH CHECK (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "staff_documents_member_delete" ON "staff_documents" AS PERMISSIVE FOR DELETE TO public USING (app_user_is_org_member(organization_id));