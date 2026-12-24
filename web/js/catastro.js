// Lectura de las descargas INSPIRE del Catastro y clasificación de las secciones.
import {dividir} from "./division.js";
import {areaComun, cajasSeTocan, cambiarHuso, contiene, orientar, preparar, puntoInterior} from "./geometria.js";

const PLANTAS_MAX = 3;         // Vivienda de baja densidad: edificio de hasta 3 plantas...
const PARCELA_MIN = 100;       // ...con al menos 100 m² de parcela por vivienda.
const HABITANTES_MIN = 5000;   // Municipio con casco urbano: véase clase().
const HUSO_INE = 30;

// --- Fichero ZIP ---

async function entradasZip(fichero) {
  const cola = new DataView(await fichero.slice(Math.max(0, fichero.size - 65557)).arrayBuffer());
  let i = cola.byteLength - 22;
  while (i >= 0 && cola.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error(`«${fichero.name}» no es un fichero ZIP válido.`);
  const inicio = cola.getUint32(i + 16, true), dir = new DataView(
    await fichero.slice(inicio, inicio + cola.getUint32(i + 12, true)).arrayBuffer());
  const entradas = [];
  for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
    const n = dir.getUint16(p + 28, true);
    entradas.push({
      nombre: new TextDecoder("latin1").decode(new Uint8Array(dir.buffer, p + 46, n)),
      metodo: dir.getUint16(p + 10, true), tamano: dir.getUint32(p + 20, true), posicion: dir.getUint32(p + 42, true)});
    p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  return entradas;
}

async function buscarGml(fichero, tipo, descripcion) {
  const entrada = (await entradasZip(fichero)).find(e => e.nombre.toLowerCase().endsWith(`.${tipo}.gml`));
  if (!entrada) throw new Error(`«${fichero.name}» no contiene ${descripcion} del Catastro.`);
  return entrada;
}

// Recorre los elementos de un GML sin cargarlo entero en memoria.
async function* elementos(fichero, entrada, cierre, avance) {
  const local = new DataView(await fichero.slice(entrada.posicion, entrada.posicion + 30).arrayBuffer());
  const inicio = entrada.posicion + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  let leido = 0;
  let flujo = fichero.slice(inicio, inicio + entrada.tamano).stream().pipeThrough(new TransformStream({
    transform(trozo, c) { leido += trozo.length; avance(leido); c.enqueue(trozo); }}));
  if (entrada.metodo === 8) flujo = flujo.pipeThrough(new DecompressionStream("deflate-raw"));
  const lector = flujo.getReader(), texto = new TextDecoder("latin1");
  let resto = "";
  for (;;) {
    const {done, value} = await lector.read();
    if (done) return;
    const buscarDesde = Math.max(0, resto.length - cierre.length);
    resto += texto.decode(value, {stream: true});
    let desde = 0, fin = resto.indexOf(cierre, buscarDesde);
    while (fin >= 0) {
      yield resto.slice(desde, fin);
      desde = fin + cierre.length;
      fin = resto.indexOf(cierre, desde);
    }
    resto = resto.slice(desde);
  }
}

// --- GML ---

const campo = (gml, nombre) => gml.match(new RegExp(`<[\\w-]+:${nombre}>([^<]*)<`))?.[1] ?? "";
const identificador = gml => gml.match(/<(?:[\w-]+:)?localId>([^<]*)</)?.[1] ?? "";

export function anillosGml(gml) {
  const anillos = [];
  let exterior = true;
  for (const m of gml.matchAll(/<gml:(exterior|interior)>|<gml:posList[^>]*>([^<]*)</g)) {
    if (m[1]) { exterior = m[1] === "exterior"; continue; }
    const v = m[2].trim().split(/\s+/).map(Number);
    if (v.length >= 8) anillos.push(orientar(v.slice(0, -2), exterior));
  }
  return anillos;
}

// --- Clasificación ---

// Referencia rústica: municipio (5), sector (1), polígono (3) y parcela (5). Las
// parcelas 9000 y siguientes son caminos, carreteras y cauces.
export function tipoSuelo(referencia) {
  const m = /^\d{5}[A-Z]\d{3}(\d{5})$/.exec(referencia);
  if (!m) return "urbano";
  return Number(m[1]) >= 9000 ? "via" : "rustico";
}

// `minimo` y `maximo`: porcentajes de suelo urbano entre los que la sección es mixta.
// Por debajo del mínimo también es mixta, y no rural, si la mayoría de sus viviendas
// está en suelo urbano y el municipio supera los 5000 habitantes.
export function clase(m, habitantesMunicipio, minimo, maximo) {
  if (!(m.urbano + m.rustico)) return "Sin datos";
  const porcentaje = porcentajeUrbano(m);
  if (porcentaje < minimo) {
    const enCasco = m.viviendas && m.viviendasRustico / m.viviendas < 0.5;
    return enCasco && habitantesMunicipio > HABITANTES_MIN ? "Mixto" : "Rural";
  }
  if (porcentaje <= maximo) return "Mixto";
  return m.viviendas && m.bajaDensidad / m.viviendas > 0.5 ? "Suburbano" : "Urbano";
}

export const porcentajeUrbano = m => 100 * m.urbano / (m.urbano + m.rustico);

// --- Proceso ---

// Deshace la codificación por diferencias de web/secciones/.
export function descodificar(anillo) {
  let x = 0, y = 0;
  return anillo.map((v, i) => i % 2 ? (y += v) : (x += v));
}

// El código del Catastro no siempre coincide con el del INE: el municipio se
// identifica por la posición de las parcelas.
async function identificarMunicipio(parcelas, huso, leerSecciones) {
  const paso = Math.max(1, Math.floor(parcelas.length / 300));
  const puntos = parcelas.filter((_, i) => i % paso === 0)
    .map(p => cambiarHuso(...puntoInterior(p.forma), huso, HUSO_INE));
  const {provincias, anio} = await leerSecciones("indice");
  let mejor = {aciertos: 0};
  for (const [provincia, [x0, y0, x1, y1]] of Object.entries(provincias)) {
    if (!puntos.some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue;
    for (const [municipio, datos] of Object.entries(await leerSecciones(provincia))) {
      const secciones = Object.entries(datos).map(([c, anillos]) => ({codigo: municipio + c, anillos: anillos.map(descodificar)}));
      const formas = secciones.map(s => preparar(s.anillos));
      const aciertos = puntos.filter(([x, y]) => formas.some(f => contiene(f, x, y))).length;
      if (aciertos > mejor.aciertos) mejor = {aciertos, municipio, secciones, anio};
    }
  }
  if (mejor.aciertos < puntos.length / 2) throw new Error("No se ha podido identificar el municipio de los ficheros.");
  return mejor;
}

export async function analizar({ficheroParcelas, ficheroEdificios, leerSecciones, avisar = () => {}}) {
  const gmlParcelas = await buscarGml(ficheroParcelas, "cadastralparcel", "parcelas");
  const gmlPartes = await buscarGml(ficheroEdificios, "buildingpart", "edificios");
  const gmlEdificios = await buscarGml(ficheroEdificios, "building", "edificios");
  const codigo = e => e.nombre.match(/\.(\d{5})\.[^/]*$/)?.[1];
  if (codigo(gmlParcelas) !== codigo(gmlEdificios))
    throw new Error("Los ficheros de parcelas y de edificios son de municipios distintos.");

  const total = gmlParcelas.tamano + gmlPartes.tamano + gmlEdificios.tamano;
  let previo = 0, ultimo = -1;
  const recorrer = (fichero, entrada, cierre) => {
    const base = previo;
    previo += entrada.tamano;
    return elementos(fichero, entrada, cierre, leido => {
      const p = Math.floor(100 * (base + leido) / total);
      if (p !== ultimo) avisar(ultimo = p);
    });
  };

  const parcelas = [], areaParcela = new Map();
  let huso;
  for await (const gml of recorrer(ficheroParcelas, gmlParcelas, "</cp:CadastralParcel>")) {
    if (!huso) {
      const epsg = Number(gml.match(/EPSG\/0\/(\d+)|EPSG::(\d+)/)?.slice(1).find(Boolean));
      huso = epsg % 100;
      if (!(huso >= 27 && huso <= 31)) throw new Error("El sistema de coordenadas de las parcelas no está previsto.");
    }
    const referencia = campo(gml, "nationalCadastralReference"), forma = preparar(anillosGml(gml));
    if (!forma.lados.length) continue;
    parcelas.push({referencia, forma});
    areaParcela.set(referencia, forma.area);
  }
  if (!parcelas.length) throw new Error("El fichero de parcelas está vacío.");

  const {municipio, secciones, anio} = await identificarMunicipio(parcelas, huso, leerSecciones);
  const datos = secciones.map(({codigo, anillos}) => ({
    codigo, anillos,
    forma: preparar(anillos.map(a => {
      const r = [];
      for (let i = 0; i < a.length; i += 2) r.push(...cambiarHuso(a[i], a[i + 1], HUSO_INE, huso));
      return r;
    })),
    medidas: {urbano: 0, rustico: 0, via: 0, viviendas: 0, viviendasRustico: 0, bajaDensidad: 0}}));

  for (const {referencia, forma} of parcelas) {
    const tipo = tipoSuelo(referencia);
    for (const s of datos)
      if (cajasSeTocan(forma.caja, s.forma.caja)) s.medidas[tipo] += Math.max(0, areaComun(forma, s.forma));
  }

  const deTipo = tipo => parcelas.filter(p => tipoSuelo(p.referencia) === tipo).map(p => p.forma);
  const urbanas = deTipo("urbano"), rusticas = deTipo("rustico");
  for (const s of datos) {
    const d = s.medidas.urbano && s.medidas.rustico ? dividir(s.forma, urbanas, rusticas) : null;
    s.division = d && {...d, anillos: d.anillos.map(a => {
      const r = [];
      for (let i = 0; i < a.length; i += 2) r.push(...cambiarHuso(a[i], a[i + 1], huso, HUSO_INE).map(v => Math.round(v * 10) / 10));
      return r;
    })};
  }

  const plantas = new Map();
  for await (const gml of recorrer(ficheroEdificios, gmlPartes, "</bu-ext2d:BuildingPart>")) {
    const referencia = identificador(gml).split("_part")[0];
    plantas.set(referencia, Math.max(plantas.get(referencia) ?? 0, Number(campo(gml, "numberOfFloorsAboveGround"))));
  }

  for await (const gml of recorrer(ficheroEdificios, gmlEdificios, "</bu-ext2d:Building>")) {
    const viviendas = Number(campo(gml, "numberOfDwellings"));
    if (!viviendas) continue;
    const referencia = identificador(gml), forma = preparar(anillosGml(gml));
    const punto = puntoInterior(forma), s = datos.find(d => contiene(d.forma, ...punto));
    if (!s) continue;
    s.medidas.viviendas += viviendas;
    if (tipoSuelo(referencia) !== "urbano") s.medidas.viviendasRustico += viviendas;
    if ((plantas.get(referencia) ?? 0) <= PLANTAS_MAX
        && (areaParcela.get(referencia) ?? forma.area) / viviendas >= PARCELA_MIN) s.medidas.bajaDensidad += viviendas;
  }
  return {municipio, anio, secciones: datos.map(({codigo, anillos, medidas, division}) => ({codigo, anillos, medidas, division}))
    .sort((a, b) => a.codigo < b.codigo ? -1 : 1)};
}
