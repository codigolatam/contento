# Pipeline editorial con puertas

## Estado

[a] Aprobada

## Problema

El trabajo editorial —idear, madurar, encuadrar, escribir, revisar—
se gestiona en herramientas genéricas que no conocen el oficio: una
idea sin madurar pesa lo mismo que una pieza comprometida, y no hay
constancia de por qué una pieza avanza o se frena.

Para el primer usuario —un autor con agentes cuyo flujo ya existe
como archivos y skills— la falta de superficie significa que el
pipeline vive disperso, sin visibilidad ni estado comprobable.

## Oportunidad

Un pipeline de estados con puertas verificables convierte la
maduración en algo comprobable: una idea solo pasa a aprobada
cuando reúne sus requisitos y un humano confirma. Es la forma que la
industria valida —los kanban de Edit Flow y compañía— reducida a lo
esencial, y la superficie que el flujo local necesita.

Los eventos de cambio de estado los registra la fundación, así que
la visibilidad del trabajo sale del mismo modelo.

## Forma de solución

Flujo nuevo: las piezas recorren un pipeline de estados con puertas
entre ellos, visible en un kanban.

## Solución

La pieza como unidad de trabajo nace en `propuesta` y recorre el
pipeline `propuesta → idea aprobada → en redacción → lista`,
estados fijos del workspace en el MVP, más `descartada` como estado
terminal. El alta exige una primera formulación del tema —provisional
y editable hasta la puerta— que da nombre visible a la tarjeta: sin
ella la pieza sería anónima en el kanban. La revisión no es un estado
propio: cicla dentro de la redacción —la retroalimentación devuelve a
escribir sin salir del estado.

**Puerta `propuesta → idea aprobada`** — la ficha de la pieza en
`propuesta` es su pantalla de maduración: la persona (o el agente,
que puede rellenar campos pero no aprobar) consolida los cuatro
requisitos de la puerta:

- **Tema** — de qué trata, en una línea.
- **Pregunta del lector** — qué duda o necesidad responde la pieza;
  es el criterio de relevancia.
- **Ángulo** — la toma concreta: por qué esta pieza y no la
  genérica.
- **Soporte** — al menos un **recurso** ligado a la pieza: las
  fuentes, ejemplos y material con que se sostiene.

El recurso es un documento del workspace que vive de forma
independiente y se comparte: la misma fuente puede sostener varias
piezas. Se crea desde la ficha de la pieza o en la sección de
recursos del workspace, donde puede nacer ya ligado —la relación es
dato, no superficie— o quedar suelto para ligarlo después. El
recurso exige título y nota no vacíos: un título sin contenido no
es soporte suficiente. Ligar y desligar es libre mientras la
pieza sigue en `propuesta`; una vez aprobada, ligar sigue libre —el
material puede seguir creciendo— pero desligar recursos o borrarlos
exige actor de sesión. Borrar un recurso elimina el documento con
sus relaciones vivas; ligar, desligar y borrar registran evento con
un snapshot del recurso, de modo que el rastro del soporte de
cada pieza no muere con el documento. Los documentos del
workspace llevan un tipo que declara su función —no su fase—:
`recurso`, `manuscrito`, …; la fase la llevan la congelación y el
estado de la pieza. El manuscrito —el texto de la pieza, lo mismo en
escritura que aprobado— es propiedad de su pieza: relación directa
uno-a-uno, nace al empezar la redacción, nunca se desliga y se
archiva con ella; la tabla de enlace queda solo para recursos.

El botón «Aprobar» verifica los cuatro requisitos en el servidor
—si falta alguno, la respuesta los enumera—, registra la
transición con el actor y **congela los campos** —tema, pregunta
y ángulo—: de ahí en adelante son solo lectura. El evento de
aprobación lleva un snapshot del soporte que cumplía la puerta
—ids, títulos y número de recursos—: la evidencia de por qué la
pieza avanzó no depende de que los recursos sigan ligados o
existiendo. Los recursos ligados no se congelan: el material
puede seguir creciendo durante la redacción sin contradecir la
puerta, que ya quedó registrada.
La aprobación solo la puede confirmar un actor de sesión: una clave
de API recibe `403` —la puerta humana es invariante del servidor,
no convención de la UI.

**Transición `idea aprobada → en redacción`** — «Empezar redacción»
crea el **manuscrito de la pieza** —relación directa uno-a-uno,
permanente— y la mueve a `en redacción`; invocado de nuevo en
`en redacción` es un no-op idempotente que devuelve el manuscrito
existente, nunca crea un segundo; en `propuesta`, `lista` o
`descartada` se rechaza. El título del manuscrito nace copiando el
tema y se mantiene sincronizado con él: cambiar uno cambia el otro.
El editor muestra la ficha de la idea (campos congelados) junto al
texto, para tener el contexto a mano. Idear y redactar quedan como
dos momentos elegibles por separado. Cada actualización del
manuscrito registra un evento: da traza del trabajo de escritura,
aunque no distingue si un cambio fue revisión o redacción por
partes.

**Puerta `en redacción → lista`** — «Aprobar borrador» congela la
edición del manuscrito y materializa «lista para exportar» —no
publicada en un canal externo; no hay gesto de salida en esta
épica—. La revisión del texto ocurre fuera del sistema: no hay
acción ni entidad de revisión, solo los eventos de escritura como
traza.

El pipeline admite retroceso y descarte. Una pieza en `idea
aprobada` o `en redacción` puede volver a `propuesta`: los campos
se descongelan para reencuadrar y la vuelta queda registrada con su
motivo; el manuscrito de una pieza devuelta se conserva —sigue
editable, como cualquier texto— y «Empezar redacción» lo retoma en
lugar de crear otro. Una pieza `lista` puede volver a `en
redacción`: el manuscrito se descongela para correcciones y la
reapertura queda registrada con su motivo. Los motivos son
obligatorios y no vacíos. En cualquier estado la pieza puede
descartarse —con su motivo—: pasa a `descartada`, estado terminal
y totalmente inmutable —ni campos, ni relaciones, ni manuscrito
admiten mutación— que la retira del kanban activo junto a su
manuscrito; sus recursos ligados sobreviven en el workspace y la
relación queda como parte de su rastro —si el recurso se borra
después, el rastro sobrevive en los eventos con snapshot—. Una
vista de archivo la conserva consultable con su rastro de eventos,
y el rastro es consultable también en piezas activas —el archivo
solo cubre las descartadas—.

Las puertas y los movimientos que frenan o retiran una pieza son
humanos: aprobar la idea, aprobar el borrador, retroceder, reabrir,
descartar y quitar el soporte de una pieza aprobada —desligar o
borrar sus recursos— solo los confirma un actor de sesión
—cualquier miembro del workspace—.
Todo lo demás —crear piezas y recursos, rellenar campos, ligarlos,
empezar la redacción, escribir— lo puede hacer el agente: la
máquina prepara, la persona decide.

El kanban del pipeline es la superficie de trabajo: cuatro
columnas, la tarjeta muestra el tema provisional y —mientras la
pieza sigue en `propuesta`— la madurez (`n/4` requisitos), que es
medida de preparación para la puerta: una pieza aprobada no
«desmadura» si su soporte cambia después. En cada ficha, la sección
de puerta muestra lo que falta para el siguiente estado. La
interfaz muestra siempre el workspace efectivo en el que se opera;
si la sesión cae al personal por fallback, se ve que es el
personal.

La pantalla de acceso —registro y entrada por la interfaz, que hoy
no existe— es prerrequisito de cualquier superficie dirigida a
personas y va como tarea previa independiente.

## Alternativas consideradas

- Estados libres sin puertas: convierte el pipeline en un kanban
  genérico y pierde justo lo que distingue el oficio editorial.
- Workflow configurable desde el MVP: la variabilidad de estados es
  real (los custom statuses de Edit Flow), pero el default replica
  el flujo de referencia y la configuración puede llegar después.
- Revisión como estado propio (`en revisión`): la industria la
  separa (In Review, Pending Review), pero en este flujo la
  retroalimentación devuelve a escribir sin cambiar de estado —la
  columna extra solo dibujaría un vaivén que ya cabe en Redacción.
- Checklist materializado de puerta (quién y cuándo marcó cada
  requisito): auditoría más rica, pero el evento de transición ya
  registra el hecho de la aprobación; ceremonia innecesaria para el
  MVP.
- Estado derivado del registro de eventos (sin columna de estado,
  solo proyección): ajuste puro con la infraestructura de
  eventos, pero abstrae el modelo justo cuando el dominio se
  presenta por primera vez; el evento ya garantiza el rastro.
- Soporte como campo de la ficha: lo convierte en respuesta en
  lugar de material —no puede compartirse entre piezas sin
  duplicar— y la congelación de la puerta bloquearía justo el
  material que crece durante la redacción.
- Borrador como relación más de la tabla de enlace: el manuscrito
  es propiedad de la pieza —uno-a-uno, permanente, no compartible—,
  una semántica distinta de la asociación muchos-a-muchos de los
  recursos que el esquema debe proteger, no solo el código.
- Congelación sin retorno: inmutable de verdad, pero el ángulo se
  descubre erróneo justo al escribir; el retroceso con evento
  conserva el rastro sin la ceremonia de descartar y recrear.
- Sin estado de descarte: deja las propuestas muertas en la primera
  columna para siempre, justo la mezcla de madurez que el pipeline
  viene a distinguir.
- Informe de revisión dentro de esta propuesta: merece propuesta
  propia junto a la exportación; «Aprobar borrador» ya funciona
  como transición con confirmación humana.

## Fuera de alcance

- Workflow configurable por workspace: el MVP fija la plantilla por
  defecto.
- Series (arcos editoriales): el MVP trabaja piezas sueltas; la
  agrupación bajo un arco común merece propuesta propia.
- Calendario editorial, story budget y notificaciones por cambio de
  estado.
- Informe de revisión como entidad y comentarios anclados al
  manuscrito; en esta épica la revisión ocurre fuera del sistema.
- Biblioteca de recursos con carga de archivos: el recurso del MVP
  es texto —título y nota, ambos obligatorios—.
- Analítica de etapa: los eventos ya quedan registrados, la vista
  llega después.

## Investigaciones de apoyo

- Ninguna.

## Borradores

- `docs/tasks/010-modelo-y-api-pipeline.md` — Modelo y API del
  pipeline editorial
- `docs/tasks/011-escribir-el-borrador.md` — Escribir el borrador:
  de `idea aprobada` a `lista` (depende de 010 y 014)
- `docs/tasks/012-retroceso-y-descarte.md` — Retroceso, reapertura
  y descarte (depende de 011)
- `docs/tasks/013-seccion-recursos.md` — Sección de recursos del
  workspace (depende de 010)
- `docs/tasks/014-kanban-y-ficha.md` — Kanban del pipeline y ficha
  de maduración (depende de 009 y 010)

## Revisión

- Usuario: 2026-11-23 — Aprueba
