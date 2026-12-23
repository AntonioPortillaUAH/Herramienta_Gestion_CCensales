# CLAUDE.md — Documentación docente en Regulación de Telecomunicaciones

Este repositorio sirve para elaborar materiales docentes (temas, ejercicios,
casos prácticos, presentaciones y guiones de audio) sobre regulación de las
telecomunicaciones. Lee este archivo completo al empezar cada sesión.

## Instrucciones de respuesta

- Respóndeme de manera directa.
- No añadas comentarios ni explicaciones no pedidas.
- Responde y redacta en español.
- No hagas cosas que el usuario no pide.

## 1. Contexto de la asignatura

- **Asignatura:** Gestión de Proyectos
- **Titulación:** Máster Universitario en Ingeniería de Telecomunicación
- **Curso:** primero
- **Nivel del alumnado:** estudiantes de máster con formación técnica
  (ingeniería de telecomunicación o afín) y sin formación jurídica previa.
  Por tanto:
  - Explica los conceptos jurídicos básicos (directiva frente a reglamento,
    transposición, ley, real decreto, orden ministerial, resolución de la CNMC,
    jerarquía normativa) la primera vez que aparezcan en un material.
  - Relaciona siempre la norma con su fundamento técnico y económico
    (espectro, redes, interconexión, mercados, competencia).
  - Prioriza la comprensión y la aplicación a casos reales sobre la
    memorización de artículos.

## 2. Marco normativo de referencia

| Norma | Ámbito | Fuente oficial |
|---|---|---|
| Ley 11/2022, de 28 de junio, General de Telecomunicaciones (LGTel) | España. Norma básica del sector; transpone el Código Europeo | BOE |
| Directiva (UE) 2018/1972, de 11 de diciembre de 2018, por la que se establece el Código Europeo de las Comunicaciones Electrónicas (CECE) | UE. Marco regulador armonizado de redes y servicios | EUR-Lex |
| Reglamento (UE) 2015/2120, de 25 de noviembre de 2015 | UE. Acceso a una internet abierta (neutralidad de red) e itinerancia | EUR-Lex |
| Reglamento (UE) 2024/1309, de 29 de abril de 2024 (Reglamento de Infraestructuras Gigabit) | UE. Despliegue de redes de muy alta capacidad; sustituye a la Directiva 2014/61/UE | EUR-Lex |
| Normativa de la CNMC: Ley 3/2013, de 4 de junio, de creación de la CNMC, y sus resoluciones, circulares y análisis de mercados | España. Regulación ex ante, supervisión y resolución de conflictos | BOE / cnmc.es |

Las copias de trabajo de estas normas, y de las demás que se consulten, se
guardan en `fuentes/` (ver sección 4). Si una norma no está en `fuentes/`,
consúltala en el BOE (https://www.boe.es) o en EUR-Lex
(https://eur-lex.europa.eu) y, a ser posible, guarda una copia o un enlace en
`fuentes/`.

## 3. Reglas de rigor (obligatorias)

- **Cita siempre la norma y el artículo** (y, si procede, el apartado y la
  letra): p. ej., «art. X.Y.z) de la Ley 11/2022». No basta con «la ley
  dice».
- **Verifica cada cita** contra `fuentes/` o contra el texto consolidado del
  BOE o de EUR-Lex antes de darla por buena. Si no la puedes verificar,
  márcala de forma visible como `[PENDIENTE DE VERIFICAR]`.
- **Nunca inventes** artículos, apartados, fechas, números de expediente,
  cifras ni resoluciones. Ante la duda, dilo y deja la marca anterior.
- **Indica siempre la fecha de vigencia**: todo material debe incluir la
  mención «Normativa vigente a fecha de [dd/mm/aaaa]». Usa la fecha de la
  última comprobación real, no la fecha del día si no se ha comprobado.
- **Usa el texto consolidado** (la versión con todas las modificaciones), y
  avisa si una disposición tiene modificaciones recientes, desarrollo
  reglamentario pendiente o un régimen transitorio.
- **Distingue los niveles normativos**: norma de la UE (directiva o
  reglamento), ley estatal, desarrollo reglamentario y actos de la CNMC o del
  Ministerio. No atribuyas a una norma lo que dice otra.
- **Separa lo que dice la norma de la interpretación**: la opinión o la
  doctrina se presentan como tales, con su fuente.

## 4. Estructura del repositorio

```
fuentes/
  normativa/      Textos legales (BOE, EUR-Lex), en PDF o con enlace al consolidado
  cnmc/           Resoluciones, circulares, análisis de mercado e informes de la CNMC
  otros/          BEREC, Comisión Europea, UIT, doctrina, artículos, datos
temas/            Temas de teoría en Markdown (fuente de los Word y PDF)
ejercicios/       Tests, casos prácticos y sus soluciones
presentaciones/   Fuentes de las presentaciones (Markdown o similar)
plantillas/       Plantilla Word de referencia (plantilla-docente.docx)
salidas/          Archivos finales generados: .docx, .pdf, .pptx, guiones de audio
glosario.md       Términos clave con definición y referencia normativa
bibliografia.md   Normativa y bibliografía citadas, con su enlace oficial
```

Convención de nombres: `NN-titulo-corto` (p. ej. `temas/03-espectro-radioelectrico.md`).

## 5. Estilo

- Español correcto según las normas de la **RAE** (Ortografía y Gramática
  académicas, Diccionario panhispánico de dudas).
- Registro académico, claro y directo. Frases cortas. Voz activa.
- Siglas desarrolladas la primera vez: «Comisión Nacional de los Mercados y la
  Competencia (CNMC)».
- Los anglicismos técnicos, en cursiva y con su equivalente en español la
  primera vez (*roaming*, «itinerancia»).
- Mayúsculas según la RAE: «la Ley 11/2022», pero «la ley» cuando se usa
  como nombre común.
- Números: espacio fino o espacio como separador de millares en cifras de
  más de cuatro dígitos (10 000) y coma decimal.
- Cada término nuevo que sea relevante se añade a `glosario.md`, y cada
  fuente citada, a `bibliografia.md`.

## 6. Salidas

- **Word (.docx):** se generan siempre con la plantilla
  `plantillas/plantilla-docente.docx`, por ejemplo:
  `pandoc temas/NN-x.md -o salidas/NN-x.docx --reference-doc=plantillas/plantilla-docente.docx`
- **PDF:** a partir del .docx (p. ej.
  `soffice --headless --convert-to pdf --outdir salidas salidas/NN-x.docx`)
  o directamente con pandoc.
- **Presentaciones (.pptx):** siempre con la plantilla
  `plantillas/plantilla-transparencias.pptx` (formato 16:9 de la UAH; usa el
  diseño «Título y objetos»). Con pandoc:
  `pandoc presentaciones/NN-x.md -o salidas/NN-x.pptx --reference-doc=plantillas/plantilla-transparencias.pptx`.
  Las presentaciones antiguas migradas se generan con un script
  `presentaciones/NN-x/build.py` (ver `presentaciones/README.md`).
- **Guiones de audio:** texto plano en `salidas/`, preparado para su lectura
  por voz sintética (ver la orden `/guion-audio`).
- Todos los archivos finales van a `salidas/`. Las fuentes editables
  (Markdown) se quedan en su carpeta.

## 7. Órdenes disponibles (.claude/commands/)

| Orden | Para qué sirve |
|---|---|
| `/tema` | Redactar un tema de teoría completo |
| `/presentacion` | Crear una presentación a partir de un tema |
| `/test` | Generar un test de opción múltiple con soluciones |
| `/caso` | Diseñar un caso práctico con su solución razonada |
| `/revisar-normativa` | Comprobar la vigencia y la exactitud de las citas de un material |
| `/guion-audio` | Convertir un tema en un guion para escuchar |

## 8. Flujo de trabajo con Git (obligatorio)

- **Al empezar cada sesión:** `git pull` antes de tocar ningún archivo.
- **Al terminar cada sesión:** `git add`, `git commit` con un mensaje
  descriptivo en español y `git push`.
- **Rama:** sube siempre los cambios a `main`.
- No dejes cambios sin confirmar al acabar una sesión.
