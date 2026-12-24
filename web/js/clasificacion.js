// Pestaña «Clasificación del suelo».
import {clase, porcentajeUrbano} from "./catastro.js";
import {leerJson} from "./datos.js";
import {partes} from "./division.js";
import {crearMapa} from "./mapa.js";
import {comun, restar} from "./poligonos.js";
import {recibirSecciones} from "./union.js";

const $ = id => document.getElementById(id);
const COLORES = {Urbano: "#c9c9c9", Suburbano: "#257de0", Mixto: "#f47230", Rural: "#00b894", "Sin datos": "#ffffff"};
const COLORES_PARTES = {_urb: "#f47230", _rur: "#ffd3bd"};
const numero = (x, decimales = 0) => x.toLocaleString("es-ES",
  {useGrouping: "always", minimumFractionDigits: decimales, maximumFractionDigits: decimales});
const cifra = (x, decimales) => x === null ? "—" : numero(x, decimales);
const porcentaje = x => Number.isFinite(x) ? `${numero(x, 1)} %` : "—";

// --- Pestañas ---

const pestanas = [...document.querySelectorAll("[role=tab]")];
function activar(pestana) {
  for (const p of pestanas) {
    p.setAttribute("aria-selected", p === pestana);
    p.tabIndex = p === pestana ? 0 : -1;
    $(p.getAttribute("aria-controls")).hidden = p !== pestana;
  }
}
pestanas.forEach((p, i) => {
  p.onclick = () => activar(p);
  p.onkeydown = e => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const otra = pestanas[(i + (e.key === "ArrowRight" ? 1 : pestanas.length - 1)) % pestanas.length];
    activar(otra); otra.focus();
  };
});

// --- Entrada ---

function explicar() {
  $("explicacion").textContent = `Por debajo del ${$("minimo").value || "…"} % es rural; por encima del ${$("maximo").value || "…"} %, `
    + "urbana o suburbana según predomine la vivienda de baja densidad. También es mixta la sección por debajo del mínimo "
    + "cuyas viviendas están en su mayoría en suelo urbano, si el municipio supera los 5000 habitantes.";
}
$("minimo").oninput = $("maximo").oninput = explicar;
explicar();

for (const cuadro of document.querySelectorAll(".fichero")) {
  const marcar = si => e => { e.preventDefault(); cuadro.classList.toggle("encima", si); };
  cuadro.ondragover = marcar(true);
  cuadro.ondragleave = marcar(false);
  cuadro.ondrop = e => {
    marcar(false)(e);
    if (e.dataTransfer.files.length) cuadro.querySelector("input").files = e.dataTransfer.files;
  };
}

function leerPorcentajes() {
  const [minimo, maximo] = ["minimo", "maximo"].map(id => $(id).valueAsNumber);
  if (!(minimo >= 0 && maximo <= 100 && minimo < maximo))
    throw new Error("Los porcentajes deben estar entre 0 y 100, y el primero debe ser menor que el segundo.");
  return [minimo, maximo];
}

// --- Proceso ---

let clasificadas = [];
let anterior = null;   // Último análisis: se reutiliza si solo cambian los porcentajes.

function procesar(ficheroParcelas, ficheroEdificios) {
  return new Promise((bien, mal) => {
    const proceso = new Worker(new URL("proceso.js", import.meta.url), {type: "module"});
    const terminar = (f, valor) => { proceso.terminate(); f(valor); };
    proceso.onmessage = ({data}) => {
      if (data.error) terminar(mal, new Error(data.error));
      else if (data.resultado) terminar(bien, data.resultado);
      else $("progreso").value = data.avance;
    };
    proceso.onerror = () => terminar(mal, new Error("No se ha podido completar el proceso."));
    proceso.postMessage({ficheroParcelas, ficheroEdificios});
  });
}

async function analizarMunicipio(parcelas, edificios) {
  if (anterior?.parcelas === parcelas && anterior.edificios === edificios) return anterior;
  const {municipio, anio, secciones} = await procesar(parcelas, edificios);
  const [indice, provincia] = await Promise.all([leerJson("datos/indice"), leerJson(`datos/${municipio.slice(0, 2)}`)]);
  const i = indice.anios.indexOf(anio), datos = provincia[municipio];
  return anterior = {
    parcelas, edificios, anio, nombre: indice.municipios[municipio], habitantes: datos.total[i],
    secciones: secciones.map(s => ({...s, poblacion: datos.secciones[s.codigo.slice(5)]?.[i] ?? null,
      km2: datos.m2[s.codigo.slice(5)][i] / 1e6}))};
}

$("ejecutar").onclick = async () => {
  const estado = $("estado-suelo");
  $("ejecutar").disabled = true;
  estado.className = ""; estado.textContent = "";
  try {
    const [minimo, maximo] = leerPorcentajes();
    const [edificios] = $("edificios").files, [parcelas] = $("parcelas").files;
    if (!edificios || !parcelas) throw new Error("Selecciona el fichero de edificios y el de parcelas.");
    $("resultado-suelo").hidden = $("division").hidden = $("resultado-division").hidden = true;
    recibirSecciones(null);
    $("progreso").value = 0; $("progreso").hidden = false;
    estado.textContent = "Procesando…";
    const datos = await analizarMunicipio(parcelas, edificios);
    clasificadas = datos.secciones.map(s => ({...s, clase: clase(s.medidas, datos.habitantes, minimo, maximo)}));
    $("resultado-suelo").hidden = false;
    mostrar(datos, clasificadas);
    prepararDivision();
    estado.textContent = "";
  } catch (e) {
    estado.className = "error"; estado.textContent = e.message;
  } finally {
    $("progreso").hidden = true; $("ejecutar").disabled = false;
  }
};

// --- Resultado ---

const mapaClases = crearMapa($("mapa-suelo"), "titulo-suelo");
const mapaDivision = crearMapa($("mapa-division"), "titulo-division");

const descripcion = (s, nombre) => `${s.codigo}\n${nombre}\nPoblación: ${cifra(s.poblacion)}`;

function rellenarLeyenda(id, entradas) {
  $(id).replaceChildren(...entradas.filter(([, , zonas]) => zonas.length).map(([nombre, color, zonas]) => {
    const e = document.createElement("span");
    e.style.setProperty("--c", color);
    e.textContent = `${nombre}: ${numero(zonas.length)} (${numero(zonas.reduce((t, z) => t + (z.poblacion ?? 0), 0))} hab.)`;
    return e;
  }));
}

function rellenarTabla(id, filas) {
  $(id).replaceChildren(...filas.map(([codigo, [nombre, color], ...cifras]) => {
    const tr = document.createElement("tr");
    tr.insertCell().textContent = codigo;
    const c = tr.insertCell(); c.textContent = nombre; c.className = "clase"; c.style.setProperty("--c", color);
    for (const v of cifras) { const td = tr.insertCell(); td.textContent = v; td.className = "num"; }
    return tr;
  }));
}

function mostrar({nombre, anio}, secciones) {
  $("titulo-suelo").textContent = `${nombre}: ${numero(secciones.length)} secciones censales (${anio})`;
  rellenarLeyenda("leyenda-suelo", Object.entries(COLORES).map(([c, color]) => [c, color, secciones.filter(s => s.clase === c)]));
  rellenarTabla("cuerpo-suelo", secciones.map(s => [s.codigo, [s.clase, COLORES[s.clase]], porcentaje(porcentajeUrbano(s.medidas)),
    cifra(s.poblacion), numero(s.medidas.viviendas), porcentaje(100 * s.medidas.bajaDensidad / s.medidas.viviendas)]));
  mapaClases.dibujar(secciones.map(s => ({anillos: s.anillos, color: COLORES[s.clase],
    texto: `${descripcion(s, s.clase)}\nSuelo urbano: ${porcentaje(porcentajeUrbano(s.medidas))}\nViviendas: ${numero(s.medidas.viviendas)}`})));
}

// --- División de las secciones mixtas ---

// Una sección mixta sin parcelas de los dos tipos no se puede dividir.
const divisible = s => s.clase === "Mixto" && s.division;

// Pasa las secciones a la pestaña de unión.
function enviarAUnion(secciones) {
  recibirSecciones({nombre: anterior.nombre, anio: anterior.anio, zonas: secciones.map(
    ({codigo, anillos, poblacion, km2}) => ({codigo, anillos, poblacion, km2, densidad: poblacion === null ? null : poblacion / km2}))});
}

function prepararDivision() {
  const mixtas = clasificadas.filter(divisible);
  if (!mixtas.length) enviarAUnion(clasificadas);   // No hay nada que dividir.
  $("division").hidden = !mixtas.length;
  $("estado-division").textContent = "";
  const suma = campo => mixtas.reduce((t, s) => t + s.medidas[campo], 0), viviendas = suma("viviendas");
  $("referencia").textContent = viviendas ? `Referencia: según el Catastro, el ${porcentaje(100 - 100 * suma("viviendasRustico") / viviendas)} `
    + "de las viviendas de las secciones mixtas está en suelo urbano." : "";
}

const mostrarRural = () => {
  const p = $("poblacion-urbana").valueAsNumber;
  $("poblacion-rural").textContent = p >= 0 && p <= 100 ? `Parte rural: ${numero(100 - p, Number.isInteger(p) ? 0 : 1)} %` : "";
};
$("poblacion-urbana").oninput = mostrarRural;

$("dividir").onclick = () => {
  const p = $("poblacion-urbana").valueAsNumber;
  const valido = p >= 0 && p <= 100;
  $("estado-division").textContent = valido ? "" : "Indica un porcentaje entre 0 y 100.";
  $("resultado-division").hidden = !valido;
  if (!valido) return recibirSecciones(null);

  const NOMBRES = {_urb: "Parte urbana", _rur: "Parte rural"};
  const divididas = [], enteras = [], zonas = [];
  for (const s of clasificadas) {
    if (!divisible(s)) {
      enteras.push(s);
      zonas.push({anillos: s.anillos, color: COLORES[s.clase], texto: descripcion(s, s.clase)});
      continue;
    }
    s.contornos ??= {_urb: comun(s.division.anillos, s.anillos), _rur: restar(s.anillos, s.division.anillos)};
    const [urbana, rural] = partes(s, p).map(x => {
      const sufijo = x.codigo.slice(-4);
      return {...x, sufijo, anillos: s.contornos[sufijo], nombre: NOMBRES[sufijo], color: COLORES_PARTES[sufijo]};
    });
    divididas.push(urbana, rural);
    const zona = x => ({anillos: x.anillos, color: x.color, texto: `${descripcion(x, x.nombre)}\nSuperficie: ${cifra(x.km2, 4)} km²\nDensidad: ${cifra(x.densidad, 1)} hab./km²`});
    zonas.push(zona(rural), zona(urbana));
  }
  $("titulo-division").textContent = `${anterior.nombre}: ${numero(divididas.length / 2)} secciones mixtas divididas (${anterior.anio})`;
  rellenarLeyenda("leyenda-division", [
    ...Object.entries(COLORES).map(([c, color]) => [c, color, enteras.filter(s => s.clase === c)]),
    ...Object.keys(NOMBRES).map(n => [`${NOMBRES[n]} (${n})`, COLORES_PARTES[n], divididas.filter(x => x.sufijo === n)])]);
  rellenarTabla("cuerpo-division", divididas.map(x =>
    [x.codigo, [x.nombre, x.color], cifra(x.poblacion), cifra(x.km2, 4), cifra(x.densidad, 1)]));
  mapaDivision.dibujar(zonas);
  enviarAUnion([...enteras, ...divididas]);
};
