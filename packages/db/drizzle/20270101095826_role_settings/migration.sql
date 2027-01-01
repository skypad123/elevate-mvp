ALTER TABLE "users" ADD COLUMN "student_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "teaching_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "preferences" jsonb DEFAULT '{}' NOT NULL;