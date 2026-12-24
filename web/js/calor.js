// Escala de calor de la densidad: 10 tramos, de azul (más baja) a rojo (más alta).
export const COLORES_CALOR = ["#313695", "#4575b4", "#74add1", "#abd9e9", "#e0f3f8",
  "#fee090", "#fdae61", "#f46d43", "#d73027", "#a50026"];
const N = COLORES_CALOR.length;

const redondear = x => Number(x.toPrecision(3));

// Límites entre tramos. Con bastantes secciones, cada tramo reúne el mismo número de
// ellas; con pocas, los tramos crecen en proporción constante.
export function crearEscala(densidades) {
  const d = densidades.filter(x => x > 0).sort((a, b) => a - b);
  if (!d.length) return [];
  const [min, max] = [d[0], d.at(-1)], cortes = [];
  for (let k = 1; k < N; k++) {
    const p = k * d.length / N;
    cortes.push(redondear(d.length >= 2 * N ? d[Math.floor(p)] : min * (max / min) ** (k / N)));
  }
  return cortes;
}

export const tramo = (densidad, cortes) => cortes.filter(c => densidad >= c).length;
export const colorCalor = (densidad, cortes) => densidad === null ? "#ffffff" : COLORES_CALOR[tramo(densidad, cortes)];
