# Identidad y tenancy

## Propósito

Identificar a las personas y a los agentes que trabajan en Contento y delimitar el espacio de trabajo al que pertenece cada uno. Cubre las cuentas, los workspaces con sus roles, las invitaciones, las claves de agente y el registro de eventos.

## Referencia del modelo

Estado: modelo declarado en la propuesta 001 y en el PRD `docs/prd/001-fundacion.md`. Todos los conceptos del modelo existen en código; el evento tiene productores en el pipeline y lectura por API para las piezas (`GET /api/pieces/:id/events`).

- **Lenguaje ubicuo:**
  - **Cuenta:** persona o agente con identidad propia que accede al sistema con correo y contraseña.
    - Ancla: `src/server/schema.ts` (tablas `user`, `session`, `account` y `verification`, generadas por el CLI), `src/server/auth.ts` (`createAuth`, `mountAuth`)
  - **Workspace:** frontera de tenant. Agrupa miembros, roles y datos de trabajo.
    - Ancla: `src/server/schema.ts` (tabla `organization`), `src/server/auth.ts` (plugin `organization` de better-auth en `createAuth`)
  - **Workspace personal:** workspace que se crea al registrar una cuenta. Es la identidad de la cuenta: lleva su nombre, puede renombrarse, no puede eliminarse y no admite invitaciones de ningún rol. La colaboración se hace en workspaces compartidos.
    - Ancla: `src/server/schema.ts` (campo `personal` de `organization`), `src/server/auth.ts` (`createPersonalWorkspace` en `databaseHooks.user.create.before`, `createOwnerMembership` en `account.create.before`, `organizationHooks.beforeDeleteOrganization`)
  - **Rol:** permiso de un miembro dentro de un workspace. Por defecto, `owner`, `admin` y `member`; el dominio añade `autor` y `editor`.
    - Ancla: `src/server/auth.ts` (`createAccessControl` y `roles`, permisos declarados por recurso)
  - **Invitación:** solicitud por correo para unirse a un workspace con un rol. Caduca.
    - Ancla: `src/server/schema.ts` (tabla `invitation`), endpoints `/api/auth/organization/*` del plugin
  - **Clave de agente:** credencial de API ligada a un workspace, con permisos propios.
    - Ancla: `src/server/schema.ts` (tabla `apikey`, `referenceId` al workspace), `src/server/auth.ts` (plugin `apiKey` con `references: "organization"`, permisos asignables solo por `auth.api`), `drizzle/0002_api-keys.sql`
  - **Evento:** hecho registrado de solo inserción. Tiene entidad, tipo con formato `entidad.accion`, actor, instante y datos.
    - Ancla: `src/server/schema.ts` (tabla `event`, `id` `bigserial` como orden de inserción, `data` `jsonb`), `src/server/events.ts` (`recordEvent`, `listEvents`), `drizzle/0003_acoustic_vanisher.sql`
- **Entidades / estado:**
  - Cuenta, Workspace, Miembro (cuenta + rol en un workspace), Invitación (pendiente, aceptada, caducada), Clave de agente, Evento.
  - Ancla: `src/server/schema.ts` para la cuenta, el workspace (`organization`), el miembro (`member`), la invitación (`invitation`), la clave de agente (`apikey`) y el evento (`event`).
- **Invariantes:**
  - Toda cuenta tiene exactamente un workspace personal, creado dentro del mismo registro. Si la creación falla, el registro no se completa.
    - Ancla: `src/server/auth.ts` (`createPersonalWorkspace` en `user.create.before` y `createOwnerMembership` en `account.create.before`, dentro de la transacción del registro con `transaction: true`; `user.personal_workspace_id` es `NOT NULL`), verificado en `src/server/workspaces.test.ts`
  - Un usuario aparece como máximo una vez en cada workspace, con un único rol.
    - Ancla: `src/server/schema.ts` (índice único `member_organization_user_unique`), `src/server/auth.ts` (`createOwnerMembership` es idempotente), verificado en `src/server/workspaces.test.ts`
  - El workspace personal no se puede eliminar; sí se puede renombrar.
    - Ancla: `src/server/auth.ts` (`organizationHooks.beforeDeleteOrganization` rechaza cuando `personal`), verificado en `src/server/workspaces.test.ts`
  - Un workspace personal no admite invitaciones de ningún rol: ni miembros ni owners adicionales.
    - Ancla: `src/server/auth.ts` (`organizationHooks.beforeCreateInvitation`), verificado en `src/server/workspaces.test.ts` («personal workspace invitations») y `src/server/pipeline.test.ts`.
  - Un miembro no lee datos de otro workspace.
    - Ancla: `src/server/workspaces.test.ts` (rechazo de `get-full-organization` ajeno y `listOrganizations` solo propias)
  - Una invitación caducada no se acepta.
    - Ancla: `src/server/workspaces.test.ts` (invitación con `expiresAt` pasado rechazada)
  - Una clave de agente pertenece a un workspace y solo tiene los permisos concedidos; eliminar el workspace elimina sus claves.
    - Ancla: `src/server/auth.ts` (`apiKey({ references: "organization" })` liga `referenceId` al workspace; `checkOrgApiKeyPermission` exige membresía y el permiso `apiKey`; `deleteWorkspaceApiKeys` en `organizationHooks.beforeDeleteOrganization` hace la cascada), verificado en `src/server/api-keys.test.ts`
  - Un evento no se edita ni se borra, y su tipo cumple el formato `entidad.accion`.
    - Ancla: `src/server/events.ts` (la superficie exportada es solo `recordEvent` y `listEvents`; `eventTypePattern` valida el formato —dos segmentos en minúsculas unidos por punto—), verificado en `src/server/events.test.ts` para el formato del tipo y el descarte de eventos de una transacción revertida; la ausencia de operaciones de edición o borrado no tiene prueba y se apoya en la superficie del módulo
- **Operaciones:**
  - Registrar cuenta (crea su workspace personal), acceder, cerrar sesión.
    - Ancla: `src/server/auth.ts` (`mountAuth`, rutas `/api/auth/*`; el workspace personal en `databaseHooks.user.create.before` y su membresía en `databaseHooks.account.create.before`), verificado en `src/server/auth.test.ts` y `src/server/workspaces.test.ts`.
  - Crear workspace, invitar miembro, aceptar invitación, asignar rol.
    - Ancla: endpoints `/api/auth/organization/*` del plugin, verificado en `src/server/workspaces.test.ts`. Sin envío de correo: la invitación se crea dirigida a un correo y el invitado la acepta autenticado.
  - Crear, listar, verificar y eliminar clave de agente.
    - Ancla: endpoints `/api/auth/api-key/*` del plugin (`verify` no se enruta por HTTP —es server-only— y corre por `auth.api.verifyApiKey`), verificado en `src/server/api-keys.test.ts`.
  - Registrar evento y consultar los eventos de una entidad en orden cronológico.
    - Ancla: `src/server/events.ts` (`recordEvent` —única vía de escritura, acepta el handle transaccional para confirmar evento y cambio juntos—; `listEvents`), verificado en `src/server/events.test.ts`.

## Explicación del dominio

El dominio responde a quién actúa y en qué espacio. Todo lo demás de Contento —piezas, briefs, pipeline— se apoya en esa respuesta: el workspace es la frontera de tenant y el rol determina qué puede hacer cada miembro. Por eso la identidad y el tenant se fijan antes que cualquier entidad editorial.

- **Fronteras:**
  - Dentro: cuentas, workspaces, roles, invitaciones, claves de agente y el registro de eventos como infraestructura.
  - Fuera: contenido editorial (piezas, series, briefs, borradores), que pertenece a los dominios de las propuestas 002 y 003; el servidor MCP, que es la propuesta 004; la infraestructura de persistencia, que es la tarea 002 y no define modelo.
  - Relaciones: el dominio editorial consulta el rol del miembro para autorizar sus operaciones. El registro de eventos recibe hechos de todos los dominios, pero no los interpreta.
- **Decisiones relevantes:**
  - `docs/decisions/D001-stack-componible.md` — Hono, Drizzle, better-auth y React.
  - `docs/decisions/D002-pglite-desarrollo-postgres-produccion.md` — un único esquema `pg-core`, PGlite en desarrollo y pruebas, Postgres en producción.

## Estado de salud

- Última revisión: 2026-12-21
- Divergencias conocidas:
  - Las cuentas, los workspaces (con el personal y sus roles `autor`/`editor`), las invitaciones, la clave de agente y el evento existen en código (`organization`, `member`, `invitation`, `apikey` y `event` en `src/server/schema.ts`; plugins `organization` y `apiKey` con sus hooks en `src/server/auth.ts`; `recordEvent`/`listEvents` en `src/server/events.ts`; verificado en `src/server/workspaces.test.ts`, `src/server/api-keys.test.ts` y `src/server/events.test.ts`). El evento ya tiene productores (`/api/pieces`, `/api/resources`) y lectura por API para las piezas (`GET /api/pieces/:id/events`); el borrado de un recurso suelto se registra en el propio recurso, sin ruta de lectura.
