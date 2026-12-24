// Lectura de los datos publicados con la web.
import {descodificar} from "./catastro.js";
import {seccionesDe} from "./censo.js";

export async function leerJson(ruta) {
  const r = await fetch(`${ruta}.json`, {cache: "no-cache"}).catch(() => null);
  if (!r?.ok) throw new Error("No se han podido cargar los datos. Comprueba la conexión y vuelve a intentarlo.");
  return r.json();
}

// Secciones de un municipio con sus límites, del año de la cartografía publicada.
export async function leerMunicipio(codigo, indice) {
  const provincia = codigo.slice(0, 2);
  const [{anio}, limites, datos] = await Promise.all(
    [leerJson("secciones/indice"), leerJson(`secciones/${provincia}`), leerJson(`datos/${provincia}`)]);
  const {secciones} = seccionesDe(codigo, datos, indice.anios.indexOf(anio));
  return {nombre: indice.municipios[codigo], anio,
    zonas: secciones.map(s => ({...s, anillos: limites[codigo][s.codigo.slice(5)].map(descodificar)}))};
}
