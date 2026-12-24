// Ejecuta el análisis en segundo plano para no bloquear la página.
import {analizar} from "./catastro.js";

async function leerSecciones(nombre) {
  const r = await fetch(new URL(`../secciones/${nombre}.json`, import.meta.url), {cache: "no-cache"}).catch(() => null);
  if (!r?.ok) throw new Error("No se han podido cargar los límites de las secciones censales.");
  return r.json();
}

onmessage = async ({data}) => {
  try {
    postMessage({resultado: await analizar({...data, leerSecciones, avisar: avance => postMessage({avance})})});
  } catch (e) {
    postMessage({error: e.message});
  }
};
