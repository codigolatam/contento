import type { ContentfulStatusCode } from "hono/utils/http-status";
import assert from "node:assert";
import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import type { createDatabase } from "./database";
import { listEvents, recordEvent } from "./events";
import { document, piece, pieceDocument } from "./schema";

type Database = ReturnType<typeof createDatabase>;
type Db = Database["db"];
type DbHandle = Pick<Db, "select" | "insert" | "update" | "delete">;

export const PIECE_STATUSES = [
  "proposal",
  "idea_approved",
  "drafting",
  "ready",
  "discarded",
] as const;
export type PieceStatus = (typeof PIECE_STATUSES)[number];

export const DOCUMENT_TYPES = ["resource", "manuscript"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

interface RequirementContext {
  row: PieceRow;
  support: number;
}

export const REQUIREMENTS = [
  { id: "topic", satisfied: ({ row }: RequirementContext) => Boolean(row.topic.trim()) },
  { id: "readerQuestion", satisfied: ({ row }: RequirementContext) => Boolean(row.readerQuestion?.trim()) },
  { id: "angle", satisfied: ({ row }: RequirementContext) => Boolean(row.angle?.trim()) },
  { id: "support", satisfied: ({ support }: RequirementContext) => support > 0 },
] as const;
export type Requirement = (typeof REQUIREMENTS)[number]["id"];

export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly error: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(error);
  }
}

type PieceRow = typeof piece.$inferSelect;

export interface PieceFields {
  topic?: string;
  readerQuestion?: string;
  angle?: string;
}

const cleanField = (value: string) => {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

const cleanFields = (fields: PieceFields) => ({
  ...(fields.topic !== undefined ? { topic: fields.topic.trim() } : {}),
  ...(fields.readerQuestion !== undefined
    ? { readerQuestion: cleanField(fields.readerQuestion) }
    : {}),
  ...(fields.angle !== undefined ? { angle: cleanField(fields.angle) } : {}),
});

const pieceById = (db: DbHandle, workspaceId: string, pieceId: string) =>
  db
    .select()
    .from(piece)
    .where(and(eq(piece.id, pieceId), eq(piece.workspaceId, workspaceId)));

const requirePiece = async (rows: Promise<PieceRow[]>) => {
  const [row] = await rows;
  if (!row) throw new HttpError(404, "piece_not_found");
  return row;
};

export const findPiece = (db: DbHandle, workspaceId: string, pieceId: string) =>
  requirePiece(pieceById(db, workspaceId, pieceId));

export const lockPiece = (db: DbHandle, workspaceId: string, pieceId: string) =>
  requirePiece(pieceById(db, workspaceId, pieceId).for("update"));

// Copia completa del recurso tal como era: el rastro sobrevive a su borrado.
const resourceSnapshot = (row: { id: string; title: string; body: string | null }) => ({
  id: row.id,
  title: row.title,
  body: row.body,
});

// El snapshot de la aprobación registra solo ids y títulos del soporte (PRD CU-3).
const supportSnapshot = (row: { id: string; title: string }) => ({
  id: row.id,
  title: row.title,
});

const supportResources = (db: DbHandle, pieceId: string) =>
  db
    .select({ id: document.id, title: document.title })
    .from(pieceDocument)
    .innerJoin(document, eq(pieceDocument.documentId, document.id))
    .where(and(eq(pieceDocument.pieceId, pieceId), eq(document.type, "resource")))
    .orderBy(asc(document.createdAt), asc(document.id));

const supportCount = async (db: DbHandle, pieceId: string) => {
  const rows = await db
    .select({ documentId: pieceDocument.documentId })
    .from(pieceDocument)
    .innerJoin(document, eq(pieceDocument.documentId, document.id))
    .where(and(eq(pieceDocument.pieceId, pieceId), eq(document.type, "resource")));
  return rows.length;
};

// The gate always evaluates the real requirements: approval must never trust
// fields_frozen, because a piece can be frozen without having passed the gate
// (a future return to proposal unfreezes fields, but the guard lives here too).
const unmetRequirements = (row: PieceRow, support: number): Requirement[] =>
  REQUIREMENTS.filter((requirement) => !requirement.satisfied({ row, support })).map(
    (requirement) => requirement.id,
  );

// Projection for readers. A frozen piece passed the gate, and support may change
// afterwards without un-passing it, so it reports nothing missing. The support
// that justified the approval is kept in the piece.approved event.
export const missingRequirements = (row: PieceRow, support: number): Requirement[] =>
  row.fieldsFrozen ? [] : unmetRequirements(row, support);

export const maturityOf = (row: PieceRow, support: number) =>
  REQUIREMENTS.length - missingRequirements(row, support).length;

export const createPiece = async (
  db: Db,
  input: { workspaceId: string; topic: string } & PieceFields,
  actor: string,
) =>
  db.transaction(async (tx) => {
    const [row] = await tx
      .insert(piece)
      .values({
        id: randomUUID(),
        workspaceId: input.workspaceId,
        ...cleanFields(input),
        topic: input.topic.trim(),
      })
      .returning();
    assert(row !== undefined);
    await recordEvent(tx, {
      entityType: "piece",
      entityId: row.id,
      type: "piece.created",
      actor,
      workspaceId: input.workspaceId,
      data: { status: row.status },
    });
    return row;
  });

export const listPieces = async (db: DbHandle, workspaceId: string) => {
  const rows = await db
    .select()
    .from(piece)
    .where(eq(piece.workspaceId, workspaceId))
    .orderBy(asc(piece.createdAt), asc(piece.id));
  const supportRows = await db
    .select({ pieceId: pieceDocument.pieceId })
    .from(pieceDocument)
    .innerJoin(document, eq(pieceDocument.documentId, document.id))
    .innerJoin(piece, eq(pieceDocument.pieceId, piece.id))
    .where(and(eq(piece.workspaceId, workspaceId), eq(document.type, "resource")));
  const counts = new Map<string, number>();
  for (const row of supportRows) {
    counts.set(row.pieceId, (counts.get(row.pieceId) ?? 0) + 1);
  }
  return rows.map((row) => {
    const support = counts.get(row.id) ?? 0;
    return { ...row, maturity: maturityOf(row, support) };
  });
};

export const getPiece = async (db: DbHandle, workspaceId: string, pieceId: string) => {
  const row = await findPiece(db, workspaceId, pieceId);
  const documents = await db
    .select({ document })
    .from(pieceDocument)
    .innerJoin(document, eq(pieceDocument.documentId, document.id))
    .where(eq(pieceDocument.pieceId, row.id))
    .orderBy(asc(document.createdAt), asc(document.id));
  const resources = documents
    .map((entry) => entry.document)
    .filter((entry) => entry.type === "resource");
  const [manuscriptRow] = await db
    .select()
    .from(document)
    .where(and(eq(document.pieceId, row.id), eq(document.type, "manuscript")));
  const support = await supportCount(db, row.id);
  return {
    piece: { ...row, maturity: maturityOf(row, support), missing: missingRequirements(row, support) },
    resources,
    manuscript: manuscriptRow ?? null,
  };
};

export const updatePieceFields = async (
  db: Db,
  workspaceId: string,
  pieceId: string,
  fields: PieceFields,
) =>
  db.transaction(async (tx) => {
    const existing = await lockPiece(tx, workspaceId, pieceId);
    if (existing.fieldsFrozen) throw new HttpError(409, "fields_frozen");
    const updates = cleanFields(fields);
    if (Object.keys(updates).length === 0) return existing;
    const [row] = await tx
      .update(piece)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(piece.id, existing.id))
      .returning();
    assert(row !== undefined);
    return row;
  });

export const approvePiece = async (db: Db, workspaceId: string, pieceId: string, actor: string) =>
  db.transaction(async (tx) => {
    const existing = await lockPiece(tx, workspaceId, pieceId);
    if (existing.status !== "proposal") {
      throw new HttpError(409, "invalid_transition", { from: existing.status });
    }
    const support = await supportResources(tx, existing.id);
    const missing = unmetRequirements(existing, support.length);
    if (missing.length > 0) {
      throw new HttpError(409, "requirements_missing", { missing });
    }
    const [row] = await tx
      .update(piece)
      .set({ status: "idea_approved", fieldsFrozen: true, updatedAt: new Date() })
      .where(eq(piece.id, existing.id))
      .returning();
    assert(row !== undefined);
    await recordEvent(tx, {
      entityType: "piece",
      entityId: row.id,
      type: "piece.approved",
      actor,
      workspaceId,
      data: {
        topic: existing.topic,
        readerQuestion: existing.readerQuestion,
        angle: existing.angle,
        support: {
          count: support.length,
          resources: support.map(supportSnapshot),
        },
      },
    });
    return row;
  });

export const createDocument = async (
  db: Db,
  input: {
    workspaceId: string;
    title: string;
    body: string;
    pieceIds?: string[];
  },
  actor: string,
) =>
  db.transaction(async (tx) => {
    const [row] = await tx
      .insert(document)
      .values({
        id: randomUUID(),
        workspaceId: input.workspaceId,
        type: "resource",
        title: input.title.trim(),
        body: input.body.trim(),
      })
      .returning();
    assert(row !== undefined);
    for (const pieceId of [...new Set(input.pieceIds ?? [])].sort()) {
      const target = await tx
        .select({ id: piece.id, status: piece.status })
        .from(piece)
        .where(and(eq(piece.id, pieceId), eq(piece.workspaceId, input.workspaceId)));
      if (target.length === 0) throw new HttpError(404, "piece_not_found");
      if (target[0]?.status === "discarded") throw new HttpError(409, "discarded");
      await tx
        .insert(pieceDocument)
        .values({ pieceId, documentId: row.id })
        .onConflictDoNothing();
      await recordEvent(tx, {
        entityType: "piece",
        entityId: pieceId,
        type: "piece.resource_linked",
        actor,
        workspaceId: input.workspaceId,
        data: { resource: resourceSnapshot(row) },
      });
    }
    return row;
  });

export const listDocuments = async (db: DbHandle, workspaceId: string, type: DocumentType) => {
  const rows = await db
    .select()
    .from(document)
    .where(and(eq(document.workspaceId, workspaceId), eq(document.type, type)))
    .orderBy(asc(document.createdAt), asc(document.id));
  const links = await db
    .select({ pieceId: pieceDocument.pieceId, documentId: pieceDocument.documentId })
    .from(pieceDocument)
    .innerJoin(document, eq(pieceDocument.documentId, document.id))
    .where(and(eq(document.workspaceId, workspaceId), eq(document.type, type)));
  const byDocument = new Map<string, string[]>();
  for (const link of links) {
    const list = byDocument.get(link.documentId) ?? [];
    list.push(link.pieceId);
    byDocument.set(link.documentId, list);
  }
  return rows.map((row) => ({ ...row, pieceIds: byDocument.get(row.id) ?? [] }));
};

export const findDocument = async (db: DbHandle, workspaceId: string, documentId: string) => {
  const [row] = await db
    .select()
    .from(document)
    .where(and(eq(document.id, documentId), eq(document.workspaceId, workspaceId)));
  if (!row) throw new HttpError(404, "document_not_found");
  return row;
};

// Orden de bloqueo: primero el recurso y después sus piezas. Dependencias de ese
// orden (no tiene prueba automatizada: PGlite usa una sola conexión):
// - El enlace inserta en piece_document y su clave foránea toma FOR KEY SHARE
//   sobre el recurso, en conflicto con el FOR UPDATE de aquí. Un enlace concurrente
//   espera: si se confirma antes, el conjunto que se relee ya lo incluye; si el
//   borrado gana, el enlace falla por la clave foránea y no deja soporte huérfano.
// - Ninguna ruta retiene el bloqueo de una pieza y pide después el de su recurso:
//   unlink y approve bloquean solo la pieza. Una ruta nueva que lo haga puede
//   interbloquearse (40P01); debe respetar este orden.
export const lockResource = async (db: DbHandle, workspaceId: string, documentId: string) => {
  const [row] = await db
    .select()
    .from(document)
    .where(and(eq(document.id, documentId), eq(document.workspaceId, workspaceId)))
    .for("update");
  if (row?.type !== "resource") throw new HttpError(404, "document_not_found");
  return row;
};

export const lockDocumentPieces = (db: DbHandle, workspaceId: string, documentId: string) =>
  db
    .select({ id: piece.id, status: piece.status })
    .from(pieceDocument)
    .innerJoin(piece, eq(pieceDocument.pieceId, piece.id))
    .where(and(eq(pieceDocument.documentId, documentId), eq(piece.workspaceId, workspaceId)))
    .orderBy(asc(piece.id))
    .for("update");

export const deleteDocument = async (
  db: DbHandle,
  workspaceId: string,
  documentId: string,
  actor: string,
) => {
  const existing = await lockResource(db, workspaceId, documentId);
  const linked = await db
    .select({ pieceId: pieceDocument.pieceId })
    .from(pieceDocument)
    .where(eq(pieceDocument.documentId, existing.id))
    .orderBy(asc(pieceDocument.pieceId));
  for (const { pieceId } of linked) {
    await recordEvent(db, {
      entityType: "piece",
      entityId: pieceId,
      type: "piece.resource_deleted",
      actor,
      workspaceId,
      data: { resource: resourceSnapshot(existing) },
    });
  }
  await recordEvent(db, {
    entityType: "document",
    entityId: existing.id,
    type: "document.deleted",
    actor,
    workspaceId,
    data: { resource: resourceSnapshot(existing) },
  });
  await db.delete(document).where(eq(document.id, existing.id));
  return existing;
};

export const linkDocument = async (
  db: Db,
  workspaceId: string,
  pieceId: string,
  documentId: string,
  actor: string,
) =>
  db.transaction(async (tx) => {
    const parent = await findPiece(tx, workspaceId, pieceId);
    if (parent.status === "discarded") throw new HttpError(409, "discarded");
    const target = await findDocument(tx, workspaceId, documentId);
    if (target.type !== "resource") {
      throw new HttpError(400, "only_resources_linkable");
    }
    const inserted = await tx
      .insert(pieceDocument)
      .values({ pieceId, documentId })
      .onConflictDoNothing()
      .returning();
    if (inserted.length > 0) {
      await recordEvent(tx, {
        entityType: "piece",
        entityId: pieceId,
        type: "piece.resource_linked",
        actor,
        workspaceId,
        data: { resource: resourceSnapshot(target) },
      });
    }
    return { pieceId, documentId };
  });

export const unlinkDocument = async (
  db: DbHandle,
  workspaceId: string,
  pieceId: string,
  documentId: string,
  actor: string,
) => {
  const removed = await db
    .delete(pieceDocument)
    .where(and(eq(pieceDocument.pieceId, pieceId), eq(pieceDocument.documentId, documentId)))
    .returning();
  if (removed.length === 0) return;
  const target = await findDocument(db, workspaceId, documentId);
  await recordEvent(db, {
    entityType: "piece",
    entityId: pieceId,
    type: "piece.resource_unlinked",
    actor,
    workspaceId,
    data: { resource: resourceSnapshot(target) },
  });
};

// Rastro de una pieza: sus eventos en orden, incluidos los de sus recursos.
export const pieceTrace = async (db: DbHandle, workspaceId: string, pieceId: string) => {
  const row = await findPiece(db, workspaceId, pieceId);
  const events = await listEvents(db, { entityType: "piece", entityId: row.id });
  return events.map((entry) => ({
    type: entry.type,
    actor: entry.actor,
    occurredAt: entry.occurredAt,
    data: entry.data,
  }));
};
