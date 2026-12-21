# D010: La API proyecta el modelo editorial, no el de almacenamiento

## Estado

Aceptada

## Contexto

Internamente el documento es una entidad única discriminada por
tipo (D005), pero la primera API lo exponía tal cual: endpoints
genéricos de documentos y un array indiferenciado en el detalle de
la pieza. Esa proyección invitaba a tratar el manuscrito como un
recurso más —de hecho el borrado genérico podía alcanzarlo— y
obligaba a cada consumidor, incluidos los agentes, a conocer la
taxonomía interna y filtrar por tipo.

## Decisión

La API pública habla el lenguaje del dominio: el detalle de la
pieza expone `resources` y `manuscript` como conceptos separados,
los recursos viven bajo `/api/resources` y el manuscrito tiene sus
propios endpoints en lugar del CRUD genérico.

## Justificación

La tabla única con tipo es una buena decisión de almacenamiento
—comparte workspace, congelación y versionado— pero no tiene por
qué ser el modelo público. Proyectar el modelo editorial mantiene
el ciclo de vida de cada tipo concentrado en sus propios endpoints
y evita que los consumidores se acoplen a detalles de
persistencia; cuando lleguen nuevos tipos, cada uno exigirá
decidir su proyección en lugar de heredar un CRUD genérico que no
le aplica.

## Referencias

- `docs/decisions/D005-documentos-con-tipo.md`
- `docs/decisions/D007-manuscrito-propiedad-de-la-pieza.md`
- `docs/epics/002-pipeline-editorial.md`
