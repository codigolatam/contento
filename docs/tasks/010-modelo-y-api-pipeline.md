# Modelo y API del pipeline editorial

## Estado

[ ] Pendiente

## Tipo

desarrollo

## Objetivo

El cimiento del pipeline, solo servidor: la resolución del actor
—sesión o clave de API hacia workspace— que hoy no existe, el
montaje de rutas de dominio sobre la base de datos, el modelo de
piezas, los documentos `recurso` y sus enlaces, y la primera
puerta humana. Toda superficie posterior consume esta API.

## Dependencias

- Ninguna de tareas: la resolución de actor usa `session`,
  `member` y `apikey` de la fundación.

## Entrada

- Esquema drizzle actual (`src/server/schema.ts`) con `event`,
  `member`, `session`, `apikey`.
- La propuesta, sección Solución: estados, primera puerta,
  recursos, permisos.
- `recordEvent`/`listEvents` de `events.ts` en base de
  datos; `createApp` sin acceso a DB hoy.

## Resultado esperado

- Resolución de actor: un middleware o utilidad compartida que
  identifica al actor —persona por sesión o agente por clave de
  API— y el workspace al que se aplica la petición; todas las
  rutas de dominio se montan sobre ella.
- Modelo: `pieza` (workspace, estado, tema, pregunta del lector,
  ángulo, campos congelados), `documento` (workspace, tipo
  —`recurso`, `manuscrito`: función, no fase—, título, cuerpo,
  congelado) y el enlace pieza↔recurso —solo recursos: el
  manuscrito es propiedad directa de su pieza, no una fila del
  enlace—. El documento lleva la referencia a su pieza para el
  manuscrito —columna preparada aquí, poblada en 011—. El enum de
  estados incluye `descartada` desde el principio aunque aún sea
  inalcanzable.
- API: crear pieza con `topic` obligatorio (nace en `propuesta`),
  editar campos antes de congelar —sin dejar el tema vacío—, crear
  recurso —título y nota obligatorios—, ligar, desligar y borrar, y
  la transición `aprobar` —que verifica los cuatro requisitos,
  enumera los faltantes, congela los campos y registra el evento
  con el actor y un snapshot del soporte: ids, títulos y número de
  recursos—.
- El alta de la pieza y cada transición registran su evento con
  el actor; ligar, desligar y borrar recursos registran evento con
  snapshot del recurso —el rastro no muere con el documento—.
  Los eventos llevan `workspace_id` para análisis y auditoría del
  workspace.
- El borrado público de documentos se restringe a `recurso`: el
  manuscrito no tiene CRUD genérico y su ciclo depende de la pieza.
- La identidad no vacía se valida también en el dominio, no solo
  en el borde HTTP.
- Permisos en el servidor: `aprobar` exige actor de sesión
  (cualquier miembro; `403` a clave de API); desligar recursos de una
  pieza aprobada también, y borrar un recurso que sostenga alguna pieza
  aprobada. Ligar sigue libre tras la puerta; todo lo demás lo puede
  hacer el agente.
- Endpoints de lectura que la interfaz necesitará: listado de
  piezas con su madurez `n/4` calculada en el servidor y detalle
  de pieza con sus recursos y los requisitos que faltan.

## Criterios de calidad

- La puerta enumera los requisitos faltantes.
- Los campos congelados rechazan escritura por API.
- Cada `403` de clave de API —aprobar y quitar soporte de pieza
  aprobada— queda cubierto en la suite.
- La madurez `n/4` la calcula el servidor.
- El evento de aprobación lleva el snapshot del soporte; ligar,
  desligar y borrar recursos registran evento con snapshot.
- Un recurso sin nota no cuenta como soporte: la creación exige
  título y nota no vacíos.
- El borrado de documentos rechaza cualquier tipo que no sea
  `recurso`, cubierto en la suite.

## Procedimiento sugerido

1. Resolución de actor (sesión/clave → workspace) y montaje de
   rutas de dominio con acceso a la base de datos.
2. Esquema y migración de `pieza`, `documento` y el enlace.
3. API de piezas, recursos y enlaces con la frontera sesión/clave
   y el registro del evento de aprobación.
4. Suite: la puerta completa, los `403`, la congelación y el
   `n/4` servido.

## Notas

- La entidad `documento` nace aquí; la propuesta 003 la expande
  con versionado —declararlo en el diseño de la tabla evita
  duplicarla después.
- La resolución del workspace para una persona en sesión usa el
  mecanismo que el servidor ya ofrece (`activeOrganizationId` o
  equivalente). La forma concreta de resolverlo se define al planear
  la tarea.

## Revisión

- Subagente: [fecha] — [Aprueba | Solicita cambios]
- Usuario (ejecución): [fecha] — [Aprueba | Solicita cambios]
- Usuario (cierre): [fecha] — [Aprueba | Solicita cambios]
