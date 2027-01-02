ALTER TYPE "course_status" ADD VALUE 'archived';--> statement-breakpoint
ALTER TABLE "course_change_sets" ADD COLUMN "details" jsonb DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "course_change_sets" ALTER COLUMN "opened_at_snapshot" SET DEFAULT now();--> statement-breakpoint
-- A live course can no longer be edited, by anyone (ADR 021). A writer's edits that were still
-- waiting for approval are thrown away, as "Discard" did: the courses stay as their learners have them.
DELETE FROM "quizzes" WHERE "change_set_id" IS NOT NULL;--> statement-breakpoint
DELETE FROM "artefacts" WHERE "change_set_id" IS NOT NULL;--> statement-breakpoint
DELETE FROM "lesson_prerequisites" WHERE "change_set_id" IS NOT NULL;--> statement-breakpoint
DELETE FROM "lessons" WHERE "change_set_id" IS NOT NULL;--> statement-breakpoint
UPDATE "course_change_sets" SET "status" = 'discarded', "decided_at" = now() WHERE "status" = 'open';
