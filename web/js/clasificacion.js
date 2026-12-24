// Pestaña «Clasificación del suelo».
import {clase, porcentajeUrbano} from "./catastro.js";

const $ = id => document.getElementById(id);
const COLORES = {Urbano: "#c9c9c9", Suburbano: "#257de0", Mixto: "#f47230", Rural: "#00b894", "Sin datos": "#ffffff"};
const numero = (x, decimales = 0) => x.toLocaleString("es-ES",
  {useGrouping: "always", minimumFractionDigits: decimales, maximumFractionDigits: decimales});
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

async function leerDatos(nombre) {
  const r = await fetch(`datos/${nombre}.json`, {cache: "no-cache"}).catch(() => null);
  if (!r?.ok) throw new Error("No se han podido cargar los datos de población.");
  return r.json();
}

async function analizarMunicipio(parcelas, edificios) {
  if (anterior?.parcelas === parcelas && anterior.edificios === edificios) return anterior;
  const {municipio, anio, secciones} = await procesar(parcelas, edificios);
  const [indice, provincia] = await Promise.all([leerDatos("indice"), leerDatos(municipio.slice(0, 2))]);
  const i = indice.anios.indexOf(anio), datos = provincia[municipio];
  return anterior = {
    parcelas, edificios, anio, nombre: indice.municipios[municipio], habitantes: datos.total[i],
    secciones: secciones.map(s => ({...s, poblacion: datos.secciones[s.codigo.slice(5)]?.[i] ?? null}))};
}

$("ejecutar").onclick = async () => {
  const estado = $("estado-suelo");
  $("ejecutar").disabled = true;
  estado.className = ""; estado.textContent = "";
  try {
    const [minimo, maximo] = leerPorcentajes();
    const [edificios] = $("edificios").files, [parcelas] = $("parcelas").files;
    if (!edificios || !parcelas) throw new Error("Selecciona el fichero de edificios y el de parcelas.");
    $("resultado-suelo").hidden = true;
    $("progreso").value = 0; $("progreso").hidden = false;
    estado.textContent = "Procesando…";
    const datos = await analizarMunicipio(parcelas, edificios);
    $("resultado-suelo").hidden = false;
    mostrar(datos, datos.secciones.map(s => ({...s, clase: clase(s.medidas, datos.habitantes, minimo, maximo)})));
    estado.textContent = "";
  } catch (e) {
    estado.className = "error"; estado.textContent = e.message;
  } finally {
    $("progreso").hidden = true; $("ejecutar").disabled = false;
  }
};

// --- Resultado ---

function mostrar({nombre, anio}, secciones) {
  $("titulo-suelo").textContent = `${nombre}: ${numero(secciones.length)} secciones censales (${anio})`;
  $("leyenda").replaceChildren(...Object.keys(COLORES).flatMap(c => {
    const suyas = secciones.filter(s => s.clase === c);
    if (!suyas.length) return [];
    const e = document.createElement("span");
    e.style.setProperty("--c", COLORES[c]);
    e.textContent = `${c}: ${numero(suyas.length)} (${numero(suyas.reduce((t, s) => t + (s.poblacion ?? 0), 0))} hab.)`;
    return [e];
  }));
  $("cuerpo-suelo").replaceChildren(...secciones.map(s => {
    const tr = document.createElement("tr"), m = s.medidas;
    [s.codigo, s.clase, porcentaje(porcentajeUrbano(m)), s.poblacion === null ? "—" : numero(s.poblacion),
      numero(m.viviendas), porcentaje(100 * m.bajaDensidad / m.viviendas)].forEach((v, i) => {
      const td = tr.insertCell(); td.textContent = v;
      if (i === 1) { td.className = "clase"; td.style.setProperty("--c", COLORES[s.clase]); }
      if (i > 1) td.className = "num";
    });
    return tr;
  }));
  dibujar(secciones);
}

// --- Mapa ---

const svg = $("svg"), globo = $("globo");
let todo, vista, arrastre = null;

function encuadrar(v) {
  vista = v;
  svg.setAttribute("viewBox", v.join(" "));
}

function dibujar(secciones) {
  const xs = [], ys = [];
  svg.replaceChildren(...secciones.map(s => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", s.anillos.map(a => {
      const puntos = [];
      for (let i = 0; i < a.length; i += 2) { xs.push(a[i]); ys.push(-a[i + 1]); puntos.push(`${a[i]} ${-a[i + 1]}`); }
      return `M${puntos.join("L")}Z`;
    }).join(""));
    p.setAttribute("fill", COLORES[s.clase]);
    p.seccion = s;
    return p;
  }));
  const minimo = l => l.reduce((a, b) => Math.min(a, b)), maximo = l => l.reduce((a, b) => Math.max(a, b));
  const x = minimo(xs), y = minimo(ys), w = maximo(xs) - x, h = maximo(ys) - y;
  todo = [x - w * .02, y - h * .02, w * 1.04, h * 1.04];
  encuadrar(todo);
}

function posicion(e) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

function ampliar(factor, centro = {x: vista[0] + vista[2] / 2, y: vista[1] + vista[3] / 2}) {
  const ancho = Math.min(todo[2], Math.max(todo[2] / 200, vista[2] * factor)), k = ancho / vista[2];
  if (ancho === todo[2]) return encuadrar(todo);
  encuadrar([centro.x - (centro.x - vista[0]) * k, centro.y - (centro.y - vista[1]) * k, ancho, vista[3] * k]);
}

$("acercar").onclick = () => ampliar(1 / 1.6);
$("alejar").onclick = () => ampliar(1.6);
$("encuadrar").onclick = () => encuadrar(todo);
svg.addEventListener("wheel", e => {
  if (e.deltaY > 0 && vista === todo) return;   // Ya se ve entero: la página se desplaza.
  e.preventDefault();
  ampliar(e.deltaY > 0 ? 1.25 : 0.8, posicion(e));
}, {passive: false});

function ocultarGlobo() {
  globo.hidden = true;
  svg.querySelector(".activa")?.classList.remove("activa");
}

svg.onpointerdown = e => { arrastre = posicion(e); svg.setPointerCapture(e.pointerId); senalar(e); };
svg.onpointerup = svg.onpointercancel = () => { arrastre = null; };
svg.onpointerleave = ocultarGlobo;
svg.onpointermove = e => {
  if (!arrastre) return senalar(e);
  const p = posicion(e);
  if (e.movementX || e.movementY) ocultarGlobo();
  encuadrar([vista[0] + arrastre.x - p.x, vista[1] + arrastre.y - p.y, vista[2], vista[3]]);
};

function senalar(e) {
  ocultarGlobo();
  const p = document.elementFromPoint(e.clientX, e.clientY);
  if (!p?.seccion) return;
  p.classList.add("activa");
  const s = p.seccion, caja = $("mapa").getBoundingClientRect();
  globo.textContent = `${s.codigo}\n${s.clase}\nSuelo urbano: ${porcentaje(porcentajeUrbano(s.medidas))}\n`
    + `Población: ${s.poblacion === null ? "—" : numero(s.poblacion)}\nViviendas: ${numero(s.medidas.viviendas)}`;
  globo.hidden = false;
  globo.style.left = `${Math.min(e.clientX - caja.left + 14, caja.width - globo.offsetWidth)}px`;
  globo.style.top = `${Math.min(e.clientY - caja.top + 14, caja.height - globo.offsetHeight)}px`;
}
