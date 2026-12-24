// Pestaña «Unión de secciones»: mapa de densidad y unión de secciones contiguas.
import {COLORES_CALOR, colorCalor, crearEscala} from "./calor.js";
import {crearBuscador} from "./censo.js";
import {leerJson, leerMunicipio} from "./datos.js";
import {crearMapa} from "./mapa.js";
import {sonContiguas, unir} from "./poligonos.js";

const $ = id => document.getElementById(id);
const numero = (x, decimales = 0) => x === null ? "—" : x.toLocaleString("es-ES",
  {useGrouping: "always", minimumFractionDigits: decimales, maximumFractionDigits: decimales});

let zonas = [], cortes = [], division = null, indice, contador = 0;
const elegidas = new Set();
const mapa = crearMapa($("mapa-union"), "titulo-union", alternar);

function avisar(id, texto, error = false) {
  $(id).textContent = texto;
  $(id).classList.toggle("error", error);
}

// --- Origen de las secciones ---

// La pestaña de clasificación ofrece aquí su resultado, con las secciones mixtas divididas.
export function ofrecerDivision(datos) {
  division = datos;
  $("usar-division").hidden = !datos;
  if (datos) $("usar-division").textContent = `Usar ${datos.nombre} con las secciones mixtas divididas`;
}
$("usar-division").onclick = () => { avisar("estado-union", ""); mostrar(division); };

async function ejecutar(tarea) {
  $("mostrar-union").disabled = true;
  avisar("estado-union", "Cargando…");
  try { avisar("estado-union", await tarea() ?? ""); }
  catch (e) { avisar("estado-union", e.message, true); }
  finally { $("mostrar-union").disabled = false; }
}
const cargar = codigo => ejecutar(async () => { mostrar(await leerMunicipio(codigo, indice)); });

$("mostrar-union").onclick = () => ejecutar(async () => {
  $("candidatos-union").hidden = true;
  indice ??= await leerJson("datos/indice");
  const {exacta, candidatos} = crearBuscador(indice)($("municipio-union").value);
  if (!candidatos.length) throw new Error("No se ha encontrado el municipio.");
  if (exacta && candidatos.length === 1) return void mostrar(await leerMunicipio(candidatos[0].codigo, indice));
  $("candidatos-union").replaceChildren(new Option("Elige un municipio", ""),
    ...candidatos.map(c => new Option(`${c.nombre} (${c.provincia}, ${c.codigo})`, c.codigo)));
  $("candidatos-union").hidden = false;
  return "Hay varios municipios posibles.";
});
$("municipio-union").onkeydown = e => { if (e.key === "Enter") $("mostrar-union").click(); };
$("candidatos-union").onchange = e => { if (e.target.value) cargar(e.target.value); };

// --- Mapa y tabla ---

function mostrar(datos) {
  // Zona: {codigo, anillos, poblacion, km2, densidad, miembros}; `miembros`, solo en las uniones.
  zonas = [...datos.zonas].sort((a, b) => a.codigo < b.codigo ? -1 : 1);
  contador = 0;
  cortes = crearEscala(zonas.map(z => z.densidad));
  $("titulo-union").textContent = `${datos.nombre}: densidad de población por sección censal (${datos.anio})`;
  $("escala").replaceChildren(...COLORES_CALOR.map((color, i) => {
    const e = document.createElement("span");
    e.style.setProperty("--c", color);
    e.textContent = !cortes.length ? "" : i === 0 ? `< ${numero(cortes[0])}` : i === cortes.length ? `≥ ${numero(cortes.at(-1))}`
      : `${numero(cortes[i - 1])}–${numero(cortes[i])}`;
    return e;
  }));
  $("resultado-union").hidden = false;
  actualizar(false);
}

function actualizar(conservarVista = true) {
  elegidas.clear();
  mapa.dibujar(zonas.map(z => ({codigo: z.codigo, anillos: z.anillos, color: colorCalor(z.densidad, cortes),
    texto: `${z.codigo}${z.miembros ? ` (${z.miembros.length} secciones)` : ""}\nDensidad: ${numero(z.densidad, 1)} hab./km²`})), conservarVista);
  $("cuerpo-union").replaceChildren(...zonas.map(z => {
    const tr = document.createElement("tr"), casilla = document.createElement("input");
    casilla.type = "checkbox"; casilla.value = z.codigo;
    casilla.setAttribute("aria-label", `Elegir ${z.codigo}`);
    casilla.onchange = () => alternar(z.codigo);
    tr.insertCell().append(casilla);
    const c = tr.insertCell();
    c.textContent = z.miembros ? `${z.codigo}: ${z.miembros.map(m => m.codigo).join(", ")}` : z.codigo;
    c.className = z.miembros ? "clase union" : "clase";
    c.style.setProperty("--c", colorCalor(z.densidad, cortes));
    for (const v of [numero(z.poblacion), numero(z.km2, 4), numero(z.densidad, 1)]) {
      const td = tr.insertCell(); td.textContent = v; td.className = "num";
    }
    return tr;
  }));
  resumir();
}

// --- Selección y unión ---

const seleccion = () => zonas.filter(z => elegidas.has(z.codigo));

function reunir(lista) {
  const miembros = lista.flatMap(z => z.miembros ?? [z]);
  const suma = campo => miembros.reduce((t, z) => t + (z[campo] ?? 0), 0);
  const poblacion = suma("poblacion"), km2 = suma("km2");
  return {miembros, poblacion, km2, densidad: poblacion / km2};
}

function alternar(codigo) {
  if (!elegidas.delete(codigo)) elegidas.add(codigo);
  mapa.marcar(elegidas);
  for (const c of $("cuerpo-union").querySelectorAll("input")) c.checked = elegidas.has(c.value);
  resumir();
}

function resumir() {
  const lista = seleccion();
  $("unir").disabled = lista.length < 2;
  $("separar").disabled = !lista.some(z => z.miembros);
  $("limpiar").disabled = !lista.length;
  if (!lista.length) return avisar("seleccion", "Ninguna sección seleccionada.");
  if (lista.length === 1) return avisar("seleccion", `Seleccionada: ${lista[0].codigo} (${numero(lista[0].densidad, 1)} hab./km²).`);
  const {poblacion, km2, densidad} = reunir(lista), d = lista.map(z => z.densidad ?? 0);
  avisar("seleccion", `Seleccionadas: ${numero(lista.length)}. Densidades: de ${numero(Math.min(...d), 1)} a ${numero(Math.max(...d), 1)} hab./km². `
    + `Al unirlas: ${numero(poblacion)} hab., ${numero(km2, 4)} km² y ${numero(densidad, 1)} hab./km².`);
}

$("unir").onclick = () => {
  const lista = seleccion();
  if (!sonContiguas(lista.map(z => z.anillos))) return avisar("seleccion", "Las secciones seleccionadas no son contiguas.", true);
  const union = {codigo: `Unión ${++contador}`, ...reunir(lista), anillos: unir(lista.map(z => z.anillos))};
  zonas = [union, ...zonas.filter(z => !elegidas.has(z.codigo))];
  actualizar();
};

$("separar").onclick = () => {
  const separadas = seleccion().filter(z => z.miembros);
  const resto = zonas.filter(z => !separadas.includes(z)), uniones = resto.filter(z => z.miembros);
  zonas = [...uniones, ...[...resto.filter(z => !z.miembros), ...separadas.flatMap(z => z.miembros)]
    .sort((a, b) => a.codigo < b.codigo ? -1 : 1)];
  actualizar();
};

$("limpiar").onclick = () => {
  elegidas.clear();
  mapa.marcar(elegidas);
  for (const c of $("cuerpo-union").querySelectorAll("input")) c.checked = false;
  resumir();
};
