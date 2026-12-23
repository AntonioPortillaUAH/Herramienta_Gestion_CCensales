// Pruebas de la web con los datos publicados. Ejecución: node --test tests/web.test.mjs
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import {crearBuscador, seccionesDe} from "../web/js/censo.js";
import {crearLibro} from "../web/js/excel.js";

const leer = n => JSON.parse(readFileSync(new URL(`../web/datos/${n}.json`, import.meta.url)));
const indice = leer("indice"), buscar = crearBuscador(indice);
const ExcelJS = createRequire(import.meta.url)("../web/vendor/exceljs.min.js");

for (const [texto, codigo] of [
  ["Alcalá de Henares", "28005"], ["alcala de henares", "28005"], ["Las Rozas de Madrid", "28127"],
  ["Rozas de Madrid, Las", "28127"], ["L'Hospitalet de Llobregat", "08101"], ["ALACANT", "03014"],
  ["San Sebastián", "20069"], ["A Coruña", "15030"], ["28079", "28079"], ["3014", "03014"]]) {
  test(`búsqueda exacta: ${texto}`, () => {
    const r = buscar(texto);
    assert.equal(r.exacta, true);
    assert.deepEqual(r.candidatos.map(c => c.codigo), [codigo]);
  });
}

test("búsqueda ambigua, parcial y sin resultados", () => {
  assert.deepEqual(buscar("Arroyomolinos").candidatos.map(c => c.codigo), ["10023", "28015"]);
  const parcial = buscar("Vitoria");
  assert.equal(parcial.exacta, false);
  assert.ok(parcial.candidatos.some(c => c.codigo === "01059"));
  assert.deepEqual(buscar("zzzz").candidatos, []);
  assert.deepEqual(buscar("99999").candidatos, []);
});

test("todas las secciones suman la población de su municipio", () => {
  const codigos = [];
  for (const f of readdirSync(new URL("../web/datos/", import.meta.url)).filter(f => /^\d\d\.json$/.test(f))) {
    const datos = leer(f.slice(0, 2));
    for (const c in datos) {
      codigos.push(c);
      indice.anios.forEach((_, i) => {
        const {poblacion, secciones} = seccionesDe(c, datos, i);
        for (const s of secciones) {
          assert.ok(s.km2 > 0, s.codigo);
          assert.equal(s.densidad, s.poblacion / s.km2);
        }
        assert.equal(secciones.reduce((s, x) => s + x.poblacion, 0), poblacion ?? 0, c);
      });
    }
  }
  assert.deepEqual(codigos.sort(), Object.keys(indice.municipios).sort());
});

test("superficie total de las provincias, frente a la oficial (km²)", () => {
  for (const [provincia, oficial] of [["28", 8028], ["35", 4066], ["38", 3381], ["08", 7728]]) {
    const datos = leer(provincia);
    const km2 = Object.keys(datos).flatMap(c => seccionesDe(c, datos, 0).secciones).reduce((s, x) => s + x.km2, 0);
    assert.ok(Math.abs(km2 / oficial - 1) < 0.01, `${provincia}: ${km2}`);
  }
});

test("Excel", async () => {
  const m = {codigo: "03014", nombre: "Alicante/Alacant", provincia: "Alicante/Alacant",
             ...seccionesDe("03014", leer("03"), 0)};
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await crearLibro(ExcelJS, [m], indice.anios[0], indice.descarga).xlsx.writeBuffer());
  const ws = libro.getWorksheet("Secciones");
  assert.equal(ws.rowCount, m.secciones.length + 1);
  assert.deepEqual(ws.getRow(2).values.slice(1),
    ["Alicante/Alacant", "03014", "Alicante/Alacant", "01", m.secciones[0].seccion, m.secciones[0].codigo,
     m.secciones[0].poblacion, m.secciones[0].km2, m.secciones[0].densidad]);
  assert.equal(libro.getWorksheet("Resumen").getCell("E2").value, m.poblacion);
});
