"""Superficie de las secciones censales a partir de la cartografía del INE.

El INE publica toda España en el huso UTM 30, que deforma las superficies lejos
de él (hasta un 5 % en Canarias). Por eso se calculan en una proyección
equivalente (ETRS89-LAEA, EPSG:3035), que conserva las áreas.
"""
import csv
import io
import shutil
import tempfile
import urllib.error
import urllib.request
import zipfile
from contextlib import contextmanager
from pathlib import Path

URL_ZIP = "https://www.ine.es/prodyser/cartografia/seccionado_{}.zip"
FICHERO = Path(__file__).resolve().parent / "superficies.csv"


def _area(xs, ys):
    """Área con signo: los huecos tienen signo contrario al del contorno."""
    x0, y0 = xs[0], ys[0]
    return sum((xs[i] - x0) * (ys[i + 1] - y0) - (xs[i + 1] - x0) * (ys[i] - y0)
               for i in range(len(xs) - 1)) / 2


def medir(ruta_zip):
    """Devuelve {código de sección: superficie en m²}."""
    import shapefile
    from pyproj import Transformer

    with zipfile.ZipFile(ruta_zip) as z:
        partes = {ext: io.BytesIO(z.read(next(n for n in z.namelist() if n.lower().endswith("." + ext))))
                  for ext in ("shp", "shx", "dbf", "prj")}
    origen = partes.pop("prj").read().decode()
    transformar = Transformer.from_crs(origen, 3035, always_xy=True).transform
    resultado = {}
    for elemento in shapefile.Reader(**partes, encodingErrors="replace").iterShapeRecords(fields=["CUSEC"]):
        puntos, cortes = elemento.shape.points, [*elemento.shape.parts, len(elemento.shape.points)]
        xs, ys = transformar(*zip(*puntos))
        area = abs(sum(_area(xs[i:j], ys[i:j]) for i, j in zip(cortes, cortes[1:])))
        codigo = elemento.record[0]
        resultado[codigo] = resultado.get(codigo, 0) + area
    return {codigo: round(area) for codigo, area in resultado.items()}


@contextmanager
def cartografia(anio):
    """Descarga la cartografía de un año. Da None si el INE no la ha publicado."""
    with tempfile.TemporaryDirectory() as tmp:
        ruta = Path(tmp) / "seccionado.zip"
        try:
            with urllib.request.urlopen(URL_ZIP.format(anio), timeout=120) as r, open(ruta, "wb") as f:
                shutil.copyfileobj(r, f)
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            ruta = None
        yield ruta


def descargar(anio):
    """Mide la cartografía de un año. Devuelve None si el INE no la ha publicado."""
    with cartografia(anio) as ruta:
        return ruta and medir(ruta)


def leer(fichero=FICHERO):
    """Devuelve {año: {código: m²}}."""
    if not Path(fichero).exists():
        return {}
    with open(fichero, encoding="utf-8", newline="") as f:
        filas = csv.reader(f, delimiter=";")
        anios = [int(a) for a in next(filas)[1:]]
        datos = {a: {} for a in anios}
        for codigo, *valores in filas:
            for anio, valor in zip(anios, valores):
                if valor:
                    datos[anio][codigo] = int(valor)
    return datos


def guardar(datos, fichero=FICHERO):
    anios = sorted(datos)
    with open(fichero, "w", encoding="utf-8", newline="") as f:
        salida = csv.writer(f, delimiter=";", lineterminator="\n")
        salida.writerow(["seccion", *anios])
        for codigo in sorted({c for d in datos.values() for c in d}):
            salida.writerow([codigo, *(datos[a].get(codigo, "") for a in anios)])


def obtener(anios):
    """Superficies de los años pedidos. Solo descarga los que faltan en el fichero."""
    datos = leer()
    for anio in anios:
        if anio not in datos and (medidas := descargar(anio)):
            datos[anio] = medidas
            guardar(datos)
    return datos
