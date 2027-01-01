CREATE TYPE "billing_interval" AS ENUM('monthly', 'yearly');--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"description" text,
	"profile_id" uuid,
	"is_default" boolean DEFAULT false NOT NULL,
	"monthly_price_cents" integer,
	"yearly_price_cents" integer,
	"seats" integer,
	"storage_bytes" bigint,
	"publish_at" timestamp with time zone,
	"discontinue_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_prices_not_negative" CHECK ("monthly_price_cents" >= 0 and "yearly_price_cents" >= 0),
	CONSTRAINT "plans_limits_positive" CHECK ("seats" >= 1 and "storage_bytes" >= 1),
	CONSTRAINT "plans_discontinued_after_published" CHECK ("discontinue_at" is null or ("publish_at" is not null and "discontinue_at" >= "publish_at")),
	CONSTRAINT "plans_default_is_open" CHECK (not "is_default" or ("profile_id" is null and "publish_at" is not null and "discontinue_at" is null))
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"profile_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"billing_interval" "billing_interval",
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_by" uuid,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "profiles" DROP CONSTRAINT "profiles_corporate_has_legal_entity";--> statement-breakpoint
DROP INDEX "profiles_one_personal_per_owner";--> statement-breakpoint
ALTER TABLE "profiles" ALTER COLUMN "type" SET DEFAULT 'personal'::"profile_type";--> statement-breakpoint
CREATE UNIQUE INDEX "plans_one_default" ON "plans" ("is_default") WHERE "is_default";--> statement-breakpoint
CREATE INDEX "plans_profile_id_index" ON "plans" ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_one_current" ON "subscriptions" ("profile_id") WHERE "ended_at" is null;--> statement-breakpoint
CREATE INDEX "subscriptions_profile_id_started_at_index" ON "subscriptions" ("profile_id","started_at");--> statement-breakpoint
CREATE INDEX "subscriptions_plan_id_index" ON "subscriptions" ("plan_id");--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_profile_id_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_plans_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_started_by_users_id_fkey" FOREIGN KEY ("started_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
-- During the alpha every organisation is on the founder plan (ADR 018): the ones there are now, and
-- each new one, because it is the default. Its prices, seats and storage are empty until someone sets
-- them in Support, which means no price set and no limit.
INSERT INTO "plans" ("name", "description", "is_default", "publish_at")
VALUES ('Founder', 'The plan every organisation is on during the alpha.', true, now());--> statement-breakpoint
INSERT INTO "subscriptions" ("profile_id", "plan_id")
SELECT "profiles"."id", "plans"."id" FROM "profiles" CROSS JOIN "plans" WHERE "plans"."is_default";
