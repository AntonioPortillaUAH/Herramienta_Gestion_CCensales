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
censales, los códigos y la población.

- **Fuente:** INE, Censo Anual de Población, tabla 65032. Se descarga completa y
  se consulta en una copia local (`datos/`, fuera de Git).
- **Código:** `ccensales/` (`ine.py`, datos; `excel.py`, libro de Excel;
  `app.py`, servidor web; `templates/`, interfaz).
- **Pruebas:** `python -m pytest`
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
