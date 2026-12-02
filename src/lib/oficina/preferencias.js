export const camposPreferencias = [
  { clave: "objetivo", etiqueta: "Objetivo", maximo: 300 },
  { clave: "limites", etiqueta: "Límites", maximo: 300 },
  { clave: "ejemplo", etiqueta: "Ejemplo de entrega", maximo: 300 },
];

function claveLocal(id) {
  return `bizradar:oficina:preferencias:v1:${id}`;
}

function normalizar(valores) {
  const ficha = {};
  for (const { clave, maximo } of camposPreferencias) {
    const texto = valores?.[clave];
    ficha[clave] = typeof texto === "string" ? texto.trim().slice(0, maximo) : "";
  }
  return ficha;
}

export function cargarFicha(id) {
  return normalizar(JSON.parse(window.localStorage.getItem(claveLocal(id)) || "{}"));
}

export function guardarFicha(id, valores) {
  const ficha = normalizar(valores);
  if (Object.values(ficha).some(Boolean)) {
    window.localStorage.setItem(claveLocal(id), JSON.stringify(ficha));
  } else {
    window.localStorage.removeItem(claveLocal(id));
  }
  return ficha;
}

export function leerPreferencias(id) {
  if (id === "coordinador" || typeof window === "undefined") return "";
  try {
    const ficha = cargarFicha(id);
    return camposPreferencias.filter(({ clave }) => ficha[clave])
      .map(({ clave, etiqueta }) => `${etiqueta}: ${ficha[clave]}`)
      .join("\n");
  } catch {
    return "";
  }
}
