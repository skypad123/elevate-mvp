CREATE TABLE "terms_acceptances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"profile_id" uuid NOT NULL,
	"version" text NOT NULL,
	"user_id" uuid,
	"locale" text,
	"content_hash" text,
	"accepted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "terms_acceptances_profile_id_version_index" ON "terms_acceptances" ("profile_id","version");--> statement-breakpoint
ALTER TABLE "terms_acceptances" ADD CONSTRAINT "terms_acceptances_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "terms_acceptances" ADD CONSTRAINT "terms_acceptances_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
-- The held-payout acceptances made before the organisation terms (ADR 024). Who accepted is kept
-- where it is known; the language and the text's hash were never recorded.
INSERT INTO "terms_acceptances" ("profile_id", "version", "user_id", "accepted_at")
SELECT "id", 'held-payout-' || "class_sales_terms_version", "class_sales_accepted_by", "class_sales_accepted_at"
FROM "profiles"
WHERE "class_sales_accepted_at" IS NOT NULL AND "class_sales_terms_version" IS NOT NULL;
