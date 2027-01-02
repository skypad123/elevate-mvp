-- A class stands on its own (ADR 027): what it had from its one course is copied to it, and that
-- course becomes its one link.
CREATE TABLE "class_courses" (
	"class_id" uuid,
	"course_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_courses_pkey" PRIMARY KEY("class_id","course_id")
);
--> statement-breakpoint
INSERT INTO "class_courses" ("class_id", "course_id", "added_by", "created_at")
	SELECT "id", "course_id", "created_by", "created_at" FROM "classes";--> statement-breakpoint
ALTER TABLE "classes" DROP CONSTRAINT "classes_course_id_courses_id_fkey";--> statement-breakpoint
ALTER TABLE "class_blocks" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "class_blocks" ADD COLUMN "duration_minutes" integer;--> statement-breakpoint
UPDATE "class_blocks" SET "duration_minutes" =
	greatest(1, round(extract(epoch from "ends_at" - "starts_at") / 60))::int;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "thumbnail_media_id" uuid;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "price_cents" integer;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "on_hold_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "on_hold_by" uuid;--> statement-breakpoint
UPDATE "classes" SET
	"description" = "courses"."summary",
	"category" = "courses"."category",
	"thumbnail_media_id" = "courses"."thumbnail_media_id",
	"price_cents" = "courses"."price_cents"
	FROM "courses" WHERE "courses"."id" = "classes"."course_id";--> statement-breakpoint
ALTER TABLE "classes" ALTER COLUMN "category" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "classes" ALTER COLUMN "price_cents" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "classes" DROP COLUMN "course_id";--> statement-breakpoint
ALTER TABLE "enrollments" ALTER COLUMN "course_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "course_id" DROP NOT NULL;--> statement-breakpoint
-- A seat and its payment are for the class alone. The course they were for is the class's link.
UPDATE "enrollments" SET "course_id" = NULL WHERE "class_id" IS NOT NULL;--> statement-breakpoint
UPDATE "payments" SET "course_id" = NULL WHERE "class_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "class_blocks" ALTER COLUMN "starts_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "class_blocks" ALTER COLUMN "ends_at" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "class_courses_course_id_index" ON "class_courses" ("course_id");--> statement-breakpoint
ALTER TABLE "class_courses" ADD CONSTRAINT "class_courses_class_id_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_courses" ADD CONSTRAINT "class_courses_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "class_courses" ADD CONSTRAINT "class_courses_added_by_users_id_fkey" FOREIGN KEY ("added_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_thumbnail_media_id_media_assets_id_fkey" FOREIGN KEY ("thumbnail_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_on_hold_by_users_id_fkey" FOREIGN KEY ("on_hold_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_blocks" ADD CONSTRAINT "class_blocks_both_times_or_neither" CHECK (("starts_at" is null) = ("ends_at" is null));--> statement-breakpoint
ALTER TABLE "class_blocks" ADD CONSTRAINT "class_blocks_duration_positive" CHECK ("duration_minutes" > 0);--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_price_cents_non_negative" CHECK ("price_cents" >= 0);--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_course_or_class" CHECK (("course_id" is null) <> ("class_id" is null));--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_course_or_class" CHECK (("course_id" is null) <> ("class_id" is null));
