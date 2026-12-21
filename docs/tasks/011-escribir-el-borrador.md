# Escribir el borrador: de `idea aprobada` a `lista`

## Estado

[ ] Pendiente

## Tipo

desarrollo

## Objetivo

El segundo corte: completar el pipeline hacia adelante. «Empezar
redacción» crea —o retoma— el `manuscrito` de la pieza, el editor
lo escribe junto a la ficha congelada y «Aprobar borrador» lo
congela materializando `lista` —«lista para exportar»—.

## Dependencias

- 010 (la API del pipeline)
- 014 (la ficha congelada que se muestra junto al editor)

## Entrada

- Modelo y API del pipeline (tarea 010): `document.piece_id`
  preparado para el manuscrito, eventos con `workspace_id`;
  kanban y ficha de la pieza (tarea 014).

## Resultado esperado

- API: `empezar_redaccion` con su matriz exacta —desde
  `idea aprobada` crea el manuscrito ligado a la pieza por
  `document.piece_id` y la mueve a `en redacción`; en
  `en redacción` es un no-op idempotente que devuelve el
  manuscrito existente; en `propuesta`, `lista` o `descartada`
  devuelve `409`—; escribir el cuerpo del manuscrito (rechazada
  si está congelado); `aprobar_borrador` —congela el documento,
  puerta humana, y el evento con actor guarda el texto aprobado tal como
  estaba—. Cada transición registra su
  evento con el actor.
- El manuscrito es propiedad de la pieza: relación directa
  uno-a-uno protegida por el esquema —unique parcial—, nunca
  desligable; no entra en la tabla de enlace de recursos ni en
  los endpoints de enlaces.
- El título del manuscrito nace copiando el tema de la pieza y se
  mantiene sincronizado: cambiar uno cambia el otro —en el MVP el
  título no se edita por separado; editar el tema actualiza el
  título del manuscrito—.
- Cada actualización del cuerpo del manuscrito registra un evento
  —traza del trabajo de escritura, sin distinguir si un cambio
  fue revisión o redacción por partes—.
- Copia en Markdown: en una pieza `lista`, cualquier actor obtiene el
  manuscrito con su título, en Markdown, para llevarlo a su canal. La
  acción no cambia el estado.
- Acción «Empezar redacción» en la ficha: cualquier actor puede
  ejecutarla, incluido el agente.
- Vista de redacción: editor del manuscrito con la ficha de la
  idea —campos congelados— visible junto al texto. El editor es
  un `textarea` plano —sin editor rico ni dependencias nuevas—.
- «Aprobar borrador» congela la edición y pasa la pieza a
  `lista`; la revisión cicla dentro de `en redacción` sin cambiar
  de estado y ocurre fuera del sistema —queda declarado así en la
  superficie—.
- La lectura de la pieza proyecta el modelo editorial: el detalle
  expone `resources` y `manuscript` como conceptos separados —no un
  array genérico de documentos— y el manuscrito tiene sus propios
  endpoints en lugar del CRUD genérico.

## Criterios de calidad

- `empezar_redaccion` nunca crea un segundo manuscrito para la
  misma pieza —la unicidad la respalda el esquema, no solo la
  transacción—; la matriz completa de estados queda cubierta en
  la suite: `idea aprobada` crea, `en redacción` no-op,
  `propuesta`/`lista`/`descartada` `409`.
- El documento congelado rechaza escritura por UI y por API.
- `aprobar_borrador` devuelve `403` a una clave de API, cubierto
  en la suite; escribir y empezar la redacción los puede hacer el
  agente.
- Las transiciones inexistentes (`propuesta → lista` directo) se
  rechazan.
- Las actualizaciones del manuscrito registran evento, cubierto
  en la suite.
- El título del manuscrito se mantiene sincronizado con el tema,
  cubierto en la suite.
- La copia en Markdown devuelve el título y el texto de una pieza
  `lista` y no cambia su estado, cubierto en la suite.

## Procedimiento sugerido

1. Endpoints de redacción: empezar/retomar, escribir el cuerpo,
   aprobar el borrador —con la matriz de estados— y la copia en
   Markdown.
2. Vista de redacción con la ficha congelada junto al editor.
3. Suite: el ciclo redacción→lista, la unicidad del manuscrito,
   los `403` y los eventos de escritura.

## Revisión

- Subagente: [fecha] — [Aprueba | Solicita cambios]
- Usuario (ejecución): [fecha] — [Aprueba | Solicita cambios]
- Usuario (cierre): [fecha] — [Aprueba | Solicita cambios]
