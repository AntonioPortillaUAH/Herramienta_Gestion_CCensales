// Libro de Excel. Los códigos van como texto: conservan los ceros iniciales.

function hoja(libro, nombre, columnas, filas) {
  const ws = libro.addWorksheet(nombre, {views: [{state: "frozen", ySplit: 1}]});
  ws.columns = columnas.map(([header, width, numero]) => ({header, width, style: numero ? {numFmt: "#,##0"} : {}}));
  ws.addRows(filas);
  ws.getRow(1).eachCell(celda => {
    celda.font = {bold: true, color: {argb: "FFFFFFFF"}};
    celda.fill = {type: "pattern", pattern: "solid", fgColor: {argb: "FF1F4E79"}};
  });
  ws.autoFilter = {from: {row: 1, column: 1}, to: {row: filas.length + 1, column: columnas.length}};
}

export function crearLibro(ExcelJS, municipios, anio, descarga) {
  const libro = new ExcelJS.Workbook();
  const comunes = [["Provincia", 24], ["Código municipio", 18], ["Municipio", 36]];
  hoja(libro, "Secciones",
    [...comunes, ["Distrito", 10], ["Sección", 10], ["Código sección censal", 24], ["Población", 12, true]],
    municipios.flatMap(m => m.secciones.map(s =>
      [m.provincia, m.codigo, m.nombre, s.distrito, s.seccion, s.codigo, s.poblacion])));
  hoja(libro, "Resumen",
    [...comunes, ["N.º de secciones", 18, true], ["Población", 12, true]],
    municipios.map(m => [m.provincia, m.codigo, m.nombre, m.secciones.length, m.poblacion]));
  const fuente = libro.addWorksheet("Fuente");
  fuente.columns = [{width: 30, style: {font: {bold: true}}}, {width: 80}];
  fuente.addRows([
    ["Fuente", "INE, Censo Anual de Población, resultados por secciones censales"],
    ["Tabla", "https://www.ine.es/jaxiT3/Tabla.htm?t=65032"],
    ["Fecha de referencia", `1 de enero de ${anio}`],
    ["Descarga de los datos (UTC)", descarga],
    ["Nota", "Solo se incluyen las secciones con dato de población en el año elegido."],
  ]);
  return libro;
}
