CREATE TABLE "course_draft_locks" (
	"course_id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"token" uuid NOT NULL,
	"acquired_at" timestamp with time zone NOT NULL,
	"renewed_at" timestamp with time zone NOT NULL,
	"last_saved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "course_draft_locks" ADD CONSTRAINT "course_draft_locks_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "course_draft_locks" ADD CONSTRAINT "course_draft_locks_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;