// Búsqueda de municipios y consulta de secciones. Sin dependencias del navegador.

const ARTICULOS = new Set(["el", "la", "los", "las", "l", "els", "les", "es", "sa", "ses", "o", "a", "os", "as"]);

export function normalizar(texto) {
  return (texto.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z0-9]+/g) || []).join(" ");
}

// Formas de escribir un municipio: «Rozas de Madrid, Las» y «Las Rozas de Madrid»;
// «Alicante/Alacant», «Alicante» y «Alacant».
export function clavesNombre(nombre) {
  const claves = new Set();
  for (const variante of [nombre, ...nombre.split("/")]) {
    claves.add(normalizar(variante));
    const coma = variante.lastIndexOf(",");
    const articulo = variante.slice(coma + 1), base = variante.slice(0, coma);
    if (coma > 0 && ARTICULOS.has(normalizar(articulo))) {
      claves.add(normalizar(`${articulo} ${base}`));
      claves.add(normalizar(base));
    }
  }
  claves.delete("");
  return claves;
}

export function crearBuscador(indice) {
  const lista = Object.entries(indice.municipios).map(([codigo, nombre]) => (
    {codigo, nombre, provincia: indice.provincias[codigo.slice(0, 2)], claves: [...clavesNombre(nombre)]}));
  const salida = (exacta, encontrados) => (
    {exacta, candidatos: encontrados.map(({claves, ...municipio}) => municipio)});

  // Busca por nombre o código INE. Sin coincidencia exacta, propone parecidos.
  return texto => {
    texto = texto.trim();
    if (/^\d{4,5}$/.test(texto)) return salida(true, lista.filter(m => m.codigo === texto.padStart(5, "0")));
    const clave = normalizar(texto);
    if (!clave) return salida(false, []);
    const exactos = lista.filter(m => m.claves.includes(clave));
    if (exactos.length) return salida(true, exactos);
    return salida(false, lista.filter(m => m.claves.some(c => c.includes(clave)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).slice(0, 20));
  };
}

// Secciones de un municipio que existen en el año indicado.
export function seccionesDe(codigo, datosProvincia, posicionAnio) {
  const {total, secciones, m2} = datosProvincia[codigo];
  return {
    poblacion: total[posicionAnio],
    secciones: Object.entries(secciones)
      .filter(([, poblacion]) => poblacion[posicionAnio] !== null)
      .map(([c, valores]) => {
        const poblacion = valores[posicionAnio], metros = m2[c][posicionAnio];
        const km2 = metros === null ? null : metros / 1e6;
        return {codigo: codigo + c, distrito: c.slice(0, 2), seccion: c.slice(2), poblacion, km2,
                densidad: km2 ? poblacion / km2 : null};
      })
      .sort((a, b) => a.codigo < b.codigo ? -1 : 1),
  };
}
