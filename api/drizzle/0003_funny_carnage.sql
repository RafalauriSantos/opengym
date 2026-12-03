ALTER TABLE "auth_challenges" DROP CONSTRAINT "auth_challenges_tenant_id_id_pk";--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD PRIMARY KEY ("id");--> statement-breakpoint
ALTER TABLE "auth_challenges" ALTER COLUMN "tenant_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD COLUMN "kind" text NOT NULL;--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "auth_challenges" ADD COLUMN "display_name" text;--> statement-breakpoint
ALTER TABLE "passkey_credentials" ADD CONSTRAINT "passkey_credentials_id_unique" UNIQUE("id");