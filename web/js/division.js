// División de una sección en parte urbana y parte rural.
//
// La sección se cubre con una malla. Las celdas de las parcelas toman su tipo; las
// demás (calles, caminos, cauces) toman el de la parcela más cercana.
import {cajasSeTocan} from "./geometria.js";

const CELDA_MIN = 4;           // metros
const CELDAS_MAX = 3e6;
const URBANO = 1, RUSTICO = 2;

// Llama a pintar(columna, desde, hasta) con las celdas cuyo centro está en el polígono.
function recorrer({lados, caja}, malla, pintar) {
  const {x0, y0, celda, nx, ny} = malla;
  const primera = Math.max(0, Math.ceil((caja[0] - x0) / celda - 0.5));
  const ultima = Math.min(nx - 1, Math.floor((caja[2] - x0) / celda - 0.5));
  if (ultima < primera) return;
  const cortes = Array.from({length: ultima - primera + 1}, () => []);
  for (const [x1, y1, x2, y2] of lados) {
    const m = (y2 - y1) / (x2 - x1);
    for (let i = Math.max(primera, Math.ceil((x1 - x0) / celda - 0.5)); i <= ultima; i++) {
      const x = x0 + (i + 0.5) * celda;
      if (x >= x2) break;
      cortes[i - primera].push((y1 + m * (x - x1) - y0) / celda - 0.5);
    }
  }
  cortes.forEach((ys, i) => {
    ys.sort((a, b) => a - b);
    for (let k = 1; k < ys.length; k += 2) {
      const desde = Math.max(0, Math.ceil(ys[k - 1])), hasta = Math.min(ny - 1, Math.ceil(ys[k]) - 1);
      if (hasta >= desde) pintar(primera + i, desde, hasta);
    }
  });
}

// Extiende cada tipo a las celdas vacías más cercanas (distancia aproximada 3-4).
function extender(tipo, nx, ny) {
  const d = new Float32Array(nx * ny);
  for (let c = 0; c < d.length; c++) d[c] = tipo[c] ? 0 : Infinity;
  const mirar = (c, i, j, di, dj, coste) => {
    if (i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= ny) return;
    const v = c + di * ny + dj;
    if (d[v] + coste < d[c]) { d[c] = d[v] + coste; tipo[c] = tipo[v]; }
  };
  for (const s of [-1, 1])
    for (let a = 0; a < nx; a++)
      for (let b = 0; b < ny; b++) {
        const i = s < 0 ? a : nx - 1 - a, j = s < 0 ? b : ny - 1 - b, c = i * ny + j;
        mirar(c, i, j, 0, s, 3); mirar(c, i, j, s, 0, 3); mirar(c, i, j, s, s, 4); mirar(c, i, j, s, -s, 4);
      }
}

// Contorno de las celdas urbanas. Une los puntos medios de los bordes para suavizarlo.
function contornos(tipo, {x0, y0, celda, nx, ny}) {
  const urbana = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && tipo[i * ny + j] === URBANO;
  const ancho = ny + 1, siguientes = new Map();
  const borde = (i1, j1, i2, j2) => {
    const a = i1 * ancho + j1, lista = siguientes.get(a);
    if (lista) lista.push(i2 * ancho + j2); else siguientes.set(a, [i2 * ancho + j2]);
  };
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      if (!urbana(i, j)) continue;
      if (!urbana(i, j - 1)) borde(i, j, i + 1, j);
      if (!urbana(i + 1, j)) borde(i + 1, j, i + 1, j + 1);
      if (!urbana(i, j + 1)) borde(i + 1, j + 1, i, j + 1);
      if (!urbana(i - 1, j)) borde(i, j + 1, i, j);
    }
  const anillos = [];
  for (const [inicio, lista] of siguientes)
    while (lista.length) {
      const medios = [];
      let a = inicio;
      do {
        const b = siguientes.get(a).pop();
        medios.push([(Math.floor(a / ancho) + Math.floor(b / ancho)) / 2, (a % ancho + b % ancho) / 2]);
        a = b;
      } while (a !== inicio);
      anillos.push(medios.filter(([x, y], k) => {
        const [xa, ya] = medios.at(k - 1), [xb, yb] = medios[(k + 1) % medios.length];
        return (x - xa) * (yb - y) !== (xb - x) * (y - ya);
      }).flatMap(([x, y]) => [x0 + x * celda, y0 + y * celda]));
    }
  return anillos;
}

// Devuelve la proporción de superficie urbana de la sección y el contorno de la parte
// urbana, que puede salirse de la sección. Es null si falta alguno de los dos tipos.
export function dividir(seccion, urbanas, rusticas) {
  const [x0, y0, x1, y1] = seccion.caja;
  const celda = Math.max(CELDA_MIN, Math.sqrt((x1 - x0) * (y1 - y0) / CELDAS_MAX));
  const nx = Math.ceil((x1 - x0) / celda), ny = Math.ceil((y1 - y0) / celda), malla = {x0, y0, celda, nx, ny};
  const dentro = new Uint8Array(nx * ny), tipo = new Uint8Array(nx * ny), hay = [0, 0, 0];
  recorrer(seccion, malla, (i, a, b) => dentro.fill(1, i * ny + a, i * ny + b + 1));
  for (const [parcelas, t] of [[rusticas, RUSTICO], [urbanas, URBANO]])
    for (const p of parcelas)
      if (cajasSeTocan(p.caja, seccion.caja))
        recorrer(p, malla, (i, a, b) => {
          for (let c = i * ny + a; c <= i * ny + b; c++) if (dentro[c]) { tipo[c] = t; hay[t]++; }
        });
  if (!hay[URBANO] || !hay[RUSTICO]) return null;
  extender(tipo, nx, ny);
  let total = 0, urbano = 0;
  for (let c = 0; c < dentro.length; c++) if (dentro[c]) { total++; if (tipo[c] === URBANO) urbano++; }
  return {proporcion: urbano / total, anillos: contornos(tipo, malla)};
}

// Reparte población y superficie. La suma de las dos partes es siempre la de la sección.
export function partes({codigo, poblacion, km2, division}, porcentaje) {
  const urbana = poblacion === null ? null : Math.round(poblacion * porcentaje / 100);
  const parte = (sufijo, habitantes, superficie) => (
    {codigo: codigo + sufijo, poblacion: habitantes, km2: superficie, densidad: habitantes === null ? null : habitantes / superficie});
  return [parte("_urb", urbana, km2 * division.proporcion),
    parte("_rur", poblacion === null ? null : poblacion - urbana, km2 * (1 - division.proporcion))];
}
