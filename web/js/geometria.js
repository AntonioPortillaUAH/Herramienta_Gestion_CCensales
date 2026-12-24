// Geometría plana. Un anillo es una lista [x0, y0, x1, y1, …] sin repetir el primer punto.

export function areaAnillo(a) {
  let s = 0;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2)
    s += (a[j] - a[0]) * (a[i + 1] - a[1]) - (a[i] - a[0]) * (a[j + 1] - a[1]);
  return s / 2;
}

// Exteriores en sentido antihorario; huecos, en sentido horario.
export function orientar(anillo, exterior) {
  if ((areaAnillo(anillo) > 0) === exterior) return anillo;
  const r = [];
  for (let i = anillo.length - 2; i >= 0; i -= 2) r.push(anillo[i], anillo[i + 1]);
  return r;
}

// Prepara un polígono (con huecos y partes) para las operaciones siguientes.
export function preparar(anillos) {
  const lados = [], caja = [Infinity, Infinity, -Infinity, -Infinity];
  let area = 0;
  for (const a of anillos) {
    area += areaAnillo(a);
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      const x1 = a[j], y1 = a[j + 1], x2 = a[i], y2 = a[i + 1];
      if (x2 < caja[0]) caja[0] = x2;
      if (y2 < caja[1]) caja[1] = y2;
      if (x2 > caja[2]) caja[2] = x2;
      if (y2 > caja[3]) caja[3] = y2;
      // Lado de izquierda a derecha, con el signo del área que queda debajo.
      if (x1 < x2) lados.push([x1, y1, x2, y2, -1]);
      else if (x1 > x2) lados.push([x2, y2, x1, y1, 1]);
    }
  }
  return {lados, caja, area};
}

export const cajasSeTocan = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

// Integral de min(p, max(q, 0)) en un tramo de longitud d; p ≥ 0 y q son lineales.
function integral(d, p0, p1, q0, q1) {
  if (q0 <= 0 && q1 <= 0) return 0;
  if (q0 >= p0 && q1 >= p1) return d * (p0 + p1) / 2;
  const cortes = [0, 1];
  if ((q0 < 0) !== (q1 < 0)) cortes.push(q0 / (q0 - q1));
  const e0 = q0 - p0, e1 = q1 - p1;
  if ((e0 < 0) !== (e1 < 0)) cortes.push(e0 / (e0 - e1));
  cortes.sort((a, b) => a - b);
  const f = t => Math.min(p0 + (p1 - p0) * t, Math.max(q0 + (q1 - q0) * t, 0));
  let s = 0;
  for (let i = 1; i < cortes.length; i++) s += (cortes[i] - cortes[i - 1]) * (f(cortes[i - 1]) + f(cortes[i])) / 2;
  return d * s;
}

// Área común a dos polígonos preparados: suma, con signo, de lo que comparten las
// áreas situadas bajo cada par de lados. Es exacta y admite huecos y varias partes.
export function areaComun(p, q) {
  if (!cajasSeTocan(p.caja, q.caja)) return 0;
  const base = p.caja[1], [x0, , x1] = p.caja;
  let s = 0;
  for (const [c1, d1, c2, d2, sq] of q.lados) {
    if (c2 <= x0 || c1 >= x1) continue;
    const mq = (d2 - d1) / (c2 - c1);
    for (const [a1, b1, a2, b2, sp] of p.lados) {
      const izq = Math.max(a1, c1), der = Math.min(a2, c2);
      if (izq >= der) continue;
      const mp = (b2 - b1) / (a2 - a1);
      s += sp * sq * integral(der - izq,
        b1 - base + mp * (izq - a1), b1 - base + mp * (der - a1),
        d1 - base + mq * (izq - c1), d1 - base + mq * (der - c1));
    }
  }
  return s;
}

export function contiene({lados, caja}, x, y) {
  if (x < caja[0] || x > caja[2] || y < caja[1] || y > caja[3]) return false;
  let dentro = false;
  for (const [x1, y1, x2, y2] of lados)
    if (x >= x1 && x < x2 && y1 + (y2 - y1) * (x - x1) / (x2 - x1) > y) dentro = !dentro;
  return dentro;
}

// Un punto del interior: el centro del tramo más ancho en la vertical central.
export function puntoInterior({lados, caja}) {
  const x = (caja[0] + caja[2]) / 2, ys = [];
  for (const [x1, y1, x2, y2] of lados)
    if (x >= x1 && x < x2) ys.push(y1 + (y2 - y1) * (x - x1) / (x2 - x1));
  ys.sort((a, b) => a - b);
  let mejor = [x, (caja[1] + caja[3]) / 2], alto = 0;
  for (let i = 1; i < ys.length; i += 2)
    if (ys[i] - ys[i - 1] > alto) { alto = ys[i] - ys[i - 1]; mejor = [x, (ys[i] + ys[i - 1]) / 2]; }
  return mejor;
}

// Cambio de huso UTM (elipsoide GRS80), con la serie de Krüger.
const A = 6378137, N = (f => f / (2 - f))(1 / 298.257222101), K0 = 0.9996;
const R = A / (1 + N) * (1 + N ** 2 / 4 + N ** 4 / 64);
const ALFA = [N / 2 - 2 * N ** 2 / 3 + 5 * N ** 3 / 16 + 41 * N ** 4 / 180,
  13 * N ** 2 / 48 - 3 * N ** 3 / 5 + 557 * N ** 4 / 1440, 61 * N ** 3 / 240 - 103 * N ** 4 / 140, 49561 * N ** 4 / 161280];
const BETA = [N / 2 - 2 * N ** 2 / 3 + 37 * N ** 3 / 96 - N ** 4 / 360,
  N ** 2 / 48 + N ** 3 / 15 - 437 * N ** 4 / 1440, 17 * N ** 3 / 480 - 37 * N ** 4 / 840, 4397 * N ** 4 / 161280];
const serie = (coef, xi, eta, signo) => coef.reduce(([x, e], c, i) => {
  const k = 2 * (i + 1);
  return [x + signo * c * Math.sin(k * xi) * Math.cosh(k * eta), e + signo * c * Math.cos(k * xi) * Math.sinh(k * eta)];
}, [xi, eta]);

export function cambiarHuso(x, y, origen, destino) {
  if (origen === destino) return [x, y];
  const [xi, eta] = serie(BETA, y / (K0 * R), (x - 5e5) / (K0 * R), -1);
  const chi = Math.asin(Math.sin(xi) / Math.cosh(eta));   // latitud conforme
  const lon = Math.atan2(Math.sinh(eta), Math.cos(xi)) + (origen - destino) * Math.PI / 30;
  const t = Math.tan(chi);
  const [x2, e2] = serie(ALFA, Math.atan2(t, Math.cos(lon)), Math.asinh(Math.sin(lon) / Math.hypot(t, Math.cos(lon))), 1);
  return [5e5 + K0 * R * e2, K0 * R * x2];
}
