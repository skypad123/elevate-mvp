CREATE TABLE "class_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"class_id" uuid NOT NULL,
	"block_id" uuid,
	"media_asset_id" uuid NOT NULL,
	"title" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_joining_details" (
	"class_id" uuid PRIMARY KEY,
	"url" text NOT NULL,
	"note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
CREATE TABLE "class_plan_lessons" (
	"class_id" uuid,
	"lesson_id" uuid,
	"block_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_plan_lessons_pkey" PRIMARY KEY("class_id","lesson_id")
);
--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "class_id" uuid;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "class_name" text;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "class_time_zone" text;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "class_sessions" jsonb;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "emailed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "class_files_class_id_media_asset_id_index" ON "class_files" ("class_id","media_asset_id");--> statement-breakpoint
CREATE INDEX "class_files_class_id_block_id_position_index" ON "class_files" ("class_id","block_id","position");--> statement-breakpoint
CREATE INDEX "class_plan_lessons_block_id_index" ON "class_plan_lessons" ("block_id");--> statement-breakpoint
CREATE INDEX "class_plan_lessons_lesson_id_index" ON "class_plan_lessons" ("lesson_id");--> statement-breakpoint
ALTER TABLE "class_files" ADD CONSTRAINT "class_files_class_id_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_files" ADD CONSTRAINT "class_files_block_id_class_blocks_id_fkey" FOREIGN KEY ("block_id") REFERENCES "class_blocks"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_files" ADD CONSTRAINT "class_files_media_asset_id_media_assets_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "class_files" ADD CONSTRAINT "class_files_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_joining_details" ADD CONSTRAINT "class_joining_details_class_id_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_joining_details" ADD CONSTRAINT "class_joining_details_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_plan_lessons" ADD CONSTRAINT "class_plan_lessons_class_id_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_plan_lessons" ADD CONSTRAINT "class_plan_lessons_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "class_plan_lessons" ADD CONSTRAINT "class_plan_lessons_block_id_class_blocks_id_fkey" FOREIGN KEY ("block_id") REFERENCES "class_blocks"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "class_plan_lessons" ADD CONSTRAINT "class_plan_lessons_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_class_id_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT;