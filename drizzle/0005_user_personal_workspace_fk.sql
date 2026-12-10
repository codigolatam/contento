ALTER TABLE "event" ALTER COLUMN "occurred_at" SET DEFAULT clock_timestamp();--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_personal_workspace_id_organization_id_fk') THEN
    ALTER TABLE "user" ADD CONSTRAINT "user_personal_workspace_id_organization_id_fk" FOREIGN KEY ("personal_workspace_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;