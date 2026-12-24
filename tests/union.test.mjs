// Pruebas de la unión de secciones. Ejecución: node --test tests/*.test.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import {COLORES_CALOR, colorCalor, crearEscala, tramo} from "../web/js/calor.js";
import {descodificar} from "../web/js/catastro.js";
import {preparar} from "../web/js/geometria.js";
import {comun, contiguas, restar, sonContiguas, unir} from "../web/js/poligonos.js";

globalThis.ClipperLib = createRequire(import.meta.url)("../web/vendor/clipper.js");
const cuadro = (x, y, l = 100) => [[x, y, x + l, y, x + l, y + l, x, y + l]];
const area = anillos => preparar(anillos).area;

test("escala de calor", () => {
  assert.equal(COLORES_CALOR.length, 10);
  const d = Array.from({length: 100}, (_, i) => i + 1), cortes = crearEscala(d), n = Array(10).fill(0);
  d.forEach(x => n[tramo(x, cortes)]++);
  assert.deepEqual(n, Array(10).fill(10));
  const pocas = crearEscala([10, 10240]);
  assert.equal(pocas.length, 9);
  assert.equal(colorCalor(10, pocas), COLORES_CALOR[0]);
  assert.equal(colorCalor(10240, pocas), COLORES_CALOR[9]);
  assert.equal(colorCalor(0, pocas), COLORES_CALOR[0]);
  assert.deepEqual(crearEscala([0]), []);
});

test("contigüidad: exige límite común, no solo un punto", () => {
  assert.ok(contiguas(cuadro(0, 0), cuadro(100, 50)));
  assert.ok(!contiguas(cuadro(0, 0), cuadro(100, 100)));
  assert.ok(!contiguas(cuadro(0, 0), cuadro(105, 0)));
  assert.ok(sonContiguas([cuadro(0, 0), cuadro(200, 0), cuadro(100, 0)]));
  assert.ok(!sonContiguas([cuadro(0, 0), cuadro(200, 0)]));
});

test("recortar y unir conserva la superficie", () => {
  const s = cuadro(0, 0), c = cuadro(50, -10, 200), urb = comun(c, s), rur = restar(s, c);
  assert.equal(area(urb), 5000);
  assert.equal(area(rur), 5000);
  assert.ok(contiguas(urb, rur));
  const u = unir([urb, rur, cuadro(100, 0)]);
  assert.equal(u.length, 1);
  assert.equal(area(u), 20000);
});

test("secciones reales: el municipio unido no tiene huecos entre secciones", () => {
  const datos = JSON.parse(readFileSync(new URL("../web/secciones/28.json", import.meta.url)))["28005"];
  const anillos = Object.values(datos).map(s => s.map(descodificar));
  const u = unir(anillos), suma = anillos.reduce((t, a) => t + area(a), 0);
  assert.equal(u.length, 1);
  assert.ok(Math.abs(area(u) / suma - 1) < 1e-4);
  assert.ok(sonContiguas(anillos));
});
