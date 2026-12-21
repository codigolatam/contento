# D007: El manuscrito es propiedad directa de la pieza

## Estado

Aceptada

## Contexto

Al aplicar D005 al pipeline editorial surgieron dos desajustes en
el manuscrito —el texto de la pieza—. El primero, taxonómico: el
tipo se llamaba `borrador` (`draft`), que denota una fase y no una
función —un texto final aprobado seguiría llamándose borrador para
siempre, y la fase ya la representan la congelación y el estado de
la pieza—. El segundo, estructural: la tabla de enlace
pieza↔documento modelaba por igual dos relaciones distintas —el
recurso, asociación muchos-a-muchos compartible y desligable, y el
manuscrito, uno-a-uno, exclusivo y permanente— y no podía proteger
la cardinalidad ni la permanencia del segundo.

## Decisión

El tipo del texto de la pieza es `manuscrito` —función, no fase— y
el manuscrito es propiedad directa de su pieza: el documento lleva
la referencia a su pieza, la relación es uno-a-uno protegida por
el esquema, nace al empezar la redacción, nunca puede desligarse
y se archiva con la pieza al descartarla. La tabla de enlace queda
solo para recursos.

## Justificación

Una pieza `lista` sin su manuscrito no significa nada: el
manuscrito es la materialización de la pieza, no un anexo. La
propiedad directa hace imposibles por construcción los estados
incoherentes —dos manuscritos para una pieza, un manuscrito
compartido, una pieza lista desligada de su texto— que la tabla de
enlace genérica solo podía rechazar por código procedural. El
renombre a `manuscrito` corrige la taxonomía de D005 —que ya
decía que el tipo declara función— mientras no existe ningún
documento de ese tipo en ninguna base de datos.

## Referencias

- `docs/decisions/D005-documentos-con-tipo.md`
- `docs/proposals/002-pipeline-editorial/propuesta.md`
- `docs/epics/002-pipeline-editorial.md`
