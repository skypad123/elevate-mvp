ALTER TABLE "payout_accounts" ADD COLUMN "name_mismatch_at" timestamp with time zone;--> statement-breakpoint
-- Support no longer decides who teaches or what is published (ADR 017). What was waiting for a
-- decision moves on here; nothing goes on sale without its teacher pressing Publish.
--
-- A teacher whose application was waiting gets what they applied for: an open profile, at the
-- address they asked for, else one made from the name as the profile_sites migration did. A piece of
-- the profile's ID goes after a name that is taken, kept by Elevate or has no usable letters. An
-- application that Support refused stays closed; its owner can open it from Elevate Teach.
WITH named AS (
  SELECT "id", trim(both '-' from left(trim(both '-' from regexp_replace(lower("display_name"), '[^a-z0-9]+', '-', 'g')), 30)) AS "name"
  FROM "profiles" WHERE "status" = 'applied' AND "site_slug" IS NULL
), ranked AS (
  SELECT "id", "name",
    row_number() OVER (PARTITION BY "name" ORDER BY "id") AS "n",
    EXISTS (SELECT 1 FROM "profiles" "other" WHERE "other"."site_slug" = named."name") AS "taken"
  FROM named
)
UPDATE "profiles" SET "site_slug" = CASE
  WHEN length(ranked."name") < 3 THEN 'site-' || left(replace(ranked."id"::text, '-', ''), 8)
  WHEN ranked."n" > 1 OR ranked."taken" OR ranked."name" LIKE 'elevate-%' OR ranked."name" IN ('about', 'account', 'accounts', 'admin', 'api', 'app', 'assets', 'auth', 'billing', 'blog', 'cdn', 'certificate', 'certificates', 'classes', 'courses', 'demo', 'dev', 'docs', 'elevate', 'elevateapp', 'email', 'explore', 'files', 'help', 'home', 'learn', 'login', 'mail', 'media', 'news', 'official', 'pay', 'payments', 'preview', 'prod', 'production', 'security', 'signin', 'sites', 'smtp', 'staging', 'static', 'status', 'support', 'teach', 'teacher', 'teachers', 'test', 'uploads', 'verify', 'web', 'www')
    THEN 'site-' || trim(both '-' from left(ranked."name", 22)) || '-' || left(replace(ranked."id"::text, '-', ''), 8)
  ELSE ranked."name"
END
FROM ranked WHERE "profiles"."id" = ranked."id";--> statement-breakpoint
UPDATE "profiles" SET "status" = 'approved' WHERE "status" = 'applied';--> statement-breakpoint
-- A course that was waiting, or was sent back, is its teacher's draft again.
UPDATE "courses" SET "status" = 'draft' WHERE "status" IN ('pending_review', 'rejected');--> statement-breakpoint
-- The legal-name check no longer comes before a company is paid, but a recorded mismatch still stops
-- it. Until now a mismatch was only in the audit log.
UPDATE "payout_accounts" SET "name_mismatch_at" = "last"."created_at"
FROM (
  SELECT DISTINCT ON ("entity_id") "entity_id", "created_at", "metadata"
  FROM "audit_log" WHERE "action" = 'payout_account.name_check' ORDER BY "entity_id", "created_at" DESC
) AS "last"
WHERE "last"."entity_id" = "payout_accounts"."id"::text
  AND "last"."metadata"->>'match' = 'false'
  AND "payout_accounts"."name_verified_at" IS NULL;--> statement-breakpoint
UPDATE "payout_accounts" SET "status" = 'active', "activated_at" = coalesce("activated_at", now())
WHERE "business_type" = 'company' AND "charges_enabled" AND "name_mismatch_at" IS NULL AND "status" = 'onboarding';
