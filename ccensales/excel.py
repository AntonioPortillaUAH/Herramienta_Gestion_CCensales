"""Generación del libro de Excel. Los códigos van como texto: conservan los ceros."""
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

from . import ine


def _hoja(ws, cabecera, filas, anchos):
    ws.append(cabecera)
    for fila in filas:
        ws.append(fila)
    for celda in ws[1]:
        celda.font = Font(bold=True, color="FFFFFF")
        celda.fill = PatternFill("solid", fgColor="1F4E79")
    for i, ancho in enumerate(anchos, 1):
        ws.column_dimensions[get_column_letter(i)].width = ancho
    for fila in ws.iter_rows(min_row=2):
        for celda in fila:
            if isinstance(celda.value, int):
                celda.number_format = "#,##0"
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions


def crear(municipios, anio, descarga):
    libro = Workbook()
    ws = libro.active
    ws.title = "Secciones"
    _hoja(ws, ["Provincia", "Código municipio", "Municipio", "Distrito", "Sección",
               "Código sección censal", "Población"],
          [[m["provincia"], m["codigo"], m["nombre"], s["distrito"], s["seccion"], s["codigo"],
            s["poblacion"]] for m in municipios for s in m["secciones"]],
          [24, 18, 36, 10, 10, 24, 12])
    _hoja(libro.create_sheet("Resumen"),
          ["Provincia", "Código municipio", "Municipio", "N.º de secciones",
           "Suma de las secciones", "Población del municipio"],
          [[m["provincia"], m["codigo"], m["nombre"], len(m["secciones"]),
            sum(s["poblacion"] for s in m["secciones"]), m["poblacion"]] for m in municipios],
          [24, 18, 36, 18, 24, 26])
    ws = libro.create_sheet("Fuente")
    for fila in (["Fuente", ine.FUENTE], ["Tabla", ine.URL_TABLA],
                 ["Fecha de referencia", f"1 de enero de {anio}"], ["Descarga de los datos (UTC)", descarga],
                 ["Nota", "Solo se incluyen las secciones con dato de población en el año elegido."]):
        ws.append(fila)
        ws.cell(ws.max_row, 1).font = Font(bold=True)
    ws.column_dimensions["A"].width = 30
    ws.column_dimensions["B"].width = 80
    salida = BytesIO()
    libro.save(salida)
    salida.seek(0)
    return salida
