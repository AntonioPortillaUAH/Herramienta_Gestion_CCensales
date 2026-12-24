"""Genera los datos de la web a partir de la tabla de secciones censales del INE.

Fuente: Censo Anual de Población, resultados por secciones censales, tabla 65032.
El INE solo la ofrece como descarga completa (unos 250 MB).

Uso:  python generar_datos.py [tabla.csv]
Sin argumento, descarga la tabla. Las superficies salen de superficies.py.
"""
import csv
import json
import re
import shutil
import sys
import tempfile
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import geometria
import superficies

URL_CSV = "https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/65032.csv?nocab=1"
DESTINO = Path(__file__).resolve().parent / "web" / "datos"
GEO = ("Provincias", "Municipios", "Secciones", "Periodo")


class ErrorINE(Exception):
    """Los datos del INE no tienen el formato o el contenido esperado."""


def _codigo_y_nombre(texto, digitos):
    m = re.match(rf"(\d{{{digitos}}})(?!\d)\s*(.*)", texto.strip())
    return (m[1], m[2].strip()) if m else (None, None)


def _numero(texto):
    """«1.234» -> 1234. Devuelve None si no hay dato."""
    texto = texto.strip()
    return int(texto.replace(".", "")) if re.fullmatch(r"\d+|\d{1,3}(\.\d{3})+", texto) else None


def leer(ruta_csv):
    """Extrae la población total. Las secciones que no existen en un año
    figuran en la tabla sin dato, y así se conservan (None)."""
    provincias, municipios = {}, {}
    pob_mun, pob_sec = defaultdict(dict), defaultdict(lambda: defaultdict(dict))
    with open(ruta_csv, encoding="utf-8-sig", newline="") as f:
        lector = csv.reader(f, delimiter=";")
        cabecera = [c.strip() for c in next(lector, [])]
        if any(c not in cabecera for c in GEO) or cabecera[-1] != "Total":
            raise ErrorINE(f"El INE ha cambiado el formato de la tabla. Columnas: {cabecera}")
        i_prov, i_mun, i_sec, i_per = (cabecera.index(c) for c in GEO)
        otras = [i for i, c in enumerate(cabecera[:-1]) if c not in (*GEO, "Total Nacional")]
        for fila in lector:
            if len(fila) != len(cabecera) or any(fila[i] not in ("Total", "Ambos sexos") for i in otras):
                continue
            anio = re.search(r"\d{4}", fila[i_per])
            prov, nom_prov = _codigo_y_nombre(fila[i_prov], 2)
            mun, nom_mun = _codigo_y_nombre(fila[i_mun], 5)
            if not (anio and prov and mun):
                continue
            provincias[prov], municipios[mun] = nom_prov, nom_mun
            anio, poblacion = int(anio[0]), _numero(fila[-1])
            if fila[i_sec].strip():
                sec, _ = _codigo_y_nombre(fila[i_sec], 10)
                if not sec:
                    raise ErrorINE(f"Sección censal no reconocida: {fila[i_sec]}")
                pob_sec[mun][sec][anio] = poblacion
            else:
                pob_mun[mun][anio] = poblacion
    return provincias, municipios, pob_mun, pob_sec


def comprobar(municipios, pob_mun, pob_sec, anios):
    """La suma de las secciones debe coincidir con la población del municipio."""
    if not municipios or not anios:
        raise ErrorINE("El fichero no contiene secciones censales.")
    for mun in municipios:
        for anio in anios:
            suma = sum(p.get(anio) or 0 for p in pob_sec[mun].values())
            if suma != (pob_mun[mun].get(anio) or 0):
                raise ErrorINE(f"La población de {mun} en {anio} no cuadra con sus secciones.")


def cruzar(pob_sec, m2):
    """Toda sección habitada debe tener superficie. Las que tienen 0 habitantes y
    no figuran en la cartografía de ese año están suprimidas: se dejan sin dato."""
    for secciones in pob_sec.values():
        for sec, poblacion in secciones.items():
            for anio, habitantes in poblacion.items():
                if anio in m2 and habitantes is not None and sec not in m2[anio]:
                    if habitantes:
                        raise ErrorINE(f"La sección {sec} no figura en la cartografía de {anio}.")
                    poblacion[anio] = None


def generar(ruta_csv, destino=DESTINO, obtener_superficies=superficies.obtener):
    provincias, municipios, pob_mun, pob_sec = leer(ruta_csv)
    anios = sorted({a for p in pob_mun.values() for a in p}, reverse=True)
    comprobar(municipios, pob_mun, pob_sec, anios)
    m2 = obtener_superficies(anios)
    cruzar(pob_sec, m2)

    def escribir(nombre, datos):
        texto = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
        # Una línea por municipio: diferencias legibles en Git.
        (destino / nombre).write_text(re.sub(r"\],\"(?=\d{5}\")|\},\"(?=\d{5}\")",
                                             lambda m: m[0][:2] + "\n" + m[0][2:], texto) + "\n",
                                      encoding="utf-8")

    destino = Path(destino)
    destino.mkdir(parents=True, exist_ok=True)
    por_provincia = defaultdict(dict)
    for mun in sorted(municipios):
        por_provincia[mun[:2]][mun] = {
            "total": [pob_mun[mun].get(a) for a in anios],
            "secciones": {s[5:]: [p.get(a) for a in anios] for s, p in sorted(pob_sec[mun].items())},
            "m2": {s[5:]: [m2.get(a, {}).get(s) for a in anios] for s in sorted(pob_sec[mun])}}
    for prov, datos in por_provincia.items():
        escribir(f"{prov}.json", datos)
    escribir("indice.json", {
        "descarga": datetime.now(timezone.utc).isoformat(timespec="seconds"), "anios": anios,
        "provincias": dict(sorted(provincias.items())), "municipios": dict(sorted(municipios.items()))})
    return len(municipios), anios


def main():
    if len(sys.argv) > 1:
        resultado = generar(sys.argv[1])
    else:
        with tempfile.TemporaryDirectory() as tmp:
            ruta = Path(tmp) / "tabla.csv"
            with urllib.request.urlopen(URL_CSV, timeout=120) as r, open(ruta, "wb") as f:
                shutil.copyfileobj(r, f)
            resultado = generar(ruta)
    geometria.actualizar(max(superficies.leer()))
    print("Municipios: {}. Años: {}".format(*resultado))


if __name__ == "__main__":
    main()
