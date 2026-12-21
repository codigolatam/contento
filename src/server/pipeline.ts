import type { Context, Hono } from "hono";
import { actorLabel, actorMiddleware, type Actor, type ActorEnv } from "./actor";
import type { createAuth } from "./auth";
import type { createDatabase } from "./database";
import {
  HttpError,
  approvePiece,
  createDocument,
  createPiece,
  deleteDocument,
  getPiece,
  pieceTrace,
  linkDocument,
  listDocuments,
  listPieces,
  lockDocumentPieces,
  lockResource,
  lockPiece,
  unlinkDocument,
  updatePieceFields,
  type PieceFields,
} from "./pieces";

type Database = ReturnType<typeof createDatabase>;
type Db = Database["db"];
type Auth = ReturnType<typeof createAuth>;

const PIECE_FIELD_KEYS = ["topic", "readerQuestion", "angle"] as const;

const handle =
  (fn: (c: Context<ActorEnv>) => Promise<Response>) =>
  async (c: Context<ActorEnv>) => {
    try {
      return await fn(c);
    } catch (error) {
      if (error instanceof HttpError) {
        return c.json({ error: error.error, ...(error.details ?? {}) }, error.status);
      }
      throw error;
    }
  };

const parseBody = async (c: Context<ActorEnv>): Promise<Record<string, unknown>> => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  if (!isRecord(body)) throw new HttpError(400, "invalid_json");
  return body;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");


const pieceFields = (body: Record<string, unknown>): PieceFields => {
  const fields: PieceFields = {};
  for (const key of PIECE_FIELD_KEYS) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== "string") throw new HttpError(400, "invalid_field", { field: key });
    fields[key] = value;
  }
  return fields;
};

const actor = (c: Context<ActorEnv>): Actor => c.get("actor");

const param = (c: Context<ActorEnv>, name: string) => String(c.req.param(name));

export const mountPipeline = (app: Hono, deps: { db: Db; auth: Auth }) => {
  const { db, auth } = deps;
  app.use("/api/pieces", actorMiddleware(auth, db));
  app.use("/api/pieces/*", actorMiddleware(auth, db));
  app.use("/api/resources", actorMiddleware(auth, db));
  app.use("/api/resources/*", actorMiddleware(auth, db));

  app.post(
    "/api/pieces",
    handle(async (c) => {
      const body = await parseBody(c);
      if (typeof body.topic !== "string" || body.topic.trim() === "") {
        throw new HttpError(400, "invalid_topic");
      }
      const row = await createPiece(
        db,
        { workspaceId: actor(c).workspaceId, ...pieceFields(body), topic: body.topic },
        actorLabel(actor(c)),
      );
      return c.json(row, 201);
    }),
  );

  app.get(
    "/api/pieces",
    handle(async (c) => c.json(await listPieces(db, actor(c).workspaceId))),
  );

  app.get(
    "/api/pieces/:id",
    handle(async (c) => c.json(await getPiece(db, actor(c).workspaceId, param(c, "id")))),
  );

  app.get(
    "/api/pieces/:id/events",
    handle(async (c) => c.json(await pieceTrace(db, actor(c).workspaceId, param(c, "id")))),
  );

  app.patch(
    "/api/pieces/:id",
    handle(async (c) => {
      const body = await parseBody(c);
      const fields = pieceFields(body);
      if (fields.topic?.trim() === "") {
        throw new HttpError(400, "invalid_topic");
      }
      const row = await updatePieceFields(
        db,
        actor(c).workspaceId,
        param(c, "id"),
        fields,
      );
      return c.json(row);
    }),
  );

  app.post(
    "/api/pieces/:id/approve",
    handle(async (c) => {
      if (actor(c).kind !== "session") return c.json({ error: "forbidden" }, 403);
      const row = await approvePiece(
        db,
        actor(c).workspaceId,
        param(c, "id"),
        actorLabel(actor(c)),
      );
      return c.json(row);
    }),
  );

  app.post(
    "/api/resources",
    handle(async (c) => {
      const body = await parseBody(c);
      const { type, title, pieceIds } = body;
      if (type !== undefined && type !== "resource") {
        throw new HttpError(400, "invalid_document_type");
      }
      if (typeof title !== "string" || title.trim() === "") {
        throw new HttpError(400, "invalid_title");
      }
      if (typeof body.body !== "string" || body.body.trim() === "") {
        throw new HttpError(400, "invalid_body");
      }
      if (pieceIds !== undefined && !isStringArray(pieceIds)) {
        throw new HttpError(400, "invalid_piece_ids");
      }
      const row = await createDocument(
        db,
        {
          workspaceId: actor(c).workspaceId,
          title,
          body: body.body,
          pieceIds,
        },
        actorLabel(actor(c)),
      );
      return c.json(row, 201);
    }),
  );

  app.get(
    "/api/resources",
    handle(async (c) => c.json(await listDocuments(db, actor(c).workspaceId, "resource"))),
  );

  app.delete(
    "/api/resources/:id",
    handle(async (c) => {
      const documentId = param(c, "id");
      await db.transaction(async (tx) => {
        await lockResource(tx, actor(c).workspaceId, documentId);
        const linked = await lockDocumentPieces(tx, actor(c).workspaceId, documentId);
        if (actor(c).kind === "api-key" && linked.some((p) => p.status !== "proposal")) {
          throw new HttpError(403, "forbidden");
        }
        await deleteDocument(tx, actor(c).workspaceId, documentId, actorLabel(actor(c)));
      });
      return c.body(null, 204);
    }),
  );

  app.post(
    "/api/pieces/:id/links",
    handle(async (c) => {
      const body = await parseBody(c);
      if (typeof body.documentId !== "string" || body.documentId === "") {
        throw new HttpError(400, "invalid_document_id");
      }
      const link = await linkDocument(
        db,
        actor(c).workspaceId,
        param(c, "id"),
        body.documentId,
        actorLabel(actor(c)),
      );
      return c.json(link, 201);
    }),
  );

  app.delete(
    "/api/pieces/:id/links/:documentId",
    handle(async (c) => {
      const pieceId = param(c, "id");
      await db.transaction(async (tx) => {
        const target = await lockPiece(tx, actor(c).workspaceId, pieceId);
        if (target.status !== "proposal" && actor(c).kind === "api-key") {
          throw new HttpError(403, "forbidden");
        }
        await unlinkDocument(
          tx,
          actor(c).workspaceId,
          pieceId,
          param(c, "documentId"),
          actorLabel(actor(c)),
        );
      });
      return c.body(null, 204);
    }),
  );
};
