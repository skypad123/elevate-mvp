ALTER TABLE "course_releases" ADD COLUMN "changes" jsonb;--> statement-breakpoint
DROP INDEX "courses_one_live_per_group";--> statement-breakpoint
-- A published course that was off sale was a draft until now, and is on hold from here (ADR 025).
-- Postgres cannot use a value in the transaction that adds it to a type, and every pending migration
-- runs in one transaction, so the type is made again with the value in it.
ALTER TABLE "courses" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TYPE "course_status" RENAME TO "course_status_before";--> statement-breakpoint
CREATE TYPE "course_status" AS ENUM('draft', 'pending_review', 'live', 'on_hold', 'rejected', 'archived', 'replaced');--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "status" SET DATA TYPE "course_status" USING (
	CASE WHEN "status"::text = 'draft' AND "published_at" IS NOT NULL THEN 'on_hold' ELSE "status"::text END
)::"course_status";--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "status" SET DEFAULT 'draft';--> statement-breakpoint
DROP TYPE "course_status_before";--> statement-breakpoint
CREATE UNIQUE INDEX "courses_one_current_per_group" ON "courses" ("version_group_id") WHERE "published_at" is not null and "status" <> 'replaced';
