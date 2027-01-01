ALTER TABLE "users" ADD COLUMN "support_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "support_avatar_url" text;--> statement-breakpoint
-- Until now staff went by their one name and picture. Support keeps its own from here on (ADR 020), so
-- each starts from what it was.
UPDATE "users" SET "support_name" = "name", "support_avatar_url" = "avatar_url"
WHERE EXISTS (SELECT 1 FROM "user_roles" WHERE "user_roles"."user_id" = "users"."id");
