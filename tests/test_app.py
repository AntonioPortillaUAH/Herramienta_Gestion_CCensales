"""Pruebas con datos ficticios en el formato del INE."""
import sqlite3
from io import BytesIO

import pytest
from openpyxl import load_workbook

from ccensales import ine
from ccensales.app import crear_app

CSV = """Total Nacional;Provincias;Municipios;Secciones;Sexo;Nacionalidad;Periodo;Total
Total Nacional;;;;Total;Total;2025;9.999
Total Nacional;28 Madrid;;;Total;Total;2025;5.000
Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;;Total;Total;2025;2.300
Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;2812701002 Rozas de Madrid, Las sección 01002;Total;Total;2025;1.300
Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;2812701001 Rozas de Madrid, Las sección 01001;Total;Total;2025;1.000
Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;2812701001 Rozas de Madrid, Las sección 01001;Hombres;Total;2025;480
Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;2812701001 Rozas de Madrid, Las sección 01001;Total;Española;2025;900
Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;2812701001 Rozas de Madrid, Las sección 01001;Total;Total;2024;990
Total Nacional;03 Alicante/Alacant;03014 Alicante/Alacant;0301401001 Alicante/Alacant sección 01001;Total;Total;2025;70
Total Nacional;03 Alicante/Alacant;03014 Alicante/Alacant;0301401002 Alicante/Alacant sección 01002;Total;Total;2025;
"""


@pytest.fixture(params=["utf-8", "iso-8859-15"])
def cliente(tmp_path, request):
    ruta = tmp_path / "t.csv"
    ruta.write_text(CSV, encoding=request.param)
    bd = tmp_path / "t.sqlite"
    conexion = sqlite3.connect(bd)
    ine.cargar_csv(ruta, conexion)
    conexion.close()
    return crear_app(bd).test_client()


@pytest.mark.parametrize("texto,codigo", [
    ("Las Rozas de Madrid", "28127"), ("rozas de madrid, las", "28127"), ("28127", "28127"),
    ("ALACANT", "03014"), ("3014", "03014")])
def test_buscar_exacto(cliente, texto, codigo):
    r = cliente.post("/api/buscar", json={"municipios": [texto]}).json[0]
    assert r["exacta"] and [c["codigo"] for c in r["candidatos"]] == [codigo]


def test_buscar_parcial_e_inexistente(cliente):
    a, b = cliente.post("/api/buscar", json={"municipios": ["rozas de", "zzz"]}).json
    assert not a["exacta"] and a["candidatos"][0]["codigo"] == "28127"
    assert b["candidatos"] == []


def test_secciones(cliente):
    m = cliente.post("/api/secciones", json={"codigos": ["28127"], "anio": 2025}).json["municipios"][0]
    assert [(s["codigo"], s["poblacion"]) for s in m["secciones"]] == [("2812701001", 1000), ("2812701002", 1300)]
    assert m["poblacion"] == 2300


def test_excel(cliente):
    r = cliente.post("/api/excel", json={"codigos": ["28127", "03014"], "anio": 2025})
    libro = load_workbook(BytesIO(r.data))
    filas = list(libro["Secciones"].values)
    assert filas[1] == ("Madrid", "28127", "Rozas de Madrid, Las", "01", "001", "2812701001", 1000)
    assert filas[3][5:] == ("0301401001", 70)
    assert len(filas) == 4  # se omite la sección sin dato
    assert list(libro["Resumen"].values)[1][3:] == (2, 2300, 2300)


def test_errores(cliente, tmp_path):
    assert cliente.post("/api/secciones", json={"codigos": ["99999"]}).status_code == 400
    assert cliente.post("/api/secciones", json={"codigos": ["28127"], "anio": 1990}).status_code == 400
    assert cliente.post("/api/buscar", json=[]).status_code == 400
    assert crear_app(tmp_path / "no.sqlite").test_client().get("/api/estado").status_code == 503
