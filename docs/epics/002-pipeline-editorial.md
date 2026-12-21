# Pipeline editorial con puertas

## Estado

[x] Planificada | [ ] Completada

## Objetivo

Una pieza puede recorrer el pipeline `propuesta → idea aprobada →
en redacción → lista` con puertas humanas verificables,
retrocesos con motivo, descarte terminal con archivo consultable
y documentos del workspace (`recurso`, `manuscrito`); toda
transición queda registrada con su actor en un rastro que
permite reconstruir por qué la pieza avanzó, se frenó o murió.

## Alcance

- **Dentro:** la resolución de actor (sesión o clave de API hacia
  workspace), el modelo pieza/documento/enlace, las dos puertas
  humanas con congelación, los retrocesos y la reapertura con
  descongelado, el descarte terminal con su vista de archivo, el
  kanban, la ficha de maduración, la vista de redacción, la sección
  de recursos del workspace y la copia en Markdown del manuscrito de
  una pieza `lista`.
- **Fuera:** series (arcos editoriales), workflow configurable,
  informe de revisión como entidad, nota de revisión, versionado del
  manuscrito, edición simultánea del manuscrito, restaurar piezas
  descartadas, brief (propuesta 003), biblioteca de recursos con carga
  de
  archivos, exportación a destinos y la pantalla de acceso
  (tarea 009, previa). La revisión del texto ocurre fuera del
  sistema en esta épica —no hay acción ni entidad de revisión—;
  los eventos de escritura del manuscrito dan traza del trabajo,
  aunque no distinguen si un cambio fue revisión o redacción por
  partes.

## Piezas

- [ ] docs/tasks/010-modelo-y-api-pipeline.md — Modelo y API del
  pipeline editorial
- [ ] docs/tasks/014-kanban-y-ficha.md — Kanban del pipeline y
  ficha de maduración
- [ ] docs/tasks/011-escribir-el-borrador.md — Escribir el
  borrador: de `idea aprobada` a `lista`
- [ ] docs/tasks/012-retroceso-y-descarte.md — Retroceso,
  reapertura y descarte
- [ ] docs/tasks/013-seccion-recursos.md — Sección de recursos
  del workspace

## Plan técnico

- **Orden:** 010 → 014 → 011 → {012, 013}. La tarea 013 va después
  de la 011: el valor principal es escribir, y la creación inline de
  recursos en 014 cubre los recorridos de madurez. 009 es prerrequisito
  previo de las superficies (014).
- **Dependencias:** 010 sienta la resolución de actor, el modelo
  y la primera puerta; 014 monta la primera superficie con datos
  sobre esa API; 011 reutiliza la ficha congelada en la vista de
  redacción; 012 cierra los movimientos hacia atrás y expone el
  rastro de la pieza por la API; 013 solo necesita la API de
  recursos y enlaces.
- **Decisiones transversales (ya tomadas):**
  - La resolución de actor —persona por sesión o agente por clave
    de API, ambas hacia workspace— es infraestructura transversal
    que nace en 010; todas las rutas de dominio se montan sobre
    ella.
  - El `documento` lleva un `tipo` (`recurso`, `manuscrito`) que
    declara su función, no su fase; diseñado pensando en el
    versionado que la propuesta 003 añadirá.
  - El enum de estados incluye `descartada` desde el principio.
  - La ficha en `propuesta` es la pantalla de maduración.
  - Congelación: los campos al aprobar la idea, el manuscrito al
    aprobar el borrador; los recursos nunca se congelan.
  - Puertas y movimientos hacia atrás o descarte: solo actor de
    sesión (cualquier miembro del workspace; `403` a clave de
    API). Todo lo demás lo puede hacer el agente. Quitar el soporte de
    una pieza aprobada, incluido borrar un recurso que la sostiene,
    también exige sesión.
  - Cada transición y el alta quedan en el rastro de la pieza con
    su actor; retroceso, reapertura y descarte llevan motivo.
  - `empezar_redaccion` es idempotente y solo opera desde
    `idea aprobada`.
  - La madurez `n/4` la calcula el servidor.
  - El editor del manuscrito es un `textarea` plano.
  - Aprobar el borrador deja en el rastro el texto aprobado tal como
    estaba.
  - Editar un recurso ligado deja en el rastro su versión anterior,
    igual que ligar, desligar y borrar.
  - La copia en Markdown de una pieza `lista` no cambia su estado.

## Criterio de cierre

Las cinco tareas completadas. Una pieza real recorre el ciclo
entero por la interfaz y por la API: el agente la prepara y la
escribe, la persona aprueba ambas puertas, un encuadre erróneo se
corrige por retroceso conservando el texto, una `lista` se reabre
para una errata y una pieza descartada sale al archivo con su motivo
y rastro; los recursos se comparten entre piezas desde la
sección. Una pieza `lista` se copia en Markdown para su canal. El
rastro permite reconstruir con qué soporte y con qué texto fue
aprobada aunque los recursos hayan cambiado o desaparecido.

## Revisión

- Usuario: 2026-11-23 — Aprueba
