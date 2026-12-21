# Retroceso, reapertura y descarte

## Estado

[ ] Pendiente

## Tipo

desarrollo

## Objetivo

El tercer corte: el pipeline completo en ambos sentidos. La pieza
puede volver a `propuesta` descongelando sus campos, una `lista`
puede reabrir su manuscrito para correcciones, y cualquier estado
puede descartarse al archivo —todos movimientos humanos con
motivo registrado.

## Dependencias

- 011

## Entrada

- Ciclo de vida hacia adelante completo (tareas 010 y 011).

## Resultado esperado

- API: `retroceder` (`idea aprobada` o `en redacción` →
  `propuesta`: descongela los campos, motivo, conserva el
  manuscrito editable), `reabrir` (`lista → en redacción`:
  descongela el documento, motivo), `descartar` (estado terminal
  desde cualquier estado, motivo, retira la pieza y su manuscrito
  al archivo) y el listado del archivo.
- Los motivos son obligatorios y no vacíos —recortados, con
  longitud razonable—; su ausencia devuelve 400.
- `descartada` es totalmente inmutable: editar campos, ligar o
  desligar recursos y escribir el manuscrito se rechazan sobre
  piezas descartadas —la guarda vive en el dominio, no solo en
  `fields_frozen`—.
- Al descartar, los recursos ligados sobreviven en el workspace y
  el enlace queda como parte del rastro; si el recurso se borra
  después, el rastro sobrevive en los eventos con snapshot.
- Los tres movimientos exigen actor de sesión: `403` a clave de
  API.
- Acciones humanas con captura de motivo en la ficha y en la
  vista de redacción; descartar pide además una confirmación antes de
  aplicarse; vista de archivo con las piezas
  descartadas, su motivo y su rastro consultables —expone por
  HTTP el listado de eventos que `listEvents` ya ofrece en base
  de datos—.
- El rastro es consultable también en piezas activas —el archivo
  solo cubre las descartadas—: endpoint de eventos de la pieza y
  vista de actividad mínima en la ficha.
- Tras un retroceso, la ficha vuelve a ser la pantalla de
  maduración con campos editables y permite abrir el manuscrito
  conservado mientras la pieza está en `propuesta`; al re-aprobar
  y «Empezar redacción» se retoma ese manuscrito.

## Criterios de calidad

- Retroceso, reapertura y descarte registran evento con actor y
  motivo.
- El manuscrito de una pieza devuelta conserva su texto y sigue
  editable mientras la pieza está en `propuesta`.
- Una pieza `lista` que necesita reencuadre hace los dos gestos
  —reabrir, retroceder— con sus dos motivos: el grafo lo exige.
- `descartada` rechaza toda mutación posterior —estado, campos,
  relaciones y manuscrito—, cubierto en la suite; la vista de
  archivo la muestra con su rastro.
- El rastro de una pieza activa es consultable, cubierto en la
  suite.

## Procedimiento sugerido

1. Endpoints de retroceso, reapertura, descarte, archivo y
   eventos de la pieza, con sus permisos de sesión y la guarda de
   inmutabilidad terminal.
2. Acciones con captura de motivo en la ficha y en la vista de
   redacción; vista de archivo y actividad.
3. Suite: los tres movimientos, la recongelación, la conservación
   del manuscrito, la terminalidad total del descarte y la
   lectura del rastro.

## Revisión

- Subagente: [fecha] — [Aprueba | Solicita cambios]
- Usuario (ejecución): [fecha] — [Aprueba | Solicita cambios]
- Usuario (cierre): [fecha] — [Aprueba | Solicita cambios]
