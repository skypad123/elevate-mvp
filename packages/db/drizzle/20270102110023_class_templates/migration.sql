CREATE TABLE "class_template_courses" (
	"template_id" uuid,
	"course_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "class_template_courses_pkey" PRIMARY KEY("template_id","course_id")
);
--> statement-breakpoint
CREATE TABLE "class_template_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"template_id" uuid NOT NULL,
	"session_id" uuid,
	"media_asset_id" uuid NOT NULL,
	"title" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_template_lessons" (
	"template_id" uuid,
	"lesson_id" uuid,
	"session_id" uuid,
	CONSTRAINT "class_template_lessons_pkey" PRIMARY KEY("template_id","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "class_template_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"template_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text,
	"duration_minutes" integer,
	CONSTRAINT "class_template_sessions_duration_positive" CHECK ("duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "class_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"profile_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" text NOT NULL,
	"thumbnail_media_id" uuid,
	"price_cents" integer NOT NULL,
	"seats" integer NOT NULL,
	"delivery" "class_delivery" NOT NULL,
	"venue_address" text,
	"instructor_user_id" uuid,
	"missing_lessons" jsonb DEFAULT '[]' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_templates_price_cents_non_negative" CHECK ("price_cents" >= 0)
);
--> statement-breakpoint
DROP VIEW "live_lessons";--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "origin_id" uuid;--> statement-breakpoint
CREATE INDEX "class_template_courses_course_id_index" ON "class_template_courses" ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "class_template_files_template_id_media_asset_id_index" ON "class_template_files" ("template_id","media_asset_id");--> statement-breakpoint
CREATE INDEX "class_template_files_media_asset_id_index" ON "class_template_files" ("media_asset_id");--> statement-breakpoint
CREATE INDEX "class_template_lessons_session_id_index" ON "class_template_lessons" ("session_id");--> statement-breakpoint
CREATE INDEX "class_template_lessons_lesson_id_index" ON "class_template_lessons" ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "class_template_sessions_template_id_position_index" ON "class_template_sessions" ("template_id","position");--> statement-breakpoint
CREATE INDEX "class_templates_profile_id_index" ON "class_templates" ("profile_id");--> statement-breakpoint
CREATE INDEX "classes_template_id_index" ON "classes" ("template_id");--> statement-breakpoint
CREATE INDEX "lessons_origin_id_index" ON "lessons" ("origin_id");--> statement-breakpoint
ALTER TABLE "class_template_courses" ADD CONSTRAINT "class_template_courses_template_id_class_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "class_templates"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_template_courses" ADD CONSTRAINT "class_template_courses_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "class_template_files" ADD CONSTRAINT "class_template_files_template_id_class_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "class_templates"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_template_files" ADD CONSTRAINT "class_template_files_session_id_class_template_sessions_id_fkey" FOREIGN KEY ("session_id") REFERENCES "class_template_sessions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_template_files" ADD CONSTRAINT "class_template_files_media_asset_id_media_assets_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "class_template_lessons" ADD CONSTRAINT "class_template_lessons_template_id_class_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "class_templates"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_template_lessons" ADD CONSTRAINT "class_template_lessons_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_template_lessons" ADD CONSTRAINT "class_template_lessons_84oC9fBFDWIq_fkey" FOREIGN KEY ("session_id") REFERENCES "class_template_sessions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_template_sessions" ADD CONSTRAINT "class_template_sessions_template_id_class_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "class_templates"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_templates" ADD CONSTRAINT "class_templates_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_templates" ADD CONSTRAINT "class_templates_thumbnail_media_id_media_assets_id_fkey" FOREIGN KEY ("thumbnail_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_templates" ADD CONSTRAINT "class_templates_instructor_user_id_users_id_fkey" FOREIGN KEY ("instructor_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_templates" ADD CONSTRAINT "class_templates_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_template_id_class_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "class_templates"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_origin_id_lessons_id_fkey" FOREIGN KEY ("origin_id") REFERENCES "lessons"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE VIEW "live_lessons" AS (select "id", "course_id", "title", "summary", "position", "origin_id", "change_set_id", "source_id", "removed", "copied_from_live", "created_at", "updated_at" from "lessons" where ("lessons"."change_set_id" is null));