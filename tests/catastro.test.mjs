// Pruebas de la clasificación con un municipio ficticio. Ejecución: node --test tests/*.test.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {deflateRawSync} from "node:zlib";
import {analizar, clase, descodificar, porcentajeUrbano, tipoSuelo} from "../web/js/catastro.js";
import {dividir, partes} from "../web/js/division.js";
import {areaComun, cambiarHuso, contiene, preparar, puntoInterior} from "../web/js/geometria.js";

const cuadro = (x, y, l) => [x, y, x + l, y, x + l, y + l, x, y + l];
const hueco = (x, y, l) => [x, y, x, y + l, x + l, y + l, x + l, y];
const cerca = (a, b, margen = 1e-6) => assert.ok(Math.abs(a - b) < margen, `${a} ≠ ${b}`);

test("área común, con huecos y partes", () => {
  const a = preparar([cuadro(0, 0, 10), hueco(4, 4, 2)]);
  cerca(a.area, 96);
  cerca(areaComun(a, a), 96);
  cerca(areaComun(a, preparar([cuadro(5, 5, 10)])), 24);
  cerca(areaComun(preparar([cuadro(5, -50, 100)]), a), 48);
  cerca(areaComun(a, preparar([cuadro(-2, -2, 4), cuadro(8, 8, 9)])), 8);
  cerca(areaComun(a, preparar([[0, 0, 10, 0, 0, 10]])), 48);
  assert.equal(areaComun(a, preparar([cuadro(20, 0, 5)])), 0);
});

test("punto interior", () => {
  const u = preparar([[0, 0, 10, 0, 10, 1, 1, 1, 1, 9, 10, 9, 10, 10, 0, 10]]);
  assert.ok(contiene(u, ...puntoInterior(u)));
  assert.ok(!contiene(u, 5, 5));
});

test("cambio de huso (valores de PROJ)", () => {
  for (const [x, y, huso, x2, y2] of [[465000, 4480000, 31, -43809.4018, 4499715.6724], [-500000, 3150000, 28, 681747.0443, 3109381.0576]]) {
    const r = cambiarHuso(x, y, 30, huso);
    cerca(r[0], x2, 1e-3); cerca(r[1], y2, 1e-3);
  }
});

test("tipo de suelo", () => {
  assert.equal(tipoSuelo("28005A00100003"), "rustico");
  assert.equal(tipoSuelo("28005A00109003"), "via");
  assert.equal(tipoSuelo("000300100VK78C"), "urbano");
});

test("reglas de clasificación", () => {
  for (const [urbano, rustico, viviendas, bajaDensidad, viviendasRustico, habitantes, esperada] of [
    [5, 95, 10, 10, 1, 5001, "Mixto"], [5, 95, 10, 10, 1, 5000, "Rural"], [5, 95, 10, 10, 5, 5001, "Rural"],
    [5, 95, 0, 0, 0, 5001, "Rural"], [10, 90, 10, 0, 0, 100, "Mixto"], [90, 10, 10, 0, 0, 100, "Mixto"],
    [95, 5, 10, 5, 0, 100, "Urbano"], [95, 5, 10, 6, 0, 100, "Suburbano"], [95, 5, 0, 0, 0, 100, "Urbano"],
    [0, 0, 0, 0, 0, 100, "Sin datos"]])
    assert.equal(clase({urbano, rustico, viviendas, bajaDensidad, viviendasRustico}, habitantes, 10, 90), esperada);
  const m = {urbano: 30, rustico: 70, viviendas: 1, bajaDensidad: 0, viviendasRustico: 0};
  assert.deepEqual([clase(m, 1, 40, 80), clase(m, 1, 20, 25), clase(m, 1, 20, 80)], ["Rural", "Urbano", "Mixto"]);
});

function zip(nombre, contenido) {
  const datos = deflateRawSync(contenido), n = Buffer.from(nombre), local = Buffer.alloc(30), central = Buffer.alloc(46), fin = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(n.length, 26);
  central.writeUInt32LE(0x02014b50); central.writeUInt16LE(8, 10); central.writeUInt32LE(datos.length, 20); central.writeUInt16LE(n.length, 28);
  return {n, local, datos, central, fin};
}
function fichero(name, entradas) {
  const partes = [], indice = [];
  let posicion = 0;
  for (const {n, local, datos, central} of entradas) {
    central.writeUInt32LE(posicion, 42);
    partes.push(local, n, datos); indice.push(central, n);
    posicion += 30 + n.length + datos.length;
  }
  const directorio = Buffer.concat(indice), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50); fin.writeUInt32LE(directorio.length, 12); fin.writeUInt32LE(posicion, 16);
  return Object.assign(new Blob([...partes, directorio, fin]), {name});
}
const poligono = a => `<gml:exterior><gml:posList srsDimension="2"> ${a.join(" ")} ${a[0]} ${a[1]}</gml:posList></gml:exterior>`;
const parcela = (ref, a) => `<cp:CadastralParcel><gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/25830">${poligono(a)}`
  + `</gml:MultiSurface><cp:nationalCadastralReference>${ref}</cp:nationalCadastralReference></cp:CadastralParcel>`;
const parte = (ref, i, n) => `<bu-ext2d:BuildingPart><base:localId>${ref}_part${i}</base:localId>`
  + `<bu-ext2d:numberOfFloorsAboveGround>${n}</bu-ext2d:numberOfFloorsAboveGround></bu-ext2d:BuildingPart>`;
const edificio = (ref, a, n) => `<bu-ext2d:Building><base:localId>${ref}</base:localId>${poligono(a)}`
  + `<bu-ext2d:numberOfDwellings>${n}</bu-ext2d:numberOfDwellings></bu-ext2d:Building>`;

const C = "28005", X = 460000, Y = 4480000;
const [chale, bloque, campo] = ["0000001VK0000", "0000002VK0000", "28005A00100001"].map(r => r.padEnd(14, "X").slice(0, 14));
const parcelas = fichero("cp.zip", [zip(`A.ES.SDGC.CP.${C}.cadastralparcel.gml`, parcela(chale, cuadro(X, Y, 20))
  + parcela(bloque, cuadro(X + 20, Y, 20)) + parcela(campo, cuadro(X + 90, Y, 20)))]);
const edificios = codigo => fichero("bu.zip", [
  zip(`A.ES.SDGC.BU.${codigo}.buildingpart.gml`, parte(chale, 1, 2) + parte(chale, 2, 1) + parte(bloque, 1, 6)),
  zip(`A.ES.SDGC.BU.${codigo}.building.gml`, edificio(chale, cuadro(X + 5, Y + 5, 5), 1) + edificio(bloque, cuadro(X + 25, Y + 5, 5), 12))]);
const seccion = x => [[x, Y, 100, 0, 0, 100, -100, 0]];
const leerSecciones = async n => n === "indice"
  ? {anio: 2026, provincias: {28: [X, Y, X + 200, Y + 100], "08": [0, 0, 1, 1]}}
  : {[C]: {"01001": seccion(X), "01002": seccion(X + 100)}, 28006: {"01001": seccion(X + 900)}};

test("proceso completo", async () => {
  const r = await analizar({ficheroParcelas: parcelas, ficheroEdificios: edificios(C), leerSecciones});
  assert.equal(r.municipio, C);
  const [a, b] = r.secciones;
  assert.deepEqual([a.codigo, b.codigo], ["2800501001", "2800501002"]);
  cerca(a.medidas.urbano, 800); cerca(a.medidas.rustico, 200); cerca(b.medidas.rustico, 200);
  cerca(porcentajeUrbano(a.medidas), 80);
  assert.ok(a.division.proporcion > 0.3 && a.division.proporcion < 0.7);
  assert.equal(b.division, null);
  assert.deepEqual([a.medidas.viviendas, a.medidas.bajaDensidad, b.medidas.viviendas], [13, 1, 0]);
});

test("división en parte urbana y rural", () => {
  // Dos manzanas separadas por una calle; una franja sin parcela las separa del campo.
  const forma = preparar([cuadro(1000, 2000, 400)]);
  const franja = (x, ancho) => preparar([[x, 2000, x + ancho, 2000, x + ancho, 2400, x, 2400]]);
  const d = dividir(forma, [franja(1000, 80), franja(1100, 80)], [franja(1220, 180)]);
  cerca(d.proporcion, 0.5, 0.01);                       // La calle es urbana y la franja se reparte.
  cerca(areaComun(preparar(d.anillos), forma), 80000, 800);
  assert.equal(dividir(forma, [franja(1000, 80)], []), null);
});

test("reparto de población y superficie", () => {
  const s = {codigo: "2800501001", poblacion: 1001, km2: 2, division: {proporcion: 0.25}};
  const [u, r] = partes(s, 90);
  assert.deepEqual([u.codigo, u.poblacion, u.km2, u.densidad], ["2800501001_urb", 901, 0.5, 1802]);
  assert.deepEqual([r.codigo, r.poblacion, r.km2], ["2800501001_rur", 100, 1.5]);
  for (let p = 0; p <= 100; p += 0.5) assert.equal(partes(s, p)[0].poblacion + partes(s, p)[1].poblacion, 1001);
  assert.equal(partes({...s, poblacion: null}, 50)[1].poblacion, null);
});

test("ficheros equivocados", async () => {
  const e = (p, b) => analizar({ficheroParcelas: p, ficheroEdificios: b, leerSecciones});
  await assert.rejects(e(edificios(C), parcelas), /no contiene parcelas/);
  await assert.rejects(e(parcelas, edificios("28006")), /municipios distintos/);
  await assert.rejects(e(Object.assign(new Blob(["x"]), {name: "x"}), parcelas), /ZIP válido/);
});

test("los límites publicados casan con los datos de población", () => {
  const leer = r => JSON.parse(readFileSync(new URL(`../web/${r}.json`, import.meta.url)));
  const {anio, provincias} = leer("secciones/indice"), i = leer("datos/indice").anios.indexOf(anio);
  assert.equal(Object.keys(provincias).length, 52);
  for (const p in provincias) {
    const datos = leer(`datos/${p}`), limites = leer(`secciones/${p}`);
    for (const m in datos)
      assert.deepEqual(Object.keys(limites[m]).sort(),
        Object.keys(datos[m].secciones).filter(s => datos[m].secciones[s][i] !== null).sort(), m);
  }
  const forma = preparar(leer("secciones/28")["28005"]["01001"].map(descodificar));
  cerca(forma.area / leer("datos/28")["28005"].m2["01001"][i], 1, 0.02);
});
