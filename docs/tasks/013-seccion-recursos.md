# Sección de recursos del workspace

## Estado

[ ] Pendiente

## Tipo

desarrollo

## Objetivo

La biblioteca de material de soporte: una sección del workspace
que lista los recursos con las piezas que sostienen, y donde
crearlos, editarlos, ligarlos, desligarlos y borrarlos respetando
la regla post-puerta.

## Dependencias

- 010

## Entrada

- API de recursos y del enlace pieza↔recurso (tarea 010), con los
  eventos de soporte ya registrados.

## Resultado esperado

- API bajo `/api/resources`: listar los recursos del workspace con
  sus relaciones —mostrando de cada pieza sostenida lo necesario
  para reconocerla, no solo su id— y editar el recurso —título y
  nota— (crear, ligar, desligar y borrar ya existen desde la
  tarea 010).
- La edición respeta la misma regla que la creación: ni título ni
  nota pueden quedar vacíos.
- Editar un recurso ligado registra en el rastro de cada pieza que lo
  sostiene su versión anterior.
- Sección que lista los recursos mostrando todas las piezas que
  cada uno sostiene.
- Creación desde la sección, suelta o ya ligada a una pieza.
- Edición, ligado, desligado y borrado del recurso desde la
  sección, con las reglas de la API reflejadas en la superficie:
  quitar soporte de una pieza aprobada solo se ofrece a actores
  de sesión.
- Borrar un recurso elimina el documento con sus relaciones
  vivas; la superficie comunica que el rastro de las piezas
  conserva el snapshot.

## Criterios de calidad

- Un recurso compartido muestra todas sus piezas de forma
  reconocible —tema visible, no solo ids—.
- La superficie no ofrece desligar ni borrar soporte de pieza
  aprobada sin sesión, coherente con la API.
- Borrar un recurso elimina el documento con sus relaciones.
- Editar un recurso ligado deja su versión anterior en el rastro,
  cubierto en la suite.
- La interfaz usa solo tokens de la guía de estilo.

## Procedimiento sugerido

1. Endpoints de listado de recursos con relaciones enriquecidas y
   de edición.
2. Sección con lista, creación, edición y gestión de relaciones.
3. Suite de la superficie y sus reglas de permiso por estado de
   la pieza.

## Revisión

- Subagente: [fecha] — [Aprueba | Solicita cambios]
- Usuario (ejecución): [fecha] — [Aprueba | Solicita cambios]
- Usuario (cierre): [fecha] — [Aprueba | Solicita cambios]
