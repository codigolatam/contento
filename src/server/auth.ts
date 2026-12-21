import { APIError, betterAuth, getCurrentAdapter } from "better-auth";
import type { BetterAuthOptions } from "better-auth";
import type { DBTransactionAdapter } from "@better-auth/core/db/adapter";
import type { GenericEndpointContext } from "@better-auth/core";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { apiKey } from "@better-auth/api-key";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultRoles, defaultStatements } from "better-auth/plugins/organization/access";
import type { Hono } from "hono";
import { createDatabase } from "./database";

type Database = ReturnType<typeof createDatabase>;

const ac = createAccessControl({
  ...defaultStatements,
  apiKey: ["create", "read", "update", "delete"],
} as const);

const adminPermissions = {
  organization: ["update"],
  member: ["create", "update", "delete"],
  invitation: ["create", "cancel"],
  team: ["create", "update", "delete"],
  ac: ["create", "read", "update", "delete"],
  apiKey: ["create", "read", "update", "delete"],
} as const;

const memberPermissions = {
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  apiKey: [],
} as const;

const autorPermissions = {
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  apiKey: [],
} as const;

const editorPermissions = {
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  apiKey: [],
} as const;

const roles = {
  ...defaultRoles,
  admin: ac.newRole(adminPermissions),
  member: ac.newRole(memberPermissions),
  autor: ac.newRole(autorPermissions),
  editor: ac.newRole(editorPermissions),
};

// La organización personal se inserta antes que la cuenta: no tiene clave foránea
// hacia el usuario, así que la fila del usuario nace ya con su puntero.
export const createPersonalWorkspace = async <O extends BetterAuthOptions>(
  adapter: DBTransactionAdapter<O>,
  owner: { id: string; name: string },
) => {
  const workspaceId = crypto.randomUUID();
  await adapter.create({
    model: "organization",
    data: {
      id: workspaceId,
      name: owner.name,
      slug: `personal-${owner.id}`,
      personal: true,
      createdAt: new Date(),
    },
    forceAllowId: true,
  });
  return workspaceId;
};

// La membresía de dueño va después de la cuenta, porque referencia al usuario.
export const createOwnerMembership = async <O extends BetterAuthOptions>(
  adapter: DBTransactionAdapter<O>,
  userId: string,
) => {
  const owner = await adapter.findOne<{ personalWorkspaceId: string }>({
    model: "user",
    where: [{ field: "id", value: userId }],
  });
  if (!owner) {
    throw new APIError("INTERNAL_SERVER_ERROR", { message: "account owner not found" });
  }
  // Una segunda cuenta del mismo usuario no duplica la membresía de dueño.
  const existing = await adapter.findOne<{ id: string }>({
    model: "member",
    where: [
      { field: "organizationId", value: owner.personalWorkspaceId },
      { field: "userId", value: userId },
    ],
  });
  if (existing) return;
  await adapter.create({
    model: "member",
    data: {
      organizationId: owner.personalWorkspaceId,
      userId,
      role: "owner",
      createdAt: new Date(),
    },
  });
};

export const deleteWorkspaceApiKeys = async (
  ctx: GenericEndpointContext | undefined,
  organizationId: string,
) => {
  if (!ctx) {
    throw new APIError("INTERNAL_SERVER_ERROR", {
      message: "organization delete hook requires its context",
    });
  }
  await ctx.context.adapter.deleteMany({
    model: "apikey",
    where: [{ field: "referenceId", value: organizationId }],
  });
};

export const createAuth = (database: Database) => {
  const options = {
    baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(database.db, { provider: "pg", transaction: true }),
    emailAndPassword: { enabled: true },
    user: {
      additionalFields: {
        personalWorkspaceId: { type: "string", required: false, input: false },
      },
    },
    plugins: [
      organization({
        ac,
        roles,
        schema: {
          organization: {
            additionalFields: {
              personal: { type: "boolean", required: true, defaultValue: false, input: false },
            },
          },
        },
        organizationHooks: {
          // Un espacio personal es la identidad de su cuenta, no un espacio compartido:
          // no admite invitaciones de ningún rol. La colaboración usa espacios compartidos.
          beforeCreateInvitation: ({ organization: workspace }) => {
            if (workspace.personal === true) {
              return Promise.reject(
                new APIError("BAD_REQUEST", {
                  message: "personal workspaces do not accept invitations",
                }),
              );
            }
            return Promise.resolve();
          },
          beforeDeleteOrganization: async ({ organization: workspace }, ctx) => {
            if (workspace.personal === true) {
              throw new APIError("FORBIDDEN", {
                message: "personal workspaces cannot be deleted",
              });
            }
            await deleteWorkspaceApiKeys(ctx, workspace.id);
          },
        },
      }),
      apiKey({ references: "organization", rateLimit: { enabled: false } }),
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (user): Promise<{ data: { id: string; personalWorkspaceId: string } }> => {
            const { adapter: baseAdapter } = await instance.$context;
            const adapter = await getCurrentAdapter<typeof options>(baseAdapter);
            const id = crypto.randomUUID();
            const personalWorkspaceId = await (
              createPersonalWorkspace
            )(adapter, { id, name: user.name });
            return { data: { id, personalWorkspaceId } };
          },
        },
      },
      account: {
        create: {
          before: async (account) => {
            const { adapter: baseAdapter } = await instance.$context;
            const adapter = await getCurrentAdapter<typeof options>(baseAdapter);
            await createOwnerMembership(adapter, account.userId);
          },
        },
      },
    },
  } satisfies BetterAuthOptions;
  const instance = betterAuth(options);
  return instance;
};

export const mountAuth = (app: Hono, authInstance: ReturnType<typeof createAuth>) => {
  app.on(["POST", "GET"], "/api/auth/*", (c) => authInstance.handler(c.req.raw));
  app.get("/api/me", async (c) => {
    const session = await authInstance.api.getSession({ headers: c.req.raw.headers });
    if (!session) {
      return c.json({ error: "unauthorized" }, 401);
    }
    return c.json({ email: session.user.email });
  });
};
