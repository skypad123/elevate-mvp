ALTER TABLE "magic_links" ADD COLUMN "profile_id" uuid;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "profile_id" uuid;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "site_slug" text;--> statement-breakpoint
-- Every profile that is already approved gets a course site, named after it. Two profiles with one
-- name, a name with no usable letters, and a name Elevate keeps for itself get a short piece of the
-- profile's ID after it, so the backfill never fails; Support can change an address afterwards.
WITH named AS (
  SELECT "id", trim(both '-' from left(trim(both '-' from regexp_replace(lower("display_name"), '[^a-z0-9]+', '-', 'g')), 30)) AS "name"
  FROM "profiles" WHERE "status" = 'approved'
), ranked AS (
  SELECT "id", "name", row_number() OVER (PARTITION BY "name" ORDER BY "id") AS "n" FROM named
)
UPDATE "profiles" SET "site_slug" = CASE
  WHEN length(ranked."name") < 3 THEN 'site-' || left(replace(ranked."id"::text, '-', ''), 8)
  WHEN ranked."n" > 1 OR ranked."name" LIKE 'elevate-%' OR ranked."name" IN ('about', 'account', 'accounts', 'admin', 'api', 'app', 'assets', 'auth', 'billing', 'blog', 'cdn', 'certificate', 'certificates', 'classes', 'courses', 'demo', 'dev', 'docs', 'elevate', 'elevateapp', 'email', 'explore', 'files', 'help', 'home', 'learn', 'login', 'mail', 'media', 'news', 'official', 'pay', 'payments', 'preview', 'prod', 'production', 'security', 'signin', 'sites', 'smtp', 'staging', 'static', 'status', 'support', 'teach', 'teacher', 'teachers', 'test', 'uploads', 'verify', 'web', 'www')
    THEN 'site-' || trim(both '-' from left(ranked."name", 22)) || '-' || left(replace(ranked."id"::text, '-', ''), 8)
  ELSE ranked."name"
END
FROM ranked WHERE "profiles"."id" = ranked."id";--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_site_slug_key" UNIQUE("site_slug");--> statement-breakpoint
ALTER TABLE "magic_links" ADD CONSTRAINT "magic_links_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_site_slug_format" CHECK ("site_slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length("site_slug") between 3 and 40);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_approved_has_site" CHECK ("status" <> 'approved' or "site_slug" is not null);