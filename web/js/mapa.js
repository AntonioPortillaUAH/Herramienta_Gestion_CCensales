// Mapa con zoom, desplazamiento e información al señalar.
const SVG = "http://www.w3.org/2000/svg";
const crear = (nombre, atributos = {}) => {
  const e = document.createElementNS(SVG, nombre);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
};
const trazo = anillos => anillos.map(a => {
  const puntos = [];
  for (let i = 0; i < a.length; i += 2) puntos.push(`${a[i]} ${-a[i + 1]}`);
  return `M${puntos.join("L")}Z`;
}).join("");

// Zona: {codigo, anillos, color, texto}. `alPulsar` recibe el código de la zona pulsada.
export function crearMapa(caja, titulo, alPulsar) {
  const svg = crear("svg", {role: "img", "aria-labelledby": titulo});
  const globo = Object.assign(document.createElement("div"), {className: "globo", hidden: true});
  const botones = Object.assign(document.createElement("div"), {className: "zoom"});
  let todo, vista, arrastre = null;

  const encuadrar = v => { vista = v; svg.setAttribute("viewBox", v.join(" ")); };
  const posicion = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  function ampliar(factor, centro = {x: vista[0] + vista[2] / 2, y: vista[1] + vista[3] / 2}) {
    const ancho = Math.min(todo[2], Math.max(todo[2] / 200, vista[2] * factor)), k = ancho / vista[2];
    if (ancho === todo[2]) return encuadrar(todo);
    encuadrar([centro.x - (centro.x - vista[0]) * k, centro.y - (centro.y - vista[1]) * k, ancho, vista[3] * k]);
  }
  for (const [texto, nombre, accion] of [["+", "Acercar", () => ampliar(1 / 1.6)], ["−", "Alejar", () => ampliar(1.6)],
    ["Todo", "Ver todo", () => encuadrar(todo)]]) {
    const b = Object.assign(document.createElement("button"), {textContent: texto, onclick: accion});
    b.setAttribute("aria-label", nombre);
    botones.append(b);
  }
  caja.replaceChildren(svg, botones, globo);

  function ocultar() {
    globo.hidden = true;
    svg.querySelector(".activa")?.classList.remove("activa");
  }
  function senalar(e) {
    ocultar();
    const p = document.elementFromPoint(e.clientX, e.clientY);
    if (!p?.texto || !svg.contains(p)) return;
    p.classList.add("activa");
    globo.textContent = p.texto;
    globo.hidden = false;
    const r = caja.getBoundingClientRect();
    globo.style.left = `${Math.min(e.clientX - r.left + 14, r.width - globo.offsetWidth)}px`;
    globo.style.top = `${Math.min(e.clientY - r.top + 14, r.height - globo.offsetHeight)}px`;
  }

  svg.addEventListener("wheel", e => {
    if (e.deltaY > 0 && vista === todo) return;   // Ya se ve entero: la página se desplaza.
    e.preventDefault();
    ampliar(e.deltaY > 0 ? 1.25 : 0.8, posicion(e));
  }, {passive: false});
  let pulsado = null;
  svg.onpointerdown = e => {
    arrastre = posicion(e); pulsado = {x: e.clientX, y: e.clientY};
    svg.setPointerCapture(e.pointerId); senalar(e);
  };
  svg.onpointercancel = () => { arrastre = null; };
  svg.onpointerup = e => {
    arrastre = null;
    if (!alPulsar || Math.hypot(e.clientX - pulsado.x, e.clientY - pulsado.y) > 4) return;
    const p = document.elementFromPoint(e.clientX, e.clientY);
    if (p?.codigo && svg.contains(p)) alPulsar(p.codigo);
  };
  svg.onpointerleave = ocultar;
  svg.onpointermove = e => {
    if (!arrastre) return senalar(e);
    const p = posicion(e);
    if (Math.hypot(e.clientX - pulsado.x, e.clientY - pulsado.y) > 4) ocultar();
    encuadrar([vista[0] + arrastre.x - p.x, vista[1] + arrastre.y - p.y, vista[2], vista[3]]);
  };

  function dibujar(zonas, conservarVista = false) {
    const limites = [Infinity, Infinity, -Infinity, -Infinity];
    for (const {anillos} of zonas)
      for (const a of anillos)
        for (let i = 0; i < a.length; i += 2) {
          limites[0] = Math.min(limites[0], a[i]); limites[2] = Math.max(limites[2], a[i]);
          limites[1] = Math.min(limites[1], -a[i + 1]); limites[3] = Math.max(limites[3], -a[i + 1]);
        }
    ocultar();
    svg.replaceChildren(...zonas.map(({codigo, anillos, color, texto}) =>
      Object.assign(crear("path", {d: trazo(anillos), fill: color}), {codigo, texto})));
    const [x, y, x2, y2] = limites, w = x2 - x, h = y2 - y;
    todo = [x - w * .02, y - h * .02, w * 1.04, h * 1.04];
    if (!conservarVista) encuadrar(todo);
  }

  // Resalta las zonas elegidas y las pone encima para que se vea todo su contorno.
  function marcar(codigos) {
    for (const p of [...svg.children]) {
      const elegida = codigos.has(p.codigo);
      p.classList.toggle("elegida", elegida);
      if (elegida) svg.append(p);
    }
  }
  return {dibujar, marcar};
}
