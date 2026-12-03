export const claveMemoria = "bizradar.oficina.memoria.v1";
export const equipo = "equipo";
export const maxNota = 420;
export const maxContextoMemoria = 3500;
export const maxCuadernos = 30;
const maxNotas = 60;

export function vacia() {
  return { cuadernos: [{ id: equipo, nombre: "General del equipo", notas: [] }] };
}

export function leerMemoria(storage) {
  const raw = storage.getItem(claveMemoria);
  if (!raw) return vacia();
  const data = JSON.parse(raw);
  if (!Array.isArray(data?.cuadernos) || !data.cuadernos.length || data.cuadernos.length > maxCuadernos ||
      data.cuadernos[0]?.id !== equipo ||
      new Set(data.cuadernos.map(c => c?.id)).size !== data.cuadernos.length ||
      data.cuadernos.some(c => !c || !/^[a-z0-9-]{1,60}$/.test(c.id) || typeof c.nombre !== "string" ||
        c.nombre.length > 80 || !Array.isArray(c.notas) || c.notas.length > maxNotas ||
        c.notas.some(n => !n || typeof n.id !== "string" || typeof n.texto !== "string" ||
          n.texto.length > maxNota || typeof n.origen !== "string" || n.origen.length > 100 || !Number.isFinite(n.fecha)))) {
    throw new Error("No se pudo leer la memoria local. No se ha modificado.");
  }
  return data;
}

export function crearCuaderno(data,id,name) {
  const nombre = name.trim();
  if (!nombre || nombre.length > 80) throw new Error("Escribe un nombre de negocio de hasta 80 caracteres.");
  if (data.cuadernos.length >= maxCuadernos) throw new Error("Has alcanzado el límite de cuadernos.");
  if (data.cuadernos.some(c => c.id === id || c.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es"))) {
    throw new Error("Ya existe un cuaderno con ese nombre.");
  }
  return { cuadernos:[...data.cuadernos,{ id, nombre, notas:[] }] };
}

export function guardarNota(data,cuadernoId,nota) {
  const texto = nota.texto.trim();
  const origen = nota.origen.trim().slice(0,100) || "Añadida por el usuario";
  if (!texto || texto.length > maxNota) throw new Error("Escribe una nota de hasta " + maxNota + " caracteres.");
  let changed = false;
  const cuadernos = data.cuadernos.map(c => {
    if (c.id !== cuadernoId) return c;
    changed = true;
    const existe = c.notas.some(n => n.id === nota.id);
    if (!existe && c.notas.length >= maxNotas) throw new Error("Este cuaderno está lleno. Corrige o quita una nota antes de añadir más.");
    return { ...c, notas: [{ ...nota,texto,origen }, ...c.notas.filter(n => n.id !== nota.id)] };
  });
  if (!changed) throw new Error("Elige en qué cuaderno guardar la nota.");
  return { cuadernos };
}
export function quitarNota(data,cuadernoId,id) {
  return { cuadernos:data.cuadernos.map(c => c.id === cuadernoId ? { ...c,notas:c.notas.filter(n => n.id !== id) } : c) };
}

const palabras = text => new Set((text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter(word => word.length > 3 && !["para","como","sobre","quiero","prepara","hacer"].includes(word)));

export function contextoMemoria(data,cuadernoId,objetivo) {
  const cuaderno = data.cuadernos.find(c => c.id === cuadernoId);
  if (!cuaderno?.notas.length) return "";
  const query = palabras(objetivo);
  const notas = cuaderno.notas
    .map(n => ({ n, puntos:[...palabras(n.texto)].filter(w => query.has(w)).length }))
    .sort((a,b) => b.puntos-a.puntos || b.n.fecha-a.n.fecha)
    .slice(0,5).map(({n}) => ({ texto:n.texto,origen:n.origen }));
  // The maximum record count and field lengths keep the serialized context below the limit for normal text.
  while (notas.length) {
    const value = JSON.stringify({ cuaderno:cuaderno.nombre, notas });
    if (value.length <= maxContextoMemoria) return value;
    notas.pop();
  }
  return "";
}
