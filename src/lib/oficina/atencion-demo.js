export const casosAtencion = [
  { id: "cita", canal: "WhatsApp", nombre: "Persona A", mensaje: "Hola, ¿puedo pedir cita para un corte el día de la demo a las 10:00?", inicio: 600, fin: 630 },
  { id: "solape", canal: "WhatsApp", nombre: "Persona B", mensaje: "¡Buenas! ¿Me podéis apuntar para un peinado el día de la demo a las 10:15?", inicio: 615, fin: 645 },
  { id: "precio", canal: "Instagram", nombre: "Persona C", mensaje: "Hola, ¿hacéis manicura? ¿Cuánto cuesta?" },
  { id: "cambio", canal: "WhatsApp", nombre: "Persona D", mensaje: "Hola, necesito cambiar una cita que reservé, ¿qué tengo que hacer?" },
];

export const plantilla = {
  cita: "¡Hola! Gracias por escribirnos. Revisamos la franja para tu corte y te confirmamos si está disponible.",
  solape: "¡Hola! Gracias por escribirnos. Antes de apuntarte tenemos que revisar esa franja. ¿Te iría bien otro horario si está ocupada?",
  precio: "¡Hola! Sí, en esta demo ofrecemos manicura. Para confirmarte el precio, ¿qué tipo de manicura buscas?",
  cambio: "¡Hola! Te ayudamos a revisar el cambio. ¿Qué día y a qué hora era la cita? No se modificará hasta que lo confirmemos.",
};
export const claveDemo = "bizradar.oficina.atencion.v1";
export const maxRespuesta = 800;
export const buscarCaso = id => casosAtencion.find(c => c.id === id);
const intervalo = (a,b) => a.inicio < b.fin && b.inicio < a.fin;

export function leerDemo(storage) {
  const raw = storage.getItem(claveDemo);
  if (!raw) return { registros: {} };
  const doc = JSON.parse(raw);
  if (!doc?.registros || Array.isArray(doc.registros)) throw new Error("No se pudo leer la bandeja de prueba.");
  const registros = {};
  for (const c of casosAtencion) {
    const r = doc.registros[c.id];
    if (!r) continue;
    if (typeof r.borrador !== "string" || r.borrador.length > maxRespuesta ||
        typeof r.respuesta !== "string" || r.respuesta.length > maxRespuesta ||
        typeof r.cita !== "boolean" || (r.cita && c.inicio == null)) throw new Error("Hay un caso de prueba no válido.");
    registros[c.id] = r;
  }
  return { registros };
}

export const registro = (state,id) => state.registros[id] ?? { borrador:"", respuesta:"", cita:false };
export const citaOcupada = (state,id) => {
  const c = buscarCaso(id);
  return Boolean(c?.inicio != null && casosAtencion.some(x => x.id !== id && registro(state,x.id).cita && intervalo(x,c)));
};

export function actualizarDemo(state,id,accion,value = "") {
  const c = buscarCaso(id);
  if (!c) throw new Error("Elige un caso de prueba.");
  const actual = registro(state,id);
  if (typeof value !== "string" || value.length > maxRespuesta) throw new Error("El borrador supera el tamaño permitido.");
  let siguiente;
  if (accion === "borrador") siguiente = { ...actual, borrador:value };
  else if (accion === "simular") {
    const t = value.trim();
    if (!t) throw new Error("Escribe una respuesta para simular.");
    if (actual.respuesta) throw new Error("La respuesta de este caso ya se ha simulado.");
    siguiente = { ...actual, borrador:t, respuesta:t };
  } else if (accion === "confirmar") {
    if (c.inicio == null) throw new Error("Este caso no tiene solicitud de cita.");
    if (actual.cita) return state;
    if (citaOcupada(state,id)) throw new Error("Franja ocupada en la demo. No se ha duplicado la cita.");
    siguiente = { ...actual, cita:true };
  } else throw new Error("Acción de prueba no válida.");
  return { registros: { ...state.registros, [id]: siguiente } };
}

export function horaDemo(minutos) {
  return String(Math.floor(minutos/60)).padStart(2,"0") + ":" + String(minutos%60).padStart(2,"0");
}
