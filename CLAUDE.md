# CLAUDE.md — Herramienta de Gestión de Códigos Censales

Lee este archivo completo al empezar cada sesión.

## Instrucciones de respuesta

- Respóndeme de manera directa.
- No añadas comentarios ni explicaciones no pedidas.
- Responde y redacta en español.
- No hagas cosas que el usuario no pide.

## 1. Descripción del proyecto

Herramienta web para trabajar con secciones censales. Primer paso: el usuario
introduce una serie de municipios y descarga un Excel con sus secciones
censales, los códigos, la población, la superficie (km²) y la densidad.

- **Fuente:** INE, Censo Anual de Población, tabla 65032. `generar_datos.py` la
  descarga y genera los JSON de `web/datos/`, que se guardan en Git.
- **Superficies:** `superficies.py` las mide sobre la cartografía del INE de cada año
  y las guarda en `superficies.csv` (m²).
- **Clasificación del suelo:** pestaña de la web que clasifica las secciones de un
  municipio con los ZIP del Catastro que aporta el usuario. Se calcula en su
  navegador. `js/catastro.js`, lectura y reglas; `js/geometria.js`, cálculo;
  `js/division.js`, división de las mixtas en `_urb` y `_rur`; `js/proceso.js`,
  ejecución en segundo plano; `js/mapa.js`, mapas; `js/clasificacion.js`, interfaz.
  `geometria.py` genera los límites de `web/secciones/`.
- **Unión de secciones:** pestaña con el mapa de densidad y la unión manual de secciones
  contiguas. Solo usa el resultado de la clasificación, con las mixtas divididas.
  `js/union.js`, interfaz; `js/calor.js`, escala; `js/poligonos.js`, unión y
  contigüidad.
- **Web:** `web/`, estática, para GitHub Pages: no puede haber código de servidor.
  `js/censo.js`, búsqueda y consulta; `js/excel.js`, libro de Excel; `js/app.js`,
  interfaz de la consulta.
- **Publicación:** `.github/workflows/publicar.yml`, al subir a `main`.
- **Pruebas:** `python -m pytest` y `node --test tests/*.test.mjs`
- Los códigos se tratan siempre como texto, para conservar los ceros iniciales.

## 2. Estilo

- Español correcto según las normas de la **RAE** (Ortografía y Gramática
  académicas, Diccionario panhispánico de dudas).
- Registro claro y directo. Frases cortas. Voz activa.
- Siglas desarrolladas la primera vez que aparezcan.
- Los anglicismos técnicos, en cursiva y con su equivalente en español la
  primera vez.
- Números: espacio fino o espacio como separador de millares en cifras de
  más de cuatro dígitos (10 000) y coma decimal. Esta regla se aplica a los
  textos, no a los códigos ni a los datos.

## 3. Flujo de trabajo con Git (obligatorio)

- **Al empezar cada sesión:** `git pull` antes de tocar ningún archivo.
- **Al terminar cada sesión:** `git add`, `git commit` con un mensaje
  descriptivo en español y `git push`.
- **Rama:** sube los cambios a `main`, salvo que la sesión tenga asignada otra
  rama; en ese caso, usa la asignada.
- No dejes cambios sin confirmar al acabar una sesión.
