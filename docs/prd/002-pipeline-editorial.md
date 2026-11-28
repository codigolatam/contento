# PRD — Pipeline editorial con puertas

El trabajo editorial vive disperso sin estado comprobable: una
idea a medio madurar pesa lo mismo que una pieza comprometida.
Este conjunto da a cada pieza un pipeline de estados con puertas
verificables donde solo una persona confirma los avances —la
máquina prepara y escribe, la persona decide y retira—.

## Usuarios

- El autor que usa Contento, por la interfaz con sesión.
- Sus colaboradores en el workspace, cualquier miembro con sesión
  puede confirmar puertas.
- Sus agentes, cada uno con su clave de API: preparan y escriben,
  nunca confirman. En el MVP toda clave válida del workspace tiene
  permiso amplio implícito para ese trabajo.

## Casos de uso

- **CU-1 — Crear una pieza:** una persona desde el kanban o un
  agente por la API crea una pieza con un tema provisional que la
  nombra; nace en `propuesta` y la tarjeta lo muestra.
- **CU-2 — Madurar la idea:** en la ficha de la pieza se
  consolidan el tema, la pregunta del lector, el ángulo y al
  menos un recurso ligado; la tarjeta muestra la madurez `n/4`
  mientras la pieza sigue en `propuesta`.
  - Borde: aprobar con requisitos faltantes devuelve la
    enumeración de lo que falta, sin cambio de estado.
  - Borde: el recurso exige título y nota no vacíos; un título
    sin contenido no es soporte suficiente.
- **CU-3 — Aprobar la idea:** un miembro con sesión confirma; el
  servidor verifica los cuatro requisitos, congela tema, pregunta
  y ángulo, y el evento guarda un snapshot del soporte —ids,
  títulos y número de recursos— como evidencia de por qué avanzó.
  - Borde: una clave de API recibe `403` —solo personas
    aprueban—.
- **CU-4 — Escribir el borrador:** cualquier actor inicia la
  redacción —se crea el `manuscrito` de la pieza, relación
  directa uno-a-uno y permanente— y escribe junto a la ficha
  congelada; la revisión cicla dentro de `en redacción` sin
  cambiar de estado y ocurre fuera del sistema. Cada
  actualización del manuscrito registra un evento.
  - Variante: «Empezar redacción» en `idea aprobada` crea el
    manuscrito —o retoma el conservado—; invocado en
    `en redacción` es un no-op idempotente; en `propuesta`,
    `lista` o `descartada` se rechaza.
- **CU-5 — Aprobar el borrador:** un miembro con sesión congela
  el manuscrito; la pieza queda `lista`, lista para exportar.
- **CU-6 — Devolver una pieza a maduración:** un miembro con
  sesión devuelve una `idea aprobada` o `en redacción` a
  `propuesta` con su motivo —obligatorio y no vacío—; los campos
  se descongelan y el manuscrito se conserva, editable mientras
  la pieza está en `propuesta`; al re-aprobar, «Empezar
  redacción» retoma ese mismo manuscrito en lugar de crear otro.
- **CU-7 — Reabrir una pieza lista:** un miembro con sesión
  devuelve una `lista` a `en redacción` con su motivo; el
  manuscrito se descongela para correcciones.
  - Variante: reencuadrar una `lista` exige los dos gestos
    —reabrir y retroceder—, cada uno con su motivo.
- **CU-8 — Descartar una pieza:** un miembro con sesión descarta
  desde cualquier estado con su motivo; es terminal y
  totalmente inmutable —ni campos, ni relaciones, ni manuscrito
  admiten mutación—. La pieza sale del kanban junto a su
  manuscrito y queda consultable en la vista de archivo con su
  rastro. Los
  recursos ligados sobreviven en el workspace y la relación queda
  como parte del rastro; si el recurso se borra después, el
  rastro sobrevive en los eventos con snapshot.
- **CU-9 — Gestionar recursos:** en la sección de recursos del
  workspace o inline en la ficha; los recursos se crean sueltos o
  ya ligados, se comparten entre piezas y se listan con las
  piezas que sostienen. Ligar, desligar y borrar registran evento
  con snapshot del recurso.
  - Borde: quitar el soporte de una pieza ya aprobada exige actor
    de sesión; ligar sigue libre tras la puerta.
  - Borde: borrar un recurso elimina el documento con sus
    relaciones vivas; el rastro sobrevive en los eventos.

## Comportamiento esperado

- **Pipeline:** los estados son fijos —`propuesta`,
  `idea aprobada`, `en redacción`, `lista`— más `descartada`
  terminal e inmutable; las transiciones inexistentes se
  rechazan.
- **Puertas:** solo un miembro con sesión confirma las dos
  aprobaciones, los retrocesos, las reaperturas, los descartes y
  quitar soporte de una pieza aprobada; el agente hace todo lo
  demás —crear, rellenar, ligar, empezar la redacción y
  escribir—.
- **Congelación:** los campos de la idea al aprobarla, el
  manuscrito al aprobar el borrador; los recursos nunca se
  congelan.
- **Rastro:** toda transición, el alta de la pieza, las
  mutaciones de soporte y las actualizaciones del manuscrito
  registran evento con actor y workspace; retroceso,
  reapertura y descarte llevan motivo no vacío. El rastro es
  consultable en cualquier pieza, activa o archivada.
- **Documentos:** cada documento del workspace lleva un tipo que
  declara su función —`recurso`, `manuscrito`—; la fase la llevan
  la congelación y el estado. El manuscrito es uno por pieza,
  propiedad directa y permanente; su título nace copiando el tema
  y se mantiene sincronizado: cambiar uno cambia el otro.
- **Kanban:** cuatro columnas —la última se nombra «lista para
  exportar»— con tarjetas que muestran el tema provisional y, en
  `propuesta`, la madurez `n/4` servida por el servidor. La
  interfaz muestra siempre el workspace efectivo.

## Criterios de éxito

Una pieza real recorre el ciclo entero por la interfaz: el agente
la prepara y escribe, una persona aprueba las dos puertas, un
encuadre erróneo se corrige por retroceso conservando el texto y
una pieza muerta sale al archivo con su motivo y rastro intactos.
El rastro permite reconstruir con qué soporte fue aprobada aunque
los recursos hayan cambiado o desaparecido.

## Fuera de alcance

- Series (arcos editoriales), workflow configurable, calendario y
  notificaciones.
- Informe de revisión como entidad, comentarios anclados,
  versionado del manuscrito y brief (propuesta 003); la revisión
  del texto ocurre fuera del sistema en esta épica.
- Biblioteca de recursos con carga de archivos —el recurso es
  texto: título y nota, ambos obligatorios—.
- Analítica de etapa y destinos de exportación.
