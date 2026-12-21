import { APIError, betterAuth, getCurrentAdapter } from "better-auth";
import type { BetterAuthOptions } from "better-auth";
import type { GenericEndpointContext } from "@better-auth/core";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { apiKey } from "@better-auth/api-key";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultRoles, defaultStatements } from "better-auth/plugins/organization/access";
import type { Hono } from "hono";
import { createDatabase } from "./database";

type Database = ReturnType<typeof createDatabase>;
type Adapter = Awaited<ReturnType<typeof getCurrentAdapter>>;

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

export const createPersonalWorkspace = async (adapter: Adapter, userId: string) => {
  const user = await adapter.findOne<{ name: string; personalWorkspaceId: string | null }>({
    model: "user",
    where: [{ field: "id", value: userId }],
  });
  if (!user) return;
  // The pointer is the stable link between an account and its personal workspace.
  // It is written once, at account creation, and never replaced: slugs can be
  // renamed and memberships can change, so neither identifies the account.
  if (user.personalWorkspaceId) return;
  const workspace = await adapter.create<
    { name: string; slug: string; personal: boolean; createdAt: Date },
    { id: string }
  >({
    model: "organization",
    data: {
      name: user.name,
      slug: `personal-${userId}`,
      personal: true,
      createdAt: new Date(),
    },
  });
  await adapter.create({
    model: "member",
    data: {
      organizationId: workspace.id,
      userId,
      role: "owner",
      createdAt: new Date(),
    },
  });
  await adapter.update({
    model: "user",
    where: [{ field: "id", value: userId }],
    update: { personalWorkspaceId: workspace.id },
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

export const createAuth = (
  database: Database,
  overrides?: { createPersonalWorkspace?: (adapter: Adapter, userId: string) => Promise<void> },
) => {
  const options: BetterAuthOptions = {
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
      account: {
        create: {
          before: async (account) => {
            const { adapter: baseAdapter } = await instance.$context;
            const adapter = await getCurrentAdapter(baseAdapter);
            await (overrides?.createPersonalWorkspace ?? createPersonalWorkspace)(
              adapter,
              account.userId,
            );
          },
        },
      },
    },
  };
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
