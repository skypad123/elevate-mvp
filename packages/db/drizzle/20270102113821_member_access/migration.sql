CREATE TABLE "member_classes" (
	"profile_id" uuid,
	"user_id" uuid,
	"class_id" uuid,
	CONSTRAINT "member_classes_pkey" PRIMARY KEY("profile_id","user_id","class_id")
);
--> statement-breakpoint
CREATE TABLE "member_courses" (
	"profile_id" uuid,
	"user_id" uuid,
	"version_group_id" uuid,
	CONSTRAINT "member_courses_pkey" PRIMARY KEY("profile_id","user_id","version_group_id")
);
--> statement-breakpoint
ALTER TABLE "profile_invitations" ADD COLUMN "access" jsonb DEFAULT '{"allCourses":false,"allClasses":false,"courseGroupIds":[],"classIds":[]}' NOT NULL;--> statement-breakpoint
ALTER TABLE "profile_memberships" ADD COLUMN "all_courses" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profile_memberships" ADD COLUMN "all_classes" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profile_invitations" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "profile_memberships" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
-- Nobody loses a course or a class: a manager becomes an admin and a writer a standard member, each
-- with every course, and the admin with every class, until the owner chooses (ADR 029).
UPDATE "profile_memberships" SET "role" = CASE "role" WHEN 'manager' THEN 'admin' ELSE 'member' END, "all_courses" = true, "all_classes" = ("role" = 'manager');--> statement-breakpoint
UPDATE "profile_invitations" SET "role" = CASE "role" WHEN 'manager' THEN 'admin' ELSE 'member' END, "access" = jsonb_build_object('allCourses', true, 'allClasses', "role" = 'manager', 'courseGroupIds', '[]'::jsonb, 'classIds', '[]'::jsonb);--> statement-breakpoint
DROP TYPE "membership_role";--> statement-breakpoint
CREATE TYPE "membership_role" AS ENUM('superadmin', 'admin', 'member');--> statement-breakpoint
ALTER TABLE "profile_invitations" ALTER COLUMN "role" SET DATA TYPE "membership_role" USING "role"::"membership_role";--> statement-breakpoint
ALTER TABLE "profile_memberships" ALTER COLUMN "role" SET DATA TYPE "membership_role" USING "role"::"membership_role";--> statement-breakpoint
CREATE INDEX "member_classes_class_id_index" ON "member_classes" ("class_id");--> statement-breakpoint
CREATE INDEX "member_courses_version_group_id_index" ON "member_courses" ("version_group_id");--> statement-breakpoint
ALTER TABLE "member_classes" ADD CONSTRAINT "member_classes_class_id_classes_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "member_classes" ADD CONSTRAINT "member_classes_membership_fkey" FOREIGN KEY ("profile_id","user_id") REFERENCES "profile_memberships"("profile_id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "member_courses" ADD CONSTRAINT "member_courses_membership_fkey" FOREIGN KEY ("profile_id","user_id") REFERENCES "profile_memberships"("profile_id","user_id") ON DELETE CASCADE;