// Lectura de los datos publicados con la web.
export async function leerJson(ruta) {
  const r = await fetch(`${ruta}.json`, {cache: "no-cache"}).catch(() => null);
  if (!r?.ok) throw new Error("No se han podido cargar los datos. Comprueba la conexión y vuelve a intentarlo.");
  return r.json();
}
