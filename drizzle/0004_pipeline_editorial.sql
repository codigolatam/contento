CREATE TABLE IF NOT EXISTS "document" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"frozen" boolean DEFAULT false NOT NULL,
	"piece_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "piece" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"status" text DEFAULT 'proposal' NOT NULL,
	"topic" text NOT NULL,
	"reader_question" text,
	"angle" text,
	"fields_frozen" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "piece_document" (
	"piece_id" text NOT NULL,
	"document_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "piece_document_piece_id_document_id_pk" PRIMARY KEY("piece_id","document_id")
);
--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN IF NOT EXISTS "piece_id" text;--> statement-breakpoint
ALTER TABLE "document" DROP COLUMN IF EXISTS "link";--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN IF NOT EXISTS "workspace_id" text;--> statement-breakpoint
ALTER TABLE "event" ALTER COLUMN "occurred_at" SET DEFAULT clock_timestamp();--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "personal_workspace_id" text;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'document_workspace_id_organization_id_fk') THEN
    ALTER TABLE "document" ADD CONSTRAINT "document_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'document_piece_id_piece_id_fk') THEN
    ALTER TABLE "document" ADD CONSTRAINT "document_piece_id_piece_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."piece"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'piece_workspace_id_organization_id_fk') THEN
    ALTER TABLE "piece" ADD CONSTRAINT "piece_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'piece_document_piece_id_piece_id_fk') THEN
    ALTER TABLE "piece_document" ADD CONSTRAINT "piece_document_piece_id_piece_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."piece"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'piece_document_document_id_document_id_fk') THEN
    ALTER TABLE "piece_document" ADD CONSTRAINT "piece_document_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."document"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'document_manuscript_requires_piece') THEN
    ALTER TABLE "document" ADD CONSTRAINT "document_manuscript_requires_piece" CHECK ("type" <> 'manuscript' OR "piece_id" IS NOT NULL);
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_workspace_type_idx" ON "document" USING btree ("workspace_id","type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_piece_idx" ON "document" USING btree ("piece_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "document_manuscript_piece_unique" ON "document" USING btree ("piece_id") WHERE type = 'manuscript';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "piece_workspace_status_idx" ON "piece" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "piece_document_document_idx" ON "piece_document" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_workspace_idx" ON "event" USING btree ("workspace_id");--> statement-breakpoint
UPDATE "user" u SET "personal_workspace_id" = m."organization_id"
FROM "member" m
JOIN "organization" o ON o."id" = m."organization_id"
WHERE m."user_id" = u."id"
  AND m."role" = 'owner'
  AND o."personal"
  AND o."slug" = 'personal-' || u."id"
  AND u."personal_workspace_id" IS NULL;--> statement-breakpoint
UPDATE "user" u SET "personal_workspace_id" = sub."oid"
FROM (
  SELECT m."user_id" AS "uid", MIN(m."organization_id") AS "oid"
  FROM "member" m
  JOIN "organization" o ON o."id" = m."organization_id"
  WHERE m."role" = 'owner' AND o."personal"
  GROUP BY m."user_id"
  HAVING COUNT(*) = 1
) sub
WHERE u."id" = sub."uid" AND u."personal_workspace_id" IS NULL;--> statement-breakpoint
UPDATE "event" e SET "workspace_id" = p."workspace_id"
FROM "piece" p
WHERE e."entity_type" = 'piece' AND p."id" = e."entity_id" AND e."workspace_id" IS NULL;--> statement-breakpoint
UPDATE "event" e SET "workspace_id" = d."workspace_id"
FROM "document" d
WHERE e."entity_type" = 'document' AND d."id" = e."entity_id" AND e."workspace_id" IS NULL;--> statement-breakpoint
ALTER TABLE "event" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
--> statement-breakpoint
ALTER TABLE "event" ALTER COLUMN "occurred_at" SET DEFAULT clock_timestamp();--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_personal_workspace_id_organization_id_fk') THEN
    ALTER TABLE "user" ADD CONSTRAINT "user_personal_workspace_id_organization_id_fk" FOREIGN KEY ("personal_workspace_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
