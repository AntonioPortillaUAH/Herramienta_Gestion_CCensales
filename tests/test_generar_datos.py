"""Pruebas con datos ficticios en el formato del INE."""
import json

import pytest

from generar_datos import ErrorINE, generar
from superficies import _area

CAB = "\ufeffTotal Nacional;Provincias;Municipios;Secciones;Sexo;Nacionalidad;Periodo;Total\n"
MUN = "Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;"
SEC = MUN + "2812701001 Rozas de Madrid, Las sección 01001;"
CSV = CAB + "\n".join([
    "Total Nacional;;;;Total;Total;2025;9.999", "Total Nacional;28 Madrid;;;Total;Total;2025;5.000",
    MUN + ";Total;Total;2025;2.300", MUN + ";Total;Total;2024;990",
    MUN + "2812701002 Rozas de Madrid, Las sección 01002;Total;Total;2025;1.300",
    MUN + "2812701002 Rozas de Madrid, Las sección 01002;Total;Total;2024;",
    SEC + "Total;Total;2025;1.000",
    MUN + "2812701003 Rozas de Madrid, Las sección 01003;Total;Total;2025;0", SEC + "Total;Total;2024;990",
    SEC + "Hombres;Total;2025;480", SEC + "Total;Española;2025;900"]) + "\n"


M2 = {2025: {"2812701001": 500000, "2812701002": 2000000}, 2024: {"2812701001": 2500000}}


def ejecutar(tmp_path, texto, m2=M2):
    ruta = tmp_path / "t.csv"
    ruta.write_text(texto, encoding="utf-8")
    generar(ruta, tmp_path / "datos", lambda anios: m2)
    return [json.loads((tmp_path / "datos" / n).read_text(encoding="utf-8")) for n in ("indice.json", "28.json")]


def test_generar(tmp_path):
    indice, madrid = ejecutar(tmp_path, CSV)
    assert indice["anios"] == [2025, 2024]
    assert indice["municipios"] == {"28127": "Rozas de Madrid, Las"}
    assert madrid == {"28127": {"total": [2300, 990],
                                "secciones": {"01001": [1000, 990], "01002": [1300, None], "01003": [None, None]},
                                "m2": {"01001": [500000, 2500000], "01002": [2000000, None],
                                       "01003": [None, None]}}}


def test_seccion_habitada_sin_cartografia(tmp_path):
    with pytest.raises(ErrorINE):
        ejecutar(tmp_path, CSV, {2025: {"2812701001": 500000}})


def test_anio_sin_cartografia(tmp_path):
    _, madrid = ejecutar(tmp_path, CSV, {2024: M2[2024]})
    assert madrid["28127"]["m2"]["01001"] == [None, 2500000]


def test_area_descuenta_huecos():
    cuadrado = lambda x, y, l: ([x, x, x + l, x + l, x], [y, y + l, y + l, y, y])
    fuera, dentro = cuadrado(0, 0, 10), cuadrado(2, 2, 4)
    assert abs(_area(*fuera) + _area(dentro[0][::-1], dentro[1][::-1])) == 84


@pytest.mark.parametrize("texto", [
    CSV.replace(";1.300", ";1.301"), CSV.replace("Secciones", "Otra"), CAB])
def test_datos_incorrectos_no_se_publican(tmp_path, texto):
    with pytest.raises(ErrorINE):
        ejecutar(tmp_path, texto)
    assert not (tmp_path / "datos").exists()
