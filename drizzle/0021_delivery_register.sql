CREATE TABLE "delivery_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"kind" text NOT NULL,
	"description" text NOT NULL,
	"party" text DEFAULT '' NOT NULL,
	"carrier" text DEFAULT '' NOT NULL,
	"tracking_no" text DEFAULT '' NOT NULL,
	"staff_name" text DEFAULT '' NOT NULL,
	"logged_at" timestamp with time zone NOT NULL,
	"collected_by" text DEFAULT '' NOT NULL,
	"collected_at" timestamp with time zone,
	"logged_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "delivery_logs" ADD CONSTRAINT "delivery_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_logs" ADD CONSTRAINT "delivery_logs_logged_by_user_id_users_id_fk" FOREIGN KEY ("logged_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_logs_org_logged_idx" ON "delivery_logs" USING btree ("organization_id","logged_at");--> statement-breakpoint
CREATE POLICY "delivery_logs_member_select" ON "delivery_logs" AS PERMISSIVE FOR SELECT TO public USING (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "delivery_logs_member_insert" ON "delivery_logs" AS PERMISSIVE FOR INSERT TO public WITH CHECK (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "delivery_logs_member_update" ON "delivery_logs" AS PERMISSIVE FOR UPDATE TO public USING (app_user_is_org_member(organization_id)) WITH CHECK (app_user_is_org_member(organization_id));--> statement-breakpoint
CREATE POLICY "delivery_logs_member_delete" ON "delivery_logs" AS PERMISSIVE FOR DELETE TO public USING (app_user_is_org_member(organization_id));