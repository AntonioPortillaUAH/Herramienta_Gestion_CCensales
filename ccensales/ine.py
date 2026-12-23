"""Descarga de la población por sección censal del INE y copia local en SQLite.

Fuente: Censo Anual de Población, resultados por secciones censales, tabla 65032
(total nacional; provincias, municipios y secciones). El INE solo ofrece estas
tablas como descarga completa, así que se guarda una copia y se consulta en local.
"""
import csv
import os
import re
import sqlite3
import tempfile
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import requests

TABLA = "65032"
URL_CSV = f"https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/{TABLA}.csv?nocab=1"
URL_TABLA = f"https://www.ine.es/jaxiT3/Tabla.htm?t={TABLA}"
FUENTE = "INE, Censo Anual de Población, resultados por secciones censales"
BD = Path(__file__).resolve().parent.parent / "datos" / "secciones.sqlite"

TOTALES = {"total", "ambos sexos"}
ARTICULOS = {"el", "la", "los", "las", "l", "els", "les", "es", "sa", "ses", "o", "a", "os", "as"}

ESQUEMA = """
CREATE TABLE provincias (codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL);
CREATE TABLE municipios (codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL);
CREATE TABLE claves (clave TEXT, municipio TEXT, PRIMARY KEY (clave, municipio));
CREATE TABLE poblacion_municipio (codigo TEXT, anio INTEGER, poblacion INTEGER,
    PRIMARY KEY (codigo, anio));
CREATE TABLE poblacion_seccion (codigo TEXT, anio INTEGER, poblacion INTEGER,
    PRIMARY KEY (codigo, anio));
CREATE TABLE info (clave TEXT PRIMARY KEY, valor TEXT);
"""


class ErrorINE(Exception):
    """Error al obtener o interpretar los datos del INE."""


def normalizar(texto):
    texto = unicodedata.normalize("NFD", texto.lower())
    texto = "".join(c for c in texto if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", texto))


def claves_nombre(nombre):
    """Formas de escribir un municipio: «Rozas de Madrid, Las» y «Las Rozas de
    Madrid»; «Alicante/Alacant», «Alicante» y «Alacant»."""
    claves = set()
    for variante in [nombre, *nombre.split("/")]:
        claves.add(normalizar(variante))
        base, coma, articulo = variante.rpartition(",")
        if coma and normalizar(articulo) in ARTICULOS:
            claves.add(normalizar(f"{articulo} {base}"))
            claves.add(normalizar(base))
    claves.discard("")
    return claves


def _codigo_y_nombre(texto, digitos):
    m = re.match(rf"(\d{{{digitos}}})(?!\d)\s*(.*)", texto.strip())
    return (m[1], m[2].strip()) if m else (None, None)


def _numero(texto):
    """«1.234» -> 1234. Devuelve None si no hay dato."""
    texto = texto.strip()
    return int(texto.replace(".", "")) if re.fullmatch(r"\d+|\d{1,3}(\.\d{3})+", texto) else None


def cargar_csv(ruta_csv, conexion):
    """Vuelca en la base de datos las filas de población total del CSV."""
    with open(ruta_csv, "rb") as f:
        try:
            for linea in f:
                linea.decode("utf-8")
            codificacion = "utf-8-sig"
        except UnicodeDecodeError:
            codificacion = "iso-8859-15"

    conexion.executescript(ESQUEMA)
    with open(ruta_csv, encoding=codificacion, newline="") as f:
        lector = csv.reader(f, delimiter=";")
        cabecera = [c.strip() for c in next(lector, [])]
        try:
            i_prov, i_mun, i_sec, i_per = (
                cabecera.index(c) for c in ("Provincias", "Municipios", "Secciones", "Periodo"))
            i_total = len(cabecera) - 1 - cabecera[::-1].index("Total")
        except ValueError:
            raise ErrorINE(f"El INE ha cambiado el formato de la tabla. Columnas: {cabecera}") from None
        otras = [i for i, c in enumerate(cabecera)
                 if i not in (i_prov, i_mun, i_sec, i_per, i_total) and c != "Total Nacional"]
        municipios = {}
        for fila in lector:
            if len(fila) != len(cabecera) or any(fila[i].strip().lower() not in TOTALES for i in otras):
                continue
            anio = re.search(r"\d{4}", fila[i_per])
            if not anio:
                continue
            anio, poblacion = int(anio[0]), _numero(fila[i_total])
            cod_prov, nom_prov = _codigo_y_nombre(fila[i_prov], 2)
            if cod_prov:
                conexion.execute("INSERT OR IGNORE INTO provincias VALUES (?, ?)", (cod_prov, nom_prov))
            cod_mun, nom_mun = _codigo_y_nombre(fila[i_mun], 5)
            if cod_mun:
                municipios.setdefault(cod_mun, nom_mun)
            if fila[i_sec].strip():
                cod_sec, _ = _codigo_y_nombre(fila[i_sec], 10)
                # El INE lista todas las secciones en todos los años: las que no
                # existen en un año aparecen sin dato y se omiten.
                if cod_sec and poblacion is not None:
                    conexion.execute("INSERT OR REPLACE INTO poblacion_seccion VALUES (?, ?, ?)",
                                     (cod_sec, anio, poblacion))
            elif cod_mun:
                conexion.execute("INSERT OR REPLACE INTO poblacion_municipio VALUES (?, ?, ?)",
                                 (cod_mun, anio, poblacion))
    conexion.executemany("INSERT INTO municipios VALUES (?, ?)", municipios.items())
    conexion.executemany("INSERT INTO claves VALUES (?, ?)",
                         [(k, c) for c, n in municipios.items() for k in claves_nombre(n)])
    if not municipios or not conexion.execute("SELECT 1 FROM poblacion_seccion LIMIT 1").fetchone():
        raise ErrorINE("El fichero del INE no contiene secciones censales reconocibles.")
    conexion.execute("INSERT INTO info VALUES ('descarga', ?)",
                     (datetime.now(timezone.utc).isoformat(timespec="seconds"),))
    conexion.commit()


def actualizar(bd=BD, url=URL_CSV):
    """Descarga la tabla y sustituye la copia local solo si todo ha ido bien."""
    bd = Path(bd)
    bd.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=bd.parent) as tmp:
        ruta_csv, nueva = Path(tmp) / "tabla.csv", Path(tmp) / "nueva.sqlite"
        try:
            with requests.get(url, stream=True, timeout=(15, 120)) as r:
                r.raise_for_status()
                with open(ruta_csv, "wb") as f:
                    for trozo in r.iter_content(1 << 20):
                        f.write(trozo)
        except requests.RequestException as e:
            raise ErrorINE(f"No se han podido descargar los datos del INE: {e}") from e
        conexion = sqlite3.connect(nueva)
        try:
            cargar_csv(ruta_csv, conexion)
        finally:
            conexion.close()
        os.replace(nueva, bd)


def conectar(bd=BD):
    if not Path(bd).exists():
        raise ErrorINE("Todavía no se han descargado los datos del INE.")
    conexion = sqlite3.connect(bd)
    conexion.row_factory = sqlite3.Row
    return conexion


def estado(conexion):
    return {
        "descarga": conexion.execute("SELECT valor FROM info WHERE clave='descarga'").fetchone()[0],
        "anios": [f[0] for f in conexion.execute(
            "SELECT DISTINCT anio FROM poblacion_seccion ORDER BY anio DESC")],
    }


_SQL_MUNICIPIO = """SELECT DISTINCT m.codigo, m.nombre, COALESCE(p.nombre, '') AS provincia
    FROM municipios m LEFT JOIN provincias p ON p.codigo = substr(m.codigo, 1, 2) """


def buscar(conexion, texto):
    """Municipios que corresponden a un nombre o código INE de cinco cifras.

    Devuelve (exacta, lista). Si no hay coincidencia exacta, propone parecidos.
    """
    texto = texto.strip()
    if re.fullmatch(r"\d{4,5}", texto):
        filas = conexion.execute(_SQL_MUNICIPIO + "WHERE m.codigo = ?", (texto.zfill(5),))
        return True, [dict(f) for f in filas]
    clave = normalizar(texto)
    if not clave:
        return False, []
    sql = _SQL_MUNICIPIO + "JOIN claves c ON c.municipio = m.codigo WHERE c.clave "
    filas = conexion.execute(sql + "= ? ORDER BY m.codigo", (clave,)).fetchall()
    if filas:
        return True, [dict(f) for f in filas]
    filas = conexion.execute(sql + "LIKE ? ORDER BY m.nombre LIMIT 20", (f"%{clave}%",))
    return False, [dict(f) for f in filas]


def secciones(conexion, codigos, anio):
    """Secciones censales de los municipios indicados, en el orden recibido."""
    resultado = []
    for codigo in dict.fromkeys(codigos):
        m = conexion.execute(_SQL_MUNICIPIO + "WHERE m.codigo = ?", (codigo,)).fetchone()
        if not m:
            raise ValueError(f"No existe el municipio {codigo}.")
        total = conexion.execute("SELECT poblacion FROM poblacion_municipio WHERE codigo=? AND anio=?",
                                 (codigo, anio)).fetchone()
        filas = conexion.execute(
            "SELECT codigo, poblacion FROM poblacion_seccion "
            "WHERE codigo >= ? AND codigo < ? AND anio = ? ORDER BY codigo",
            (codigo, codigo + ":", anio))
        resultado.append({**dict(m), "poblacion": total[0] if total else None, "secciones": [
            {"codigo": f["codigo"], "distrito": f["codigo"][5:7], "seccion": f["codigo"][7:],
             "poblacion": f["poblacion"]} for f in filas]})
    return resultado
