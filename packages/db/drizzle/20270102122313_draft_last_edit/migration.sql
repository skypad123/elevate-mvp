ALTER TABLE "courses" ADD COLUMN "draft_edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "draft_edited_by" uuid;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_draft_edited_by_users_id_fkey" FOREIGN KEY ("draft_edited_by") REFERENCES "users"("id") ON DELETE SET NULL;