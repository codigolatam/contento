# PRD — Pipeline editorial con puertas

El trabajo editorial vive disperso y sin estado comprobable: una
idea a medio madurar pesa lo mismo que una pieza comprometida.
Este conjunto da a cada pieza un pipeline de estados con puertas
verificables, en el que solo una persona confirma los avances: la
máquina prepara y escribe, la persona decide y retira.

## Usuarios

- El autor que usa Contento desde la interfaz, con sesión.
- Sus colaboradores en el workspace: cualquier miembro con sesión
  puede confirmar las puertas.
- Sus agentes, cada uno con su propia clave de API: preparan y
  escriben, pero nunca confirman ni frenan una pieza.

## Casos de uso

- **CU-1 — Crear una pieza:** una persona desde el kanban, o un
  agente, crea una pieza con un tema provisional que la nombra.
  Nace en `propuesta` y la tarjeta lo muestra.
- **CU-2 — Madurar la idea:** en la ficha de la pieza se consolidan
  el tema, la pregunta del lector, el ángulo y al menos un recurso
  ligado. La tarjeta muestra la madurez `n/4` mientras la pieza
  sigue en `propuesta`.
  - Borde: aprobar con requisitos faltantes indica qué falta, sin
    cambio de estado.
  - Borde: un recurso exige título y nota no vacíos; un título sin
    contenido no es soporte suficiente.
- **CU-3 — Aprobar la idea:** un miembro con sesión confirma. El
  sistema verifica los cuatro requisitos y congela el tema, la
  pregunta y el ángulo. Deja constancia del soporte que cumplía la
  puerta: qué recursos lo sostenían, con su título, y cuántos eran.
  - Borde: una clave de API no puede aprobar; solo lo hacen personas.
- **CU-4 — Escribir el borrador:** cualquier actor inicia la
  redacción. Se crea el manuscrito de la pieza, que le pertenece en
  exclusiva, y se escribe junto a los campos congelados. La revisión
  cicla dentro de `en redacción` sin cambiar de estado y ocurre fuera
  del sistema. Cada actualización del manuscrito queda en el rastro
  de la pieza.
  - Variante: «Empezar redacción» en `idea aprobada` crea el
    manuscrito o retoma el conservado. Invocado en `en redacción`
    no hace nada y devuelve el manuscrito existente. En `propuesta`,
    `lista` o `descartada` se rechaza.
- **CU-5 — Aprobar el borrador:** un miembro con sesión congela el
  manuscrito y la pieza queda `lista`, lista para exportar. Queda
  constancia del texto aprobado tal como estaba.
- **CU-6 — Devolver una pieza a maduración:** un miembro con sesión
  devuelve una `idea aprobada` o una `en redacción` a `propuesta`,
  con un motivo obligatorio y no vacío. Los campos se descongelan.
  El manuscrito se conserva y sigue editable mientras la pieza está
  en `propuesta`. Al volver a aprobar la idea, «Empezar redacción»
  retoma ese mismo manuscrito en lugar de crear otro.
- **CU-7 — Reabrir una pieza lista:** un miembro con sesión devuelve
  una `lista` a `en redacción` con su motivo. El manuscrito se
  descongela para correcciones.
  - Variante: reencuadrar una `lista` exige dos gestos, reabrir y
    retroceder, cada uno con su motivo.
- **CU-8 — Descartar una pieza:** un miembro con sesión descarta una
  pieza desde cualquier estado, con su motivo y tras confirmarlo. El
  descarte es terminal: ni los campos, ni sus vínculos con recursos,
  ni el manuscrito admiten cambios. La pieza sale del kanban junto a su
  manuscrito y queda consultable en el archivo, con su rastro. Sus
  recursos siguen en el workspace, y la relación queda como parte del
  rastro. Si un recurso se borra después, el rastro conserva lo que era.
- **CU-9 — Gestionar recursos:** desde la sección de recursos del
  workspace o desde la ficha de cada pieza. Un recurso puede crearse
  suelto o ya ligado a una pieza, se comparte entre piezas y se lista
  junto con las piezas que sostiene. Ligar, desligar, editar y borrar
  quedan en el rastro, con una copia del recurso tal como era.
  - Borde: quitar el soporte de una pieza ya aprobada exige actor de
    sesión; ligar sigue libre tras la puerta.
  - Borde: borrar un recurso lo quita de todas las piezas que lo
    sostenían; el rastro de esas piezas conserva su registro.
  - Borde: borrar un recurso que sostiene una pieza aprobada exige
    actor de sesión.
- **CU-10 — Copiar una pieza lista:** cualquier actor obtiene el
  manuscrito de una pieza `lista` en Markdown, con su título, para
  llevarlo a su canal. La pieza no cambia de estado.

## Comportamiento esperado

- **Pipeline:** los estados son fijos —`propuesta`, `idea aprobada`,
  `en redacción` y `lista`— más `descartada`, que es terminal. Las
  transiciones que no existen se rechazan.
- **Puertas:** solo un miembro con sesión confirma las dos
  aprobaciones, los retrocesos, las reaperturas, los descartes y la
  retirada de soporte de una pieza aprobada. El agente hace todo lo
  demás: crear, rellenar, ligar, empezar la redacción y escribir.
- **Congelación:** al aprobar la idea se congelan el tema, la
  pregunta y el ángulo; al aprobar el borrador se congela el
  manuscrito. «Congelar» significa que el campo pasa a solo lectura.
  Los recursos nunca se congelan.
- **Rastro:** cada pieza tiene un rastro que registra con su actor y
  su workspace toda transición, el alta de la pieza, los cambios de
  soporte y las actualizaciones del manuscrito. Retroceso, reapertura
  y descarte llevan un motivo no vacío. El rastro se consulta en
  cualquier pieza, activa o archivada.
- **Documentos:** los recursos son material de soporte que vive en el
  workspace y se comparte. El manuscrito es el texto de la pieza: hay
  uno por pieza, es permanente y se archiva con ella. Su título copia
  el tema y se mantiene sincronizado: cambiar uno cambia el otro. El
  texto es el mismo antes y después de aprobarse; lo que cambia es la
  congelación.
- **Kanban:** cuatro columnas, la última llamada «lista para
  exportar». Las tarjetas muestran el tema provisional y, mientras la
  pieza está en `propuesta`, la madurez `n/4`. La interfaz muestra
  siempre en qué workspace se opera.

## Criterios de éxito

Una pieza real recorre el ciclo entero desde la interfaz: el agente
la prepara y escribe, una persona aprueba las dos puertas, un
encuadre erróneo se corrige con un retroceso que conserva el texto,
y una pieza descartada sale al archivo con su motivo y su rastro
intactos, y una pieza lista se copia en Markdown para su canal. El
rastro permite reconstruir con qué soporte y con qué texto fue aprobada
una pieza, aunque sus recursos hayan cambiado o desaparecido.

## Fuera de alcance

- Series (arcos editoriales), workflow configurable, calendario y
  notificaciones.
- Informe de revisión como entidad, comentarios anclados, versionado
  del manuscrito y brief (propuesta 003). En este conjunto la revisión
  del texto ocurre fuera del sistema.
- Edición simultánea del mismo manuscrito: en esta fase no hay
  escritura paralela.
- Restaurar una pieza descartada: el descarte es terminal.
- Nota de revisión al aprobar el borrador: la revisión queda fuera del
  sistema.
- Permisos granulares por agente: hoy, cualquier agente con clave del
  workspace puede preparar y escribir.
- Biblioteca de recursos con carga de archivos: el recurso es texto,
  con título y nota, ambos obligatorios.
- Analítica de etapa y destinos de exportación.
