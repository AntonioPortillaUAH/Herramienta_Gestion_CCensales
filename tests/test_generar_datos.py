"""Pruebas con datos ficticios en el formato del INE."""
import json

import pytest

from generar_datos import ErrorINE, generar

CAB = "\ufeffTotal Nacional;Provincias;Municipios;Secciones;Sexo;Nacionalidad;Periodo;Total\n"
MUN = "Total Nacional;28 Madrid;28127 Rozas de Madrid, Las;"
SEC = MUN + "2812701001 Rozas de Madrid, Las sección 01001;"
CSV = CAB + "\n".join([
    "Total Nacional;;;;Total;Total;2025;9.999", "Total Nacional;28 Madrid;;;Total;Total;2025;5.000",
    MUN + ";Total;Total;2025;2.300", MUN + ";Total;Total;2024;990",
    MUN + "2812701002 Rozas de Madrid, Las sección 01002;Total;Total;2025;1.300",
    MUN + "2812701002 Rozas de Madrid, Las sección 01002;Total;Total;2024;",
    SEC + "Total;Total;2025;1.000", SEC + "Total;Total;2024;990",
    SEC + "Hombres;Total;2025;480", SEC + "Total;Española;2025;900"]) + "\n"


def ejecutar(tmp_path, texto):
    ruta = tmp_path / "t.csv"
    ruta.write_text(texto, encoding="utf-8")
    generar(ruta, tmp_path / "datos")
    return [json.loads((tmp_path / "datos" / n).read_text(encoding="utf-8")) for n in ("indice.json", "28.json")]


def test_generar(tmp_path):
    indice, madrid = ejecutar(tmp_path, CSV)
    assert indice["anios"] == [2025, 2024]
    assert indice["municipios"] == {"28127": "Rozas de Madrid, Las"}
    assert madrid == {"28127": {"total": [2300, 990],
                                "secciones": {"01001": [1000, 990], "01002": [1300, None]}}}


@pytest.mark.parametrize("texto", [
    CSV.replace(";1.300", ";1.301"), CSV.replace("Secciones", "Otra"), CAB])
def test_datos_incorrectos_no_se_publican(tmp_path, texto):
    with pytest.raises(ErrorINE):
        ejecutar(tmp_path, texto)
    assert not (tmp_path / "datos").exists()
