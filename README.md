# Herramienta de Gestión de Códigos Censales

Web que, a partir de una lista de municipios, muestra sus secciones censales con
los códigos, la población, la superficie y la densidad, y las descarga en Excel. Funciona por completo en el
navegador: los municipios que se consultan no se envían a ningún servidor.

## Clasificación del suelo

La segunda pestaña clasifica las secciones de un municipio en urbanas, suburbanas,
mixtas o rurales. Necesita dos ficheros ZIP de la
[Dirección General del Catastro](https://www.catastro.hacienda.gob.es/webinspire/index.html):
edificios (`A.ES.SDGC.BU.*.zip`) y parcelas (`A.ES.SDGC.CP.*.zip`). Se procesan en el
navegador y no se envían a ningún servidor. El Catastro no incluye el País Vasco ni
Navarra.

| Clase | Criterio (los porcentajes se eligen en la pestaña) |
|---|---|
| Rural | Suelo urbano por debajo del mínimo |
| Mixto | Suelo urbano entre el mínimo y el máximo; o por debajo del mínimo, si la mayoría de las viviendas está en suelo urbano y el municipio supera los 5000 habitantes |
| Suburbano | Suelo urbano por encima del máximo y más de la mitad de las viviendas de baja densidad |
| Urbano | Suelo urbano por encima del máximo, en los demás casos |

Una vivienda es de baja densidad si está en un edificio de hasta 3 plantas y le
corresponden al menos 100 m² de parcela. Las calles y los caminos no cuentan como suelo.

Después se puede dividir cada sección mixta en una parte urbana (`_urb`) y otra rural
(`_rur`). La población se reparte con el porcentaje que se introduce, igual para todas.
Las calles, los caminos y los cauces se asignan a la parte de la parcela más cercana.

## Unión de secciones

La tercera pestaña muestra un mapa de densidad en 10 tramos, de azul (más baja) a rojo
(más alta), y permite unir secciones contiguas elegidas a mano. Usa el
resultado de la pestaña anterior, con las secciones mixtas divididas en `_urb` y `_rur`.
Dos secciones son contiguas si comparten al menos 10 m de límite. Las uniones se pierden
al repetir la división o al cerrar la página.

## Publicación en GitHub Pages

1. En el repositorio, **Settings → Pages → Build and deployment → Source**, elige
   **GitHub Actions**.
2. Cada cambio en `main` publica la web en
   <https://antonioportillauah.github.io/Herramienta_Gestion_CCensales/>.

GitHub Pages requiere que el repositorio sea público o, si es privado, un plan de
pago (por ejemplo, GitHub Pro).

## Datos

- **Fuente:** INE, Censo Anual de Población, resultados por secciones censales,
  [tabla 65032](https://www.ine.es/jaxiT3/Tabla.htm?t=65032). Población a 1 de
  enero de cada año, desde 2021.
- **Código de sección (10 cifras):** provincia (2), municipio (3), distrito (2) y
  sección (3).
- **Superficie:** calculada a partir de la cartografía de secciones censales del INE
  del mismo año, en una proyección que conserva las áreas (EPSG:3035).
  `superficies.csv` guarda las medidas, en m². Para volver a medir, borra el
  fichero y ejecuta `generar_datos.py`.
- **Densidad:** población / km².
- Se omiten las secciones que no existen en el año elegido.
- **Actualización:** solo a mano, desde **Actions → Publicar la web → Run
  workflow**. Si los datos nuevos no cuadran,
  no se publican y se mantienen los anteriores.

## Uso en local

```bash
python -m http.server -d web
```

Abre <http://localhost:8000>.

## Actualizar los datos en local

```bash
pip install -r requirements.txt
```

```bash
python generar_datos.py
```

## Pruebas

```bash
python -m pytest
```

```bash
node --test tests/*.test.mjs
```

La web incluye [ExcelJS](https://github.com/exceljs/exceljs) 4.4.0 (licencia MIT)
y [Clipper](https://www.npmjs.com/package/clipper-lib) 6.4.2 (licencia Boost).
