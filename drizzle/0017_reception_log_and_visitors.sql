ALTER TABLE "staff_activity_logs" ALTER COLUMN "staff_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "visitor_logs" ADD COLUMN "kind" text DEFAULT 'visit' NOT NULL;--> statement-breakpoint
ALTER TABLE "visitor_logs" ADD COLUMN "company" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "visitor_logs" ADD COLUMN "phone" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "visitor_logs" ADD COLUMN "to_see" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE POLICY "visitor_logs_member_delete" ON "visitor_logs" AS PERMISSIVE FOR DELETE TO public USING (app_user_is_org_member(organization_id));