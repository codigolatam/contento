# D008: Evidencia de soporte en eventos con snapshot

## Estado

Aceptada

## Contexto

La puerta de maduración exige un soporte —al menos un recurso
ligado— pero la relación pieza↔recurso es viva: el recurso puede
desligarse o borrarse después de la aprobación, y borrarlo elimina
el documento con sus relaciones. Sin más, la evidencia de por qué
una pieza avanzó desaparece con el soporte, y el rastro que el
producto promete en el archivo queda en contradicción con el
borrado físico.

## Decisión

El evento de aprobación de la idea lleva un snapshot del soporte
que cumplía la puerta —ids, títulos y número de recursos—, y
ligar, desligar y borrar recursos registran evento con snapshot
del recurso afectado: su id, su título y su cuerpo.

## Justificación

La relación viva puede morir; el rastro no. Los snapshots permiten
reconstruir con qué soporte fue aprobada una pieza aunque los
recursos hayan cambiado o desaparecido, y resuelven la
contradicción sin prohibir el borrado ni retener documentos
muertos. A cambio, los eventos de soporte cargan datos denormados
que hay que mantener al escribirlos —el snapshot es deliberado,
no derivable—.

## Referencias

- `docs/proposals/002-pipeline-editorial/propuesta.md`
- `docs/epics/002-pipeline-editorial.md`
- `docs/prd/002-pipeline-editorial.md`
