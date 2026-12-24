"""Piloto: clasifica las secciones censales de un municipio con datos del Catastro.

Uso:
  python clasificar.py MUNICIPIO parcelas.zip edificios.zip seccionado.zip salida.csv

- parcelas.zip y edificios.zip: descargas INSPIRE del Catastro (CP y BU).
- seccionado.zip: cartografía de secciones censales del INE.

El Catastro refleja la situación actual: debe usarse el seccionado más reciente.
"""
import csv
import io
import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

RURAL_MAX = 0.10       # Suelo urbano por debajo del cual la sección es rural
URBANO_MIN = 0.90      # Suelo urbano por encima del cual es urbana o suburbana
HABITANTES_MIN = 5000  # Municipio con casco urbano: ver clase()
PLANTAS_MAX = 3        # Vivienda de baja densidad: edificio de hasta 3 plantas...
PARCELA_MIN = 100      # ...con al menos 100 m² de parcela por vivienda

# Referencia catastral rústica: municipio (5), sector (1), polígono (3) y parcela (5).
# Las parcelas 9000 y siguientes son caminos, carreteras y cauces.
RUSTICA = re.compile(r"\d{5}[A-Z]\d{3}(\d{5})")

CAMPOS = ["seccion", "clase", "pct_urbano", "ha_urbano", "ha_rustico", "viviendas",
          "viviendas_en_rustico", "pct_baja_densidad", "viviendas_por_ha_urbana"]


def tipo_suelo(referencia):
    m = RUSTICA.fullmatch(referencia)
    if not m:
        return "urbano"
    return "via" if int(m[1]) >= 9000 else "rustico"


def clase(urbano, rustico, viviendas, baja_densidad, en_rustico, habitantes_municipio):
    """`urbano` y `rustico` son superficies de parcelas; las calles no cuentan.

    Una sección casi toda rústica es mixta, y no rural, si la mayoría de sus
    viviendas está en suelo urbano y el municipio supera los 5000 habitantes.
    """
    if not urbano + rustico:
        return "Sin datos"
    proporcion = urbano / (urbano + rustico)
    if proporcion < RURAL_MAX:
        en_casco = viviendas and en_rustico / viviendas < 0.5
        return "Mixto" if en_casco and habitantes_municipio > HABITANTES_MIN else "Rural"
    if proporcion <= URBANO_MIN:
        return "Mixto"
    return "Suburbano" if viviendas and baja_densidad / viviendas > 0.5 else "Urbano"


def _elementos(ruta_zip, fichero, etiqueta):
    from lxml import etree
    with zipfile.ZipFile(ruta_zip) as z:
        nombre = next(n for n in z.namelist() if n.lower().endswith(f".{fichero}.gml"))
        with z.open(nombre) as f:
            for _, e in etree.iterparse(f, tag="{*}" + etiqueta):
                yield e
                e.clear()
                while e.getprevious() is not None:
                    del e.getparent()[0]


def _texto(e, etiqueta):
    return e.findtext(".//{*}" + etiqueta) or ""


def _anillo(e):
    v = [float(x) for x in e.text.split()]
    return list(zip(v[::2], v[1::2]))


def _geometria(e):
    from shapely import make_valid, union_all
    from shapely.geometry import Polygon
    return union_all([make_valid(Polygon(_anillo(p.find("{*}exterior//{*}posList")),
                                         [_anillo(h) for h in p.iterfind("{*}interior//{*}posList")]))
                      for p in e.iter("{*}PolygonPatch")])


def leer_secciones(ruta_zip, municipio):
    import shapefile
    from shapely import make_valid
    from shapely.geometry import shape
    with zipfile.ZipFile(ruta_zip) as z:
        partes = {x: io.BytesIO(z.read(next(n for n in z.namelist() if n.lower().endswith("." + x))))
                  for x in ("shp", "shx", "dbf")}
    lector = shapefile.Reader(**partes, encodingErrors="replace")
    return {lector.record(i)["CUSEC"]: make_valid(shape(lector.shape(i).__geo_interface__))
            for i in range(len(lector)) if lector.record(i)["CUMUN"] == municipio}


def medir(secciones, ruta_parcelas, ruta_edificios):
    from shapely import STRtree
    codigos = list(secciones)
    indice = STRtree([secciones[c] for c in codigos])
    medidas = {c: defaultdict(float) for c in codigos}

    area_parcela = {}
    for e in _elementos(ruta_parcelas, "cadastralparcel", "CadastralParcel"):
        referencia, g = _texto(e, "nationalCadastralReference"), _geometria(e)
        area_parcela[referencia] = g.area
        for i in indice.query(g, predicate="intersects"):
            medidas[codigos[i]][tipo_suelo(referencia)] += secciones[codigos[i]].intersection(g).area

    plantas = defaultdict(int)
    for e in _elementos(ruta_edificios, "buildingpart", "BuildingPart"):
        referencia = _texto(e, "localId").split("_part")[0]
        plantas[referencia] = max(plantas[referencia], int(_texto(e, "numberOfFloorsAboveGround") or 0))

    for e in _elementos(ruta_edificios, "building", "Building"):
        viviendas = int(_texto(e, "numberOfDwellings") or 0)
        if not viviendas:
            continue
        referencia, g = _texto(e, "localId"), _geometria(e)
        dentro = indice.query(g.representative_point(), predicate="intersects")
        if not len(dentro):
            continue
        m = medidas[codigos[dentro[0]]]
        m["viviendas"] += viviendas
        if tipo_suelo(referencia) != "urbano":
            m["viviendas_en_rustico"] += viviendas
        if (plantas[referencia] <= PLANTAS_MAX
                and area_parcela.get(referencia, g.area) / viviendas >= PARCELA_MIN):
            m["baja"] += viviendas
    return medidas


def habitantes(municipio):
    """Población más reciente del municipio, según los datos de la web."""
    ruta = Path(__file__).resolve().parent / "web" / "datos" / f"{municipio[:2]}.json"
    return json.loads(ruta.read_text(encoding="utf-8"))[municipio]["total"][0]


def fila(codigo, m, habitantes_municipio):
    urbano, rustico, viviendas = m["urbano"], m["rustico"], m["viviendas"]
    return dict(zip(CAMPOS, [
        codigo, clase(urbano, rustico, viviendas, m["baja"],
                      m["viviendas_en_rustico"], habitantes_municipio),
        round(100 * urbano / (urbano + rustico), 1) if urbano + rustico else "",
        round(urbano / 1e4, 1), round(rustico / 1e4, 1), int(viviendas), int(m["viviendas_en_rustico"]),
        round(100 * m["baja"] / viviendas, 1) if viviendas else "",
        round(viviendas / (urbano / 1e4), 1) if urbano else ""]))


def main():
    municipio, parcelas, edificios, seccionado, salida = sys.argv[1:]
    medidas = medir(leer_secciones(seccionado, municipio), parcelas, edificios)
    poblacion = habitantes(municipio)
    with open(salida, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, CAMPOS, delimiter=";", lineterminator="\n")
        w.writeheader()
        w.writerows(fila(c, medidas[c], poblacion) for c in sorted(medidas))


if __name__ == "__main__":
    main()
