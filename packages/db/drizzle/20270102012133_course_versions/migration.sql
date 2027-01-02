ALTER TYPE "course_status" ADD VALUE 'replaced';--> statement-breakpoint
CREATE TABLE "course_releases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" uuid NOT NULL,
	"major" integer NOT NULL,
	"minor" integer NOT NULL,
	"note" text,
	"published_by" uuid,
	"published_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "version_group_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "major" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD COLUMN "quiz_json" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "course_releases_one_of_each_minor" ON "course_releases" ("course_id","minor");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_one_of_each_major" ON "courses" ("version_group_id","major");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_one_live_per_group" ON "courses" ("version_group_id") WHERE "status" = 'live';--> statement-breakpoint
CREATE UNIQUE INDEX "courses_one_unpublished_per_group" ON "courses" ("version_group_id") WHERE "published_at" is null;--> statement-breakpoint
ALTER TABLE "course_releases" ADD CONSTRAINT "course_releases_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "course_releases" ADD CONSTRAINT "course_releases_published_by_users_id_fkey" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
-- Every course that was ever published starts at version 1.0 (ADR 023).
INSERT INTO "course_releases" ("course_id", "major", "minor", "published_at")
	SELECT "id", "major", "minor", "published_at" FROM "courses" WHERE "published_at" IS NOT NULL;
