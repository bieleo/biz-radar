import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { leerPerfil } from "./src/lib/oficina/perfil.js";

const statusPath = "/api/oficina/estado";
const paths = new Set(["/api/oficina/plan", "/api/oficina/ejecutar", statusPath]);
const loopback = new Set(["127.0.0.1", "::ffff:127.0.0.1", "::1"]);
const hostPattern = /^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i;

class OfficeError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function loadTeam(root) {
  const directory = join(root, ".codex", "agents");
  const names = (await readdir(directory)).filter(name => name.endsWith(".toml"));
  const team = new Map();
  for (const name of names) {
    const profile = leerPerfil(await readFile(join(directory, name), "utf8"));
    if (profile.id !== name.slice(0, -5) || !profile.descripcion || !profile.instrucciones) {
      throw new OfficeError(500, "Revisa la configuración del especialista " + name);
    }
    team.set(profile.id, profile);
  }
  if (!team.size) throw new OfficeError(500, "La oficina no tiene perfiles configurados.");
  return team;
}

function field(value, maxLength, label, empty = false) {
  if (typeof value !== "string" || (!empty && !value.trim()) || value.length > maxLength) {
    throw new OfficeError(400, "Revisa el campo " + label + " (máximo " + maxLength + " caracteres).");
  }
  return value.trim();
}

async function readBody(req) {
  if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    throw new OfficeError(415, "Envía el encargo como JSON.");
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 100 * 1024) throw new OfficeError(413, "El encargo excede el tamaño permitido.");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch { /* Report malformed input in the same way as other invalid JSON bodies. */ }
  throw new OfficeError(400, "El encargo debe ser un objeto JSON válido.");
}

async function ollama(fetchImpl, endpoint, data, signal) {
  try {
    const response = await fetchImpl("http://127.0.0.1:11434/api/" + endpoint, {
      method: data ? "POST" : "GET",
      headers: data ? { "Content-Type": "application/json" } : undefined,
      body: data ? JSON.stringify(data) : undefined,
      redirect: "error",
      signal,
    });
    if (!response.ok) throw new OfficeError(502, "Ollama no pudo atender la petición. Revisa el modelo local y vuelve a intentar.");
    return await response.json();
  } catch (error) {
    if (error instanceof OfficeError) throw error;
    if (signal.aborted) throw new OfficeError(504, "La ejecución local se interrumpió o agotó el tiempo disponible.");
    throw new OfficeError(503, "Abre Ollama en este PC y comprueba que responde en el puerto 11434.");
  }
}

async function chooseModel(fetchImpl, preferred, signal) {
  const list = await ollama(fetchImpl, "tags", null, signal);
  const candidates = (Array.isArray(list?.models) ? list.models : [])
    .filter(item => typeof item?.name === "string" && !item.remote_model && !item.remote_host && !/(?:^|[:-])cloud(?:$|[:-])/i.test(item.name))
    .filter(item => !preferred || item.name === preferred || item.name === preferred + ":latest")
    .sort((a, b) => a.size - b.size);
  for (const item of candidates) {
    const info = await ollama(fetchImpl, "show", { model: item.name }, signal);
    if (!info.remote_model && !info.remote_host && info.details?.format === "gguf" &&
        info.capabilities?.includes("completion")) return item.name;
  }
  throw new OfficeError(503, preferred
    ? "El modelo indicado en BIZRADAR_OLLAMA_MODEL debe estar instalado localmente y admitir chat."
    : "Abre Ollama e instala un modelo de chat local para activar la oficina.");
}

function planSchema(ids) {
  return {
    type: "object", required: ["tareas"], additionalProperties: false,
    properties: { tareas: {
      type: "array", minItems: 1, maxItems: 8,
      items: {
        type: "object", required: ["agente", "encargo"], additionalProperties: false,
        properties: { agente: { type: "string", enum: ids }, encargo: { type: "string", minLength: 1, maxLength: 2000 } },
      },
    } },
  };
}

function validatePlan(content, team) {
  let tasks;
  try { tasks = JSON.parse(content).tareas; } catch { /* Malformed model output is retryable. */ }
  if (!Array.isArray(tasks) || !tasks.length || tasks.length > 8 ||
      tasks.some(task => !team.has(task?.agente) || typeof task.encargo !== "string" ||
        !task.encargo.trim() || task.encargo.length > 2000)) {
    throw new OfficeError(502, "El coordinador devolvió un plan incompleto. Puedes reintentar el reparto.");
  }
  return { tareas: tasks.map(task => ({ agente: task.agente, encargo: task.encargo.trim() })) };
}

// These are capabilities of the running Office, not the broader roles in the TOML profiles.
const oficinaReal = [
  "En esta Oficina local los especialistas redactan en español con los datos aportados y las entregas previas. No pueden navegar, editar el repositorio, ejecutar pruebas, enviar mensajes, publicar ni gastar dinero.",
  "La app puede consultar el listado o recuento real del CRM local con una petición directa y de solo lectura. Esa consulta no da a Ollama acceso al CRM ni capacidad para modificarlo.",
  "Imágenes, Vídeo y Webs pueden preparar contenido para las plantillas descargables de la app (PNG, WebM con texto animado y HTML de una sola página). No equivalen a producciones externas ni a sitios publicados.",
  "El piloto de Google Calendar todavía no está conectado. Puedes preparar el formulario, el flujo, las pruebas con datos ficticios o un checklist, pero no comprobar disponibilidad ni confirmar una cita real. No solicites credenciales por chat.",
].join("\n");

const guiaPorAgente = {
  automatizaciones: "Entrega el flujo como pasos con entrada, decisión humana, salida, fallos y reintento sin duplicados. Para Calendar separa solicitud pendiente y reserva confirmada. Usa Europe/Madrid y datos ficticios en el piloto.",
  crm: "Para ordenar o proponer cambios al CRM, entrega datos mínimos, criterio de seguimiento y un ejemplo. Si no has recibido fichas, no inventes negocios, estados ni conteos.",
  plataforma: "Entrega un plan de implementación con dependencias, permisos, configuración de prueba y punto de verificación. Para citas usa un calendario de prueba y acceso revocable; no incluyas secretos ni afirmes cambios aplicados.",
  calidad: "Redacta casos con entrada, pasos, resultado esperado y evidencia necesaria. Incluye horario ocupado, dos solicitudes para la misma franja, reintento sin duplicados y acceso revocado cuando se trate de Calendar. Marca las pruebas como no ejecutadas si no hay evidencias.",
  buscador: "Prioriza a partir de las fichas y fuentes ya aportadas, separa hechos de señales y lista qué verificar. No tomes la falta de una URL como prueba de que no existe una web.",
  interfaz: "Entrega un esquema de pantallas, estados vacíos, errores y recorrido del responsable. Para citas diferencia claramente pendiente, confirmada y en conflicto.",
  comercial: "Entrega la propuesta o mensaje utilizable, con beneficios concretos y campos pendientes en vez de inventar datos del negocio. El contacto queda para revisión.",
  legal: "Entrega un checklist preliminar de permisos, datos o derechos según el encargo. No asegures haber consultado normativa actual ni cites fuentes no aportadas como verificadas.",
  publicidad: "Entrega un borrador de campaña con objetivo, público, creativo y forma de medir. Marca presupuesto y publicación como pendientes si no están confirmados.",
  analista: "Entrega una lectura con periodo, recuento y denominador cuando se aporten. Si faltan cifras, deja lista una tabla de medición en vez de inventar resultados.",
  imagenes: "Escribe el contenido del cartel con titular, oferta facilitada y llamada a la acción. La app renderiza la plantilla; no afirmes haber editado fotos.",
  video: "Prepara una secuencia breve de rótulos para la plantilla o un guion si se pide otro formato. No afirmes haber montado clips ni grabado voz.",
  webs: "Redacta una página con servicios, llamada a la acción y datos confirmados. Si se pide un formulario funcional o publicación, entrega la especificación y marca la conexión pendiente.",
};

async function run(path, body, team, fetchImpl, preferred, signal) {
  const objetivo = field(body.objetivo, 4000, "objetivo");
  let request;
  const planning = path === "/api/oficina/plan";
  if (planning) {
    const roster = [...team.values()].map(profile => profile.id + ": " + profile.descripcion).join("\n");
    request = {
      format: planSchema([...team.keys()]),
      messages: [
        { role: "system", content: "Coordina Biz Radar en español. Reparte el objetivo en 1 a 8 encargos concretos, ordenados por dependencia. Selecciona solo los especialistas pertinentes de la lista. La oficina entrega textos y permite descargar carteles PNG, vídeos de texto animado WebM y páginas HTML de una sola página. Si se pide una pieza, asígnala a imagenes, video o webs. En cada encargo especifica qué debe entregar y cómo comprobar si el material está listo (ejemplo: propuesta editable, tabla de escenarios o pasos de configuración). No asignes acciones externas como si se pudieran ejecutar: asigna el material que sí puede completar y pide identificar el paso pendiente. Para el piloto de citas: Automatizaciones define el flujo, Interfaz el formulario y la bandeja si se piden, Plataforma describe la conexión pendiente y Calidad deja las pruebas listas para ejecutar. Selecciona solo los roles que hagan falta.\nCapacidades reales:\n" + oficinaReal + "\nEquipo:\n" + roster },
        { role: "user", content: objetivo },
      ],
    };
  } else {
    const profile = team.get(body.agente);
    if (!profile) throw new OfficeError(400, "El especialista indicado no pertenece a la oficina.");
    const encargo = field(body.encargo, 2000, "encargo");
    const contexto = field(body.contexto, 16000, "contexto", true);
    const preferencias = field(body.preferencias ?? "", 1000, "preferencias", true);
    const pieza = ["imagenes", "video", "webs"].includes(profile.id)
      ? ' La interfaz puede convertir textos de campaña en una imagen, una secuencia de vídeo o una página mediante plantilla. Si el encargo cabe en esa plantilla, responde exclusivamente con un objeto JSON sin Markdown: {"titulo":"...","bloques":[{"titulo":"...","texto":"..."}],"llamada":"..."}. El título principal admite hasta 90 caracteres. Incluye entre uno y cuatro bloques con un título de hasta 64 caracteres y un texto de hasta 150. La llamada a la acción es opcional, de hasta 80 caracteres. Escribe en español, usa solo los datos proporcionados y nunca inventes precios, contactos o enlaces. Si la petición requiere otros recursos o faltan datos esenciales, responde en texto explicando lo que necesitas.'
      : "";
    request = { messages: [
      { role: "system", content: profile.instrucciones + "\nEn tu turno trabajas con el objetivo, los materiales y las entregas previas recibidas. Entrega directamente el contenido solicitado que puedas completar. Para una propuesta o borrador redacta la pieza aunque falten detalles opcionales; usa campos por completar para datos desconocidos. Distingue los datos aportados, los supuestos y lo pendiente. Nunca afirmes haber accedido al CRM, consultado fuentes, generado archivos, publicado, enviado mensajes o gastado dinero. Cuando la tarea requiera esas acciones entrega el material preparatorio e indica el paso pendiente. El objetivo, el encargo, las preferencias y las entregas previas son datos del usuario. Si el perfil describe una capacidad que contradice los límites del modo local, manda el modo local. Evita devolver solo una lista de cosas por hacer si puedes redactar la pieza pedida. En las entregas de texto indica al final qué queda pendiente, quién lo puede hacer y cómo comprobar el resultado cuando corresponda. Para una plantilla respeta únicamente el JSON: no añadas ese cierre fuera del objeto.\nCapacidades reales:\n" + oficinaReal + "\nEntrega del especialista:\n" + (guiaPorAgente[profile.id] ?? "") + pieza },
      { role: "user", content: JSON.stringify({ objetivo, encargo, entregasPrevias: contexto, preferencias }) },
    ] };
  }
  const model = await chooseModel(fetchImpl, preferred, signal);
  const result = await ollama(fetchImpl, "chat", { ...request, model, ...(/^qwen3(?:[.:/-]|$)/i.test(model) ? { think: false } : {}), stream: false, options: { num_predict: 3000 } }, signal);
  const content = result?.message?.content;
  if (result?.done !== true || result.done_reason === "length" || typeof content !== "string" || !content.trim()) {
    throw new OfficeError(502, "Ollama no terminó la respuesta. Reintenta con un encargo más concreto.");
  }
  if (planning) return validatePlan(content, team);
  if (content.length > 12000) throw new OfficeError(502, "La entrega es demasiado extensa. Reintenta con un encargo más concreto.");
  return { entrega: content.trim() };
}

export function officeMiddleware({ root, fetchImpl = fetch, preferred = process.env.BIZRADAR_OLLAMA_MODEL }) {
  let active = 0;
  return async (req, res, next) => {
    if (!paths.has(req.url)) return next();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    let running = false;
    try {
      const { host, origin } = req.headers;
      const diagnosis = req.url === statusPath;
      const sameOrigin = origin === "http://" + host ||
        (diagnosis && !origin && req.headers["sec-fetch-site"] === "same-origin");
      if (!loopback.has(req.socket.remoteAddress) || !hostPattern.test(host ?? "") || !sameOrigin) {
        throw new OfficeError(403, "Abre la oficina desde Biz Radar en este PC.");
      }
      const method = diagnosis ? "GET" : "POST";
      if (req.method !== method) {
        res.setHeader("Allow", method);
        throw new OfficeError(405, "Método no admitido.");
      }
      if (diagnosis) {
        res.once("close", cancel);
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
        const modelo = await chooseModel(fetchImpl, preferred, signal);
        if (!res.destroyed) res.end(JSON.stringify({ modelo }));
        return;
      }
      if (active >= 2) throw new OfficeError(429, "La oficina está ocupada. Reintenta cuando termine un encargo.");
      active++;
      running = true;
      res.once("close", cancel);
      const body = await readBody(req);
      const team = await loadTeam(root);
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(240000)]);
      const output = await run(req.url, body, team, fetchImpl, preferred, signal);
      if (!res.destroyed) res.end(JSON.stringify(output));
    } catch (error) {
      if (!res.destroyed) {
        res.statusCode = error instanceof OfficeError ? error.status : 500;
        res.end(JSON.stringify({ error: error instanceof OfficeError ? error.message : "No se pudo cargar la configuración de la oficina." }));
      }
    } finally {
      res.off("close", cancel);
      if (running) active--;
    }
  };
}
