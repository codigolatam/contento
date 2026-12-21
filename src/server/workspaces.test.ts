import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Hono } from "hono";
import { createApp } from "./app";
import { createAuth, mountAuth } from "./auth";
import { createDatabase } from "./database";

type Database = ReturnType<typeof createDatabase>;

const owner = { name: "Ada", email: "ada@example.com", password: "password123" };
const autor = { name: "Grace", email: "grace@example.com", password: "password456" };
const editor = { name: "Edsger", email: "edsger@example.com", password: "password789" };

const jsonPost = (app: Hono, path: string, body: unknown, cookie?: string) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });

const jsonGet = (app: Hono, path: string, cookie?: string) =>
  app.request(path, { headers: cookie ? { cookie } : {} });

const signup = (app: Hono, credentials: typeof owner) =>
  jsonPost(app, "/api/auth/sign-up/email", credentials);

const sessionCookie = (response: Response) => response.headers.get("set-cookie") ?? "";

const must = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error("expected a defined value");
  return value;
};

const listWorkspaces = (app: Hono, cookie: string) =>
  jsonGet(app, "/api/auth/organization/list", cookie);

const listMembers = (app: Hono, cookie: string, organizationId: string) =>
  jsonGet(app, `/api/auth/organization/list-members?organizationId=${organizationId}`, cookie);

const getFullWorkspace = (app: Hono, cookie: string, organizationId: string) =>
  jsonGet(app, `/api/auth/organization/get-full-organization?organizationId=${organizationId}`, cookie);

const createWorkspace = (app: Hono, cookie: string, name: string, slug: string) =>
  jsonPost(app, "/api/auth/organization/create", { name, slug }, cookie);

// Personal workspaces accept no invitations, so role-based invitations need a shared one.
const sharedWorkspace = async (app: Hono, cookie: string) => {
  const created = (await (await createWorkspace(app, cookie, "Shared", "shared")).json()) as {
    id: string;
  };
  return created.id;
};

const invite = (app: Hono, cookie: string, organizationId: string, email: string, role: string) =>
  jsonPost(app, "/api/auth/organization/invite-member", { organizationId, email, role }, cookie);

const acceptInvitation = (app: Hono, cookie: string, invitationId: string) =>
  jsonPost(app, "/api/auth/organization/accept-invitation", { invitationId }, cookie);

const deleteWorkspace = (app: Hono, cookie: string, organizationId: string) =>
  jsonPost(app, "/api/auth/organization/delete", { organizationId }, cookie);

const renameWorkspace = (app: Hono, cookie: string, organizationId: string, name: string) =>
  jsonPost(app, "/api/auth/organization/update", { organizationId, data: { name } }, cookie);

const userRows = (database: Database) => database.execute('SELECT id FROM "user"');

describe("workspaces", () => {
  let database: Database;
  let app: Hono;

  beforeEach(async () => {
    database = createDatabase("");
    await database.migrate();
    app = createApp();
    mountAuth(app, createAuth(database));
  });

  afterEach(async () => {
    await database.close();
  });

  it("rejects inviting and accepting without a session", async () => {
    const inviteResponse = await invite(app, "", "any-id", autor.email, "autor");
    const acceptResponse = await acceptInvitation(app, "", "any-id");

    expect(inviteResponse.status).toBeGreaterThanOrEqual(400);
    expect(acceptResponse.status).toBeGreaterThanOrEqual(400);
  });

  it("creates exactly one personal workspace named after the user on sign-up", async () => {
    const response = await signup(app, owner);

    const cookie = sessionCookie(response);
    const workspaces = (await (await listWorkspaces(app, cookie)).json()) as {
      id: string;
      name: string;
      personal?: boolean;
    }[];

    expect(workspaces).toHaveLength(1);
    const personal = must(workspaces[0]);
    expect(personal.name).toBe(owner.name);
    expect(personal.personal).toBe(true);

    const members = (await (await listMembers(app, cookie, personal.id)).json()) as {
      members: { role: string; user: { email: string } }[];
    };
    const users = await userRows(database);
    const self = members.members.find((m) => m.user.email === owner.email);
    expect(self?.role).toBe("owner");
    expect(users.rows).toHaveLength(1);
  });

  it("creates an additional workspace with the creator as owner", async () => {
    const ownerResponse = await signup(app, owner);
    const cookie = sessionCookie(ownerResponse);

    const createResponse = await createWorkspace(app, cookie, "Editorial", "editorial");
    expect(createResponse.ok).toBe(true);

    const workspaces = (await (await listWorkspaces(app, cookie)).json()) as { name: string }[];
    expect(workspaces.map((w) => w.name).sort()).toEqual([owner.name, "Editorial"].sort());
  });

  it("assigns the invited role when the invitation is accepted", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const autorResponse = await signup(app, autor);
    const autorCookie = sessionCookie(autorResponse);
    const workspaceId = await sharedWorkspace(app, ownerCookie);

    const inviteResponse = await invite(app, ownerCookie, workspaceId, autor.email, "autor");
    expect(inviteResponse.ok).toBe(true);
    const created = (await inviteResponse.json()) as { id: string };

    const acceptResponse = await acceptInvitation(app, autorCookie, created.id);
    expect(acceptResponse.ok).toBe(true);

    const members = (await (await listMembers(app, ownerCookie, workspaceId)).json()) as {
      members: { role: string; user: { email: string } }[];
    };
    const invited = members.members.find((m) => m.user.email === autor.email);
    expect(invited?.role).toBe("autor");
  });

  it("assigns the editor role when the invitation is accepted", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const editorResponse = await signup(app, editor);
    const editorCookie = sessionCookie(editorResponse);
    const workspaceId = await sharedWorkspace(app, ownerCookie);

    const inviteResponse = await invite(app, ownerCookie, workspaceId, editor.email, "editor");
    expect(inviteResponse.ok).toBe(true);
    const created = (await inviteResponse.json()) as { id: string };

    const acceptResponse = await acceptInvitation(app, editorCookie, created.id);
    expect(acceptResponse.ok).toBe(true);

    const members = (await (await listMembers(app, ownerCookie, workspaceId)).json()) as {
      members: { role: string; user: { email: string } }[];
    };
    const invited = members.members.find((m) => m.user.email === editor.email);
    expect(invited?.role).toBe("editor");
  });

  it("rejects accepting an invitation after it expires", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const autorResponse = await signup(app, autor);
    const autorCookie = sessionCookie(autorResponse);
    const sharedId = await sharedWorkspace(app, ownerCookie);

    const inviteResponse = await invite(
      app,
      ownerCookie,
      sharedId,
      autor.email,
      "editor",
    );
    expect(inviteResponse.ok).toBe(true);
    const created = (await inviteResponse.json()) as { id: string };
    await database.execute(
      `UPDATE invitation SET expires_at = '1970-01-01T00:00:00Z' WHERE id = '${created.id}'`,
    );

    const acceptResponse = await acceptInvitation(app, autorCookie, created.id);
    expect(acceptResponse.status).toBeGreaterThanOrEqual(400);
  });

  it("rejects deleting the personal workspace but allows renaming it", async () => {
    const ownerResponse = await signup(app, owner);
    const cookie = sessionCookie(ownerResponse);
    const workspaces = (await (await listWorkspaces(app, cookie)).json()) as { id: string }[];
    const workspaceId = must(workspaces[0]).id;

    const deleteResponse = await deleteWorkspace(app, cookie, workspaceId);
    expect(deleteResponse.status).toBeGreaterThanOrEqual(400);

    const renameResponse = await renameWorkspace(app, cookie, workspaceId, "Ada Studio");
    expect(renameResponse.ok).toBe(true);
    const after = (await (await listWorkspaces(app, cookie)).json()) as { name: string }[];
    expect(after[0]?.name).toBe("Ada Studio");
  });

  it("allows deleting an additional workspace", async () => {
    const ownerResponse = await signup(app, owner);
    const cookie = sessionCookie(ownerResponse);
    const created = (await (
      await createWorkspace(app, cookie, "Editorial", "editorial")
    ).json()) as { id: string };

    const deleteResponse = await deleteWorkspace(app, cookie, created.id);
    expect(deleteResponse.ok).toBe(true);

    const workspaces = (await (await listWorkspaces(app, cookie)).json()) as unknown[];
    expect(workspaces).toHaveLength(1);
  });

  it("rejects inviting an email that is already a member", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const sharedId = await sharedWorkspace(app, ownerCookie);

    const response = await invite(app, ownerCookie, sharedId, owner.email, "autor");
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("rejects invitations sent by a member without admin permissions", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const autorResponse = await signup(app, autor);
    const autorCookie = sessionCookie(autorResponse);
    const workspaceId = await sharedWorkspace(app, ownerCookie);
    const invited = await invite(app, ownerCookie, workspaceId, autor.email, "autor");
    expect(invited.ok).toBe(true);
    const created = (await invited.json()) as { id: string };
    const accepted = await acceptInvitation(app, autorCookie, created.id);
    expect(accepted.ok).toBe(true);

    const response = await invite(app, autorCookie, workspaceId, editor.email, "editor");
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("keeps other workspaces invisible to non-members", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const autorResponse = await signup(app, autor);
    const autorCookie = sessionCookie(autorResponse);
    const ownerWorkspaces = (await (await listWorkspaces(app, ownerCookie)).json()) as {
      id: string;
    }[];
    const foreignId = must(ownerWorkspaces[0]).id;

    const readResponse = await getFullWorkspace(app, autorCookie, foreignId);
    expect(readResponse.status).toBeGreaterThanOrEqual(400);
    const membersResponse = await listMembers(app, autorCookie, foreignId);
    expect(membersResponse.status).toBeGreaterThanOrEqual(400);
    const invitationsResponse = await jsonGet(
      app,
      `/api/auth/organization/list-invitations?organizationId=${foreignId}`,
      autorCookie,
    );
    expect(invitationsResponse.status).toBeGreaterThanOrEqual(400);
    const updateResponse = await renameWorkspace(app, autorCookie, foreignId, "Hijacked");
    expect(updateResponse.status).toBeGreaterThanOrEqual(400);
    const deleteResponse = await deleteWorkspace(app, autorCookie, foreignId);
    expect(deleteResponse.status).toBeGreaterThanOrEqual(400);

    const autorWorkspaces = (await (await listWorkspaces(app, autorCookie)).json()) as {
      id: string;
    }[];
    expect(autorWorkspaces.map((w) => w.id)).not.toContain(foreignId);
  });

  it("rejects accepting an invitation addressed to another email", async () => {
    const ownerResponse = await signup(app, owner);
    const ownerCookie = sessionCookie(ownerResponse);
    const editorResponse = await signup(app, editor);
    const editorCookie = sessionCookie(editorResponse);
    const sharedId = await sharedWorkspace(app, ownerCookie);

    const inviteResponse = await invite(
      app,
      ownerCookie,
      sharedId,
      "intruso@example.com",
      "autor",
    );
    expect(inviteResponse.ok).toBe(true);
    const created = (await inviteResponse.json()) as { id: string };

    const response = await acceptInvitation(app, editorCookie, created.id);
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("ignores a personal flag sent when creating a workspace", async () => {
    const ownerResponse = await signup(app, owner);
    const cookie = sessionCookie(ownerResponse);

    const createResponse = await jsonPost(
      app,
      "/api/auth/organization/create",
      { name: "Fake personal", slug: "fake-personal", personal: true },
      cookie,
    );
    expect(createResponse.ok).toBe(true);
    const created = (await createResponse.json()) as { id: string; personal?: boolean };

    expect(created.personal).not.toBe(true);
    const deleteResponse = await deleteWorkspace(app, cookie, created.id);
    expect(deleteResponse.ok).toBe(true);
  });

  it("keeps the personal workspace protected when asked to unset the flag", async () => {
    const ownerResponse = await signup(app, owner);
    const cookie = sessionCookie(ownerResponse);
    const workspaces = (await (await listWorkspaces(app, cookie)).json()) as { id: string }[];
    const workspaceId = must(workspaces[0]).id;

    await jsonPost(
      app,
      "/api/auth/organization/update",
      { organizationId: workspaceId, data: { personal: false } },
      cookie,
    );

    const deleteResponse = await deleteWorkspace(app, cookie, workspaceId);
    expect(deleteResponse.status).toBeGreaterThanOrEqual(400);
    const after = (await (await listWorkspaces(app, cookie)).json()) as {
      personal?: boolean;
    }[];
    expect(after[0]?.personal).toBe(true);
  });
});

describe("personal workspace membership", () => {
  let database: Database;
  let app: Hono;
  let authInstance: ReturnType<typeof createAuth>;

  beforeEach(async () => {
    database = createDatabase("");
    await database.migrate();
    app = createApp();
    authInstance = createAuth(database);
    mountAuth(app, authInstance);
  });

  afterEach(async () => {
    await database.close();
  });

  it("lists the user once as owner after a second account is linked to them", async () => {
    const response = await signup(app, owner);
    const cookie = sessionCookie(response);
    const user = (await response.json()) as { user: { id: string } };
    const { internalAdapter } = await authInstance.$context;
    await internalAdapter.createAccount({
      userId: user.user.id,
      providerId: "linked-provider",
      accountId: "linked-account",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const [personal] = (await (await listWorkspaces(app, cookie)).json()) as { id: string }[];
    const members = (await (await listMembers(app, cookie, must(personal).id)).json()) as {
      members: { role: string; user: { email: string } }[];
    };
    const self = members.members.filter((m) => m.user.email === owner.email);

    expect(self).toHaveLength(1);
    expect(must(self[0]).role).toBe("owner");
  });
});

describe("personal workspace invitations", () => {
  it("rejects invitations of any role into a personal workspace", async () => {
    const database = createDatabase("");
    await database.migrate();
    const app = createApp();
    mountAuth(app, createAuth(database));
    try {
      const ownerCookie = sessionCookie(await signup(app, owner));
      await signup(app, autor);
      const [personal] = (await (await listWorkspaces(app, ownerCookie)).json()) as { id: string }[];
      const personalId = must(personal).id;

      for (const role of ["member", "owner"]) {
        const invited = await invite(app, ownerCookie, personalId, autor.email, role);
        expect(invited.status).toBe(400);
      }

      const { members } = (await (await listMembers(app, ownerCookie, personalId)).json()) as {
        members: { user: { email: string } }[];
      };
      expect(members.map((m) => m.user.email)).toEqual([owner.email]);
    } finally {
      await database.close();
    }
  });

  it("lets owners remove and re-role members of shared workspaces", async () => {
    const database = createDatabase("");
    await database.migrate();
    const app = createApp();
    mountAuth(app, createAuth(database));
    try {
      const ownerCookie = sessionCookie(await signup(app, owner));
      const memberCookie = sessionCookie(await signup(app, autor));
      const shared = (await (await createWorkspace(app, ownerCookie, "Shared", "shared")).json()) as {
        id: string;
      };
      const invited = await invite(app, ownerCookie, shared.id, autor.email, "member");
      expect(invited.ok).toBe(true);
      const invitation = (await invited.json()) as { id: string };
      expect((await acceptInvitation(app, memberCookie, invitation.id)).ok).toBe(true);

      const { members } = (await (await listMembers(app, ownerCookie, shared.id)).json()) as {
        members: { id: string; user: { email: string } }[];
      };
      const member = must(members.find((m) => m.user.email === autor.email));

      const reRoled = await jsonPost(
        app,
        "/api/auth/organization/update-member-role",
        { memberId: member.id, role: "editor", organizationId: shared.id },
        ownerCookie,
      );
      expect(reRoled.ok).toBe(true);

      const removed = await jsonPost(
        app,
        "/api/auth/organization/remove-member",
        { memberIdOrEmail: autor.email, organizationId: shared.id },
        ownerCookie,
      );
      expect(removed.ok).toBe(true);
    } finally {
      await database.close();
    }
  });
});

describe("personal workspace rollback", () => {
  it("lets the same person sign up again after a failed sign-up, with one personal workspace", async () => {
    const database = createDatabase("");
    await database.migrate();
    const app = createApp();
    mountAuth(app, createAuth(database));
    try {
      await database.execute(
        "CREATE FUNCTION fail_membership() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'membership failed'; END; $$ LANGUAGE plpgsql",
      );
      await database.execute(
        "CREATE TRIGGER fail_membership BEFORE INSERT ON member FOR EACH ROW EXECUTE FUNCTION fail_membership()",
      );
      const failed = await signup(app, owner);
      expect(failed.status).toBeGreaterThanOrEqual(400);

      await database.execute("DROP TRIGGER fail_membership ON member");
      await database.execute("DROP FUNCTION fail_membership()");
      const retried = await signup(app, owner);
      expect(retried.ok).toBe(true);

      const workspaces = (await (await listWorkspaces(app, sessionCookie(retried))).json()) as {
        personal?: boolean;
      }[];
      expect(workspaces).toHaveLength(1);
      expect(must(workspaces[0]).personal).toBe(true);
    } finally {
      await database.close();
    }
  });

  it("rejects the sign-up and leaves no user when the workspace creation fails", async () => {
    const database = createDatabase("");
    await database.migrate();
    const app = createApp();
    mountAuth(
      app,
      createAuth(database, {
        createPersonalWorkspace: () => Promise.reject(new Error("workspace creation failed")),
      }),
    );
    try {
      const response = await signup(app, owner);

      expect(response.status).toBeGreaterThanOrEqual(400);
      const users = await userRows(database);
      expect(users.rows).toHaveLength(0);
    } finally {
      await database.close();
    }
  });
});
