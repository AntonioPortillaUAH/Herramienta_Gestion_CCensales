import {crearBuscador, seccionesDe} from "./censo.js";
import {crearLibro} from "./excel.js";

const $ = id => document.getElementById(id);
const numero = (x, decimales = 0) => x === null ? "—" : x.toLocaleString("es-ES",
  {useGrouping: "always", minimumFractionDigits: decimales, maximumFractionDigits: decimales});
let indice, buscar, resueltos = [], consulta = null;

function mensaje(texto, error = false) {
  $("mensaje").textContent = texto;
  $("mensaje").className = error ? "error" : "";
}

async function ejecutar(boton, texto, tarea) {
  boton.disabled = true; mensaje(texto);
  try { await tarea(); } catch (e) { mensaje(e.message, true); } finally { boton.disabled = false; }
}

async function leer(url, opciones) {
  const r = await fetch(url, opciones).catch(() => null);
  if (!r?.ok) throw new Error("No se han podido cargar los datos. Comprueba la conexión y vuelve a intentarlo.");
  return r.json();
}

async function mostrarSecciones() {
  $("dudas").hidden = true;
  const codigos = [...new Set(resueltos)];
  if (!codigos.length) throw new Error("No hay ningún municipio seleccionado.");
  const anio = Number($("anio").value), posicion = indice.anios.indexOf(anio);
  const provincias = [...new Set(codigos.map(c => c.slice(0, 2)))];
  const version = encodeURIComponent(indice.descarga);
  const datos = Object.fromEntries(await Promise.all(
    provincias.map(async p => [p, await leer(`datos/${p}.json?v=${version}`)])));
  const municipios = codigos.map(codigo => {
    const p = codigo.slice(0, 2);
    return {codigo, nombre: indice.municipios[codigo], provincia: indice.provincias[p],
            ...seccionesDe(codigo, datos[p], posicion)};
  });
  consulta = {municipios, anio};
  const filas = municipios.flatMap(m => m.secciones.map(s => {
    const tr = document.createElement("tr");
    [m.nombre, s.distrito, s.seccion, s.codigo].forEach(v => { tr.insertCell().textContent = v; });
    [numero(s.poblacion), numero(s.km2, 4), numero(s.densidad, 1)].forEach(v => {
      const td = tr.insertCell(); td.textContent = v; td.className = "num";
    });
    return tr;
  }));
  $("cuerpo").replaceChildren(...filas);
  $("titulo").textContent = `Secciones: ${numero(filas.length)}. Municipios: ${numero(municipios.length)}. Año: ${anio}`;
  $("resultado").hidden = false;
  const vacios = municipios.filter(m => !m.secciones.length).map(m => m.nombre);
  mensaje(vacios.length ? "Sin secciones publicadas para ese año: " + vacios.join("; ") : "");
}

function mostrarDudas(dudas) {
  $("lista-dudas").replaceChildren(...dudas.map(({texto, candidatos}, i) => {
    const div = document.createElement("div"); div.className = "fila";
    const l = document.createElement("label"); l.textContent = texto; div.append(l);
    if (candidatos.length) {
      const s = document.createElement("select"); s.id = l.htmlFor = "duda" + i;
      s.append(new Option("Omitir", ""),
        ...candidatos.map(c => new Option(`${c.nombre} (${c.provincia}, ${c.codigo})`, c.codigo)));
      div.append(s);
    } else div.append("No encontrado: se omitirá.");
    return div;
  }));
  $("dudas").hidden = false;
  mensaje("");
}

$("consultar").onclick = e => ejecutar(e.target, "Consultando…", async () => {
  $("resultado").hidden = $("dudas").hidden = true;
  const textos = $("municipios").value.split("\n").map(t => t.trim()).filter(Boolean);
  if (!textos.length) throw new Error("Indica al menos un municipio.");
  resueltos = [];
  const dudas = [];
  for (const texto of textos) {
    const {exacta, candidatos} = buscar(texto);
    if (exacta && candidatos.length === 1) resueltos.push(candidatos[0].codigo);
    else dudas.push({texto, candidatos});
  }
  if (dudas.length) mostrarDudas(dudas); else await mostrarSecciones();
});

$("confirmar").onclick = e => ejecutar(e.target, "Consultando…", async () => {
  document.querySelectorAll("#lista-dudas select").forEach(s => s.value && resueltos.push(s.value));
  await mostrarSecciones();
});

function cargarExcelJS() {
  return window.ExcelJS ? Promise.resolve() : new Promise((bien, mal) => {
    const s = document.createElement("script");
    s.src = "vendor/exceljs.min.js"; s.onload = bien;
    s.onerror = () => mal(new Error("No se ha podido cargar el generador de Excel."));
    document.head.append(s);
  });
}

$("excel").onclick = e => ejecutar(e.target, "Generando el Excel…", async () => {
  const {municipios, anio} = consulta;
  await cargarExcelJS();
  const contenido = await crearLibro(window.ExcelJS, municipios, anio, indice.descarga).xlsx.writeBuffer();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([contenido],
    {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  a.download = `secciones_censales_${anio}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  mensaje("");
});

leer("datos/indice.json", {cache: "no-cache"}).then(datos => {
  indice = datos;
  buscar = crearBuscador(indice);
  $("estado").textContent = `Datos obtenidos del INE el ${new Date(indice.descarga).toLocaleDateString("es-ES")}.`;
  $("anio").replaceChildren(...indice.anios.map(a => new Option(a, a)));
  $("entrada").hidden = false;
}).catch(e => mensaje(e.message, true));
