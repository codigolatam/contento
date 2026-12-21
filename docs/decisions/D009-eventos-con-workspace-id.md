# D009: Los eventos llevan workspace_id

## Estado

Aceptada

## Contexto

El evento de la fundación registraba entidad, acción y actor, pero
no el workspace en que ocurrió. Con el pipeline editorial los
eventos se cuelgan siempre de piezas —que sí conocen su
workspace—, así que la dimensión era derivable; la alternativa era
añadir la columna ahora o resolverla indirectamente para siempre.

## Decisión

Todo evento registra el `workspace_id` en que ocurrió.

## Justificación

El workspace es la frontera de tenant: análisis posterior y una
vista de auditoría del workspace —actividad de personas y agentes
acotada al espacio— necesitan la dimensión de forma directa.
Añadirla ahora, antes de que exista historia que rellenar, evita
una migración de datos inferida después; el coste es una columna
más que cada emisor ya conoce al registrar.

## Referencias

- `docs/domains/001-identidad-y-tenancy.md`
- `docs/epics/002-pipeline-editorial.md`
