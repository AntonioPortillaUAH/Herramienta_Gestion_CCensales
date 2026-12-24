// Operaciones con polígonos, con Clipper (vendor/clipper.js). Los anillos son listas
// [x0, y0, x1, y1, …]; exteriores en sentido antihorario y huecos en sentido horario.
import {areaAnillo, areaComun, cajasSeTocan, preparar} from "./geometria.js";

const ESCALA = 100;            // Clipper trabaja con enteros: centímetros.
const RESTO_MIN = 25;          // m². Los anillos menores son restos del redondeo.
const CONTACTO_MIN = 10;       // Metros de límite común para que dos zonas sean contiguas.

const lib = () => globalThis.ClipperLib;
const aClipper = anillos => anillos.map(a => {
  const r = [];
  for (let i = 0; i < a.length; i += 2) r.push({X: Math.round(a[i] * ESCALA), Y: Math.round(a[i + 1] * ESCALA)});
  return r;
});
const deClipper = rutas => rutas.map(r => r.flatMap(p => [p.X / ESCALA, p.Y / ESCALA]))
  .filter(a => a.length >= 6 && Math.abs(areaAnillo(a)) >= RESTO_MIN);

function operar(tipo, sujeto, recorte) {
  const {Clipper, ClipType, PolyType, PolyFillType, Paths} = lib();
  const c = new Clipper(), solucion = new Paths();
  c.StrictlySimple = true;
  c.AddPaths(aClipper(sujeto), PolyType.ptSubject, true);
  if (recorte) c.AddPaths(aClipper(recorte), PolyType.ptClip, true);
  c.Execute(ClipType[tipo], solucion, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  return deClipper(solucion);
}

export const comun = (a, b) => operar("ctIntersection", a, b);
export const restar = (a, b) => operar("ctDifference", a, b);
export const unir = lista => operar("ctUnion", lista.flat());

// Dos zonas son contiguas si comparten límite, no solo un punto: al ensanchar una
// de ellas un metro, la superficie común equivale a los metros de contacto.
export function contiguas(a, b) {
  const pa = preparar(a), pb = preparar(b), [x0, y0, x1, y1] = pa.caja;
  if (!cajasSeTocan([x0 - 1, y0 - 1, x1 + 1, y1 + 1], pb.caja)) return false;
  const {ClipperOffset, JoinType, EndType, Paths} = lib();
  const o = new ClipperOffset(), ancha = new Paths();
  o.AddPaths(aClipper(a), JoinType.jtMiter, EndType.etClosedPolygon);
  o.Execute(ancha, ESCALA);
  return areaComun(preparar(deClipper(ancha)), pb) >= CONTACTO_MIN;
}

// Indica si se puede ir de cualquier zona a cualquier otra sin salir de la lista.
export function sonContiguas(zonas) {
  const pendientes = zonas.slice(1), cola = zonas.slice(0, 1);
  while (cola.length) {
    const actual = cola.pop();
    for (let i = pendientes.length - 1; i >= 0; i--)
      if (contiguas(actual, pendientes[i])) cola.push(...pendientes.splice(i, 1));
  }
  return !pendientes.length;
}
