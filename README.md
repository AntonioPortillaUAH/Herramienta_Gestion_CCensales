# Herramienta de Gestión de Códigos Censales

Aplicación web que, a partir de una lista de municipios, obtiene del INE sus
secciones censales con los códigos y la población, y los descarga en Excel.

## Instalación y uso

Requiere Python 3.10 o posterior.

```bash
pip install -r requirements.txt
```

```bash
python -m ccensales.app
```

Abre <http://127.0.0.1:5000>. La primera vez, pulsa «Descargar datos del INE»:
la tabla completa ocupa unos 250 MB y tarda unos 3 minutos. Después, las
consultas son inmediatas. Repite la descarga cuando el INE publique datos nuevos.

La aplicación solo es accesible desde el propio ordenador y no tiene control de
acceso.

## Datos

- **Fuente:** INE, Censo Anual de Población, resultados por secciones censales,
  [tabla 65032](https://www.ine.es/jaxiT3/Tabla.htm?t=65032). Población a 1 de
  enero de cada año, desde 2021.
- **Código de sección (10 cifras):** provincia (2), municipio (3), distrito (2) y
  sección (3).
- Se omiten las secciones sin dato en el año elegido.

## Pruebas

```bash
pip install pytest
```

```bash
python -m pytest
```
