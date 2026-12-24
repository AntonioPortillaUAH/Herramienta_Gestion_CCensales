import pytest

from clasificar import clase, tipo_suelo


@pytest.mark.parametrize("medidas,esperada", [
    ((5, 95, 10, 10, 1, 5001), "Mixto"), ((5, 95, 10, 10, 1, 5000), "Rural"),
    ((5, 95, 10, 10, 5, 5001), "Rural"), ((5, 95, 0, 0, 0, 5001), "Rural"),
    ((10, 90, 10, 0, 0, 100), "Mixto"), ((90, 10, 10, 0, 0, 100), "Mixto"),
    ((95, 5, 10, 5, 0, 100), "Urbano"), ((95, 5, 10, 6, 0, 100), "Suburbano"),
    ((95, 5, 0, 0, 0, 100), "Urbano"), ((0, 0, 0, 0, 0, 100), "Sin datos")])
def test_clase(medidas, esperada):
    assert clase(*medidas) == esperada


def test_tipo_suelo():
    assert tipo_suelo("28005A00100003") == "rustico"
    assert tipo_suelo("28005A00109003") == "via"
    assert tipo_suelo("000300100VK78C") == "urbano"
