"""Límites de las secciones censales para la pestaña de clasificación de la web.

Simplifica la cartografía del INE (huso UTM 30, ETRS89) sin abrir huecos entre
secciones vecinas y la guarda por provincias en web/secciones/, en metros y con
cada vértice como diferencia respecto al anterior.
"""
import io
import json
import zipfile
from collections import defaultdict
from pathlib import Path

import superficies

DESTINO = Path(__file__).resolve().parent / "web" / "secciones"
TOLERANCIA = 5  # metros


def _anillo(anillo, exterior):
    """Exteriores en sentido antihorario y huecos en sentido horario."""
    puntos = [(round(x), round(y)) for x, y in anillo.coords[:-1]]
    if anillo.is_ccw != exterior:
        puntos.reverse()
    salida, anterior = [], (0, 0)
    for p in puntos:
        if p != anterior:
            salida += [p[0] - anterior[0], p[1] - anterior[1]]
            anterior = p
    return salida


def generar(ruta_zip, anio, destino=DESTINO):
    import shapefile
    from shapely import coverage_simplify, make_valid
    from shapely.geometry import shape

    with zipfile.ZipFile(ruta_zip) as z:
        partes = {x: io.BytesIO(z.read(next(n for n in z.namelist() if n.lower().endswith("." + x))))
                  for x in ("shp", "shx", "dbf")}
    codigos, formas = [], []
    for e in shapefile.Reader(**partes, encodingErrors="replace").iterShapeRecords(fields=["CUSEC"]):
        codigos.append(e.record[0])
        formas.append(make_valid(shape(e.shape.__geo_interface__)))

    provincias, limites = defaultdict(lambda: defaultdict(dict)), {}
    for codigo, forma in zip(codigos, coverage_simplify(formas, TOLERANCIA)):
        poligonos = [p for p in getattr(forma, "geoms", [forma]) if p.geom_type == "Polygon"]
        anillos = [a for p in poligonos
                   for a in (_anillo(p.exterior, True), *(_anillo(h, False) for h in p.interiors))]
        provincia, (x0, y0, x1, y1) = codigo[:2], forma.bounds
        provincias[provincia][codigo[:5]][codigo[5:]] = [a for a in anillos if len(a) >= 6]
        a = limites.get(provincia, (x0, y0, x1, y1))
        limites[provincia] = (min(a[0], x0), min(a[1], y0), max(a[2], x1), max(a[3], y1))

    destino = Path(destino)
    destino.mkdir(parents=True, exist_ok=True)
    for provincia, datos in provincias.items():
        lineas = (f'"{m}":{json.dumps(s, separators=(",", ":"))}' for m, s in sorted(datos.items()))
        (destino / f"{provincia}.json").write_text("{" + ",\n".join(lineas) + "}\n")
    (destino / "indice.json").write_text(json.dumps(
        {"anio": anio, "provincias": {p: [round(v) for v in limites[p]] for p in sorted(limites)}}) + "\n")


def actualizar(anio):
    """Genera los límites si los de la web no son del año indicado."""
    indice = DESTINO / "indice.json"
    if not indice.exists() or json.loads(indice.read_text())["anio"] != anio:
        with superficies.cartografia(anio) as ruta:
            if ruta:
                generar(ruta, anio)
