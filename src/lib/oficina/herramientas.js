const number = (label, initial) => ({ label, type: "number", initial: String(initial) });
const text = (label, initial = "", type = "text") => ({ label, type, initial });
const select = (label, initial, options) => ({ label, type: "select", initial, options });
const fmt = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const eur = n => fmt.format(n) + " €";
const ratio = (x, y, scale = 1, unit = "") => y ? fmt.format(x / y * scale) + unit : "no calculable (sin base)";
function num(v, name, min = 0, max = 1e9, entero = false) {
  const x = String(v[name] ?? "").trim();
  const n = Number(x);
  if (!x || !Number.isFinite(n) || n < min || n > max || (entero && !Number.isInteger(n))) throw new Error("Revisa el valor de «" + name + "».");
  return n;
}
function hora(value) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? "")) throw new Error("Introduce una hora válida.");
  const [h,m] = value.split(":").map(Number);
  return h*60+m;
}
const editar = { label: "Abrir editor web", href: "#editor-web" };

export const herramientas = {
  buscador: {
    nombre: "Buscar negocios en fuentes públicas", nota: "Consulta las fuentes del Radar. No guarda fichas ni inspecciona las webs que aparezcan.",
    campos: { sector: text("Sector", "peluquerias", "sector"), distrito: text("Distrito", "todas", "distrito"), fuente: select("Fuente", "todas", { todas: "Todas", osm: "OpenStreetMap", censo: "Censo municipal" }) },
    ejecutar: async (v, ctx) => {
      const result = await ctx.buscar({ district: v.distrito, sector: v.sector, limit: 10, source: v.fuente });
      const filas = result.items?.slice(0,10) ?? [];
      return [
        "Fuente: búsqueda de Biz Radar · " + filas.length + " resultados mostrados, no un censo completo.",
        ...filas.map(f => [f.name || "Sin nombre", f.district, f.source_label || f.source, f.website ? "web registrada" : "web no registrada en la fuente"].filter(Boolean).join(" · ")),
        result.note, "Que no conste una web no demuestra que el negocio no tenga una.",
      ].filter(Boolean);
    },
  },
  crm: {
    nombre: "Consultar fichas del CRM local", nota: "Solo lectura. Muestra nombre y estado, sin teléfonos ni correos.",
    campos: { filtro: text("Filtrar por nombre (opcional)") },
    ejecutar: async (v, ctx) => {
      const result = await ctx.crm();
      const f = v.filtro.trim().toLocaleLowerCase("es");
      const items = (result.items ?? []).filter(i => !f || String(i.name ?? "").toLocaleLowerCase("es").includes(f));
      return ["Fuente: CRM local de Biz Radar. Total guardadas: " + result.total + ".",
        "Coincidencias en las " + result.items.length + " fichas más recientes: " + items.length + ". Se muestran hasta 15.",
        ...items.slice(0,15).map(i => (i.name || "Sin nombre") + " · " + (i.status || "nuevo"))];
    },
  },
  comercial: {
    nombre: "Calcular un presupuesto", nota: "Solo calcula con los importes que introduzcas; no envía propuestas.",
    campos: { alta: number("Instalación (€)", 0), mensual: number("Mensualidad (€)", 0), meses: number("Meses", 12) },
    ejecutar: v => {
      const a = num(v,"alta"), b = num(v,"mensual"), m = num(v,"meses",1,120,true);
      return ["Instalación: " + eur(a), "Mensualidad: " + eur(b), "Total de " + m + " meses: " + eur(a + b*m), "No se han añadido impuestos ni descuentos."];
    },
  },
  publicidad: {
    nombre: "Repartir presupuesto publicitario", nota: "Simulación sin activar anuncios ni mover dinero.",
    campos: { presupuesto: number("Presupuesto total (€)", 0), dias: number("Días", 7), objetivo: number("Coste por resultado estimado (€)", 0) },
    ejecutar: v => {
      const b = num(v,"presupuesto"), d = num(v,"dias",1,365,true), c = num(v,"objetivo");
      const cent = Math.round(b * 100), diario = Math.floor(cent / d);
      const extras = cent % d;
      return ["Reparto: " + eur(diario/100) + " al día" + (extras ? " y 0,01 € extra en " + extras + " días." : "."),
        c ? "Resultados teóricos si se cumple el coste estimado: " + Math.floor(b/c) + "." : "Sin estimación de resultados: falta el coste objetivo.", "No es una garantía de rendimiento."];
    },
  },
  analista: {
    nombre: "Calcular métricas de campaña", nota: "Usa datos del mismo periodo; no requiere cuentas de anuncios.",
    campos: { impresiones: number("Impresiones", 0), clics: number("Clics", 0), resultados: number("Resultados atribuidos a clics", 0), gasto: number("Gasto (€)", 0) },
    ejecutar: v => {
      const i = num(v,"impresiones",0,1e9,true), c = num(v,"clics",0,1e9,true), r = num(v,"resultados",0,1e9,true), g = num(v,"gasto");
      if (c > i || r > c) throw new Error("Para este informe, comprobamos resultados atribuidos a clics ≤ clics ≤ impresiones.");
      return ["CTR: " + ratio(c,i,100,"%"), "Coste por clic: " + ratio(g,c,1," €"), "Conversión tras clic: " + ratio(r,c,100,"%"), "Coste por resultado: " + ratio(g,r,1," €")];
    },
  },
  imagenes: {
    nombre: "Comprobar formato de una imagen", nota: "Mide cuánto recortaría un marco centrado. La Oficina sigue exportando carteles PNG desde los encargos.",
    campos: { ancho: number("Ancho original (px)", 1920), alto: number("Alto original (px)", 1080), formato: select("Formato de destino", "1:1", { "1:1":"Cuadrado · 1:1", "4:5":"Vertical · 4:5", "9:16":"Vertical · 9:16", "16:9":"Horizontal · 16:9" }) },
    ejecutar: v => {
      const w = num(v,"ancho",1,32000,true), h = num(v,"alto",1,32000,true);
      const { ancho, alto } = recorteImagen(w, h, v.formato);
      return ["Recorte sin ampliar: " + ancho + " × " + alto + " px.", "Píxeles conservados: " + ratio(ancho*alto,w*h,100,"%") + ".",
        "Si hay texto cerca de los bordes, revisa el encuadre antes de exportar."];
    },
  },
  video: {
    nombre: "Repartir tiempo de vídeo", nota: "Calcula un plan de montaje y rótulos. No graba voz ni publica.",
    campos: { segundos: number("Duración total (s)", 15), escenas: number("Escenas", 3), cierre: number("Segundos reservados para el cierre", 3) },
    ejecutar: v => {
      const s = num(v,"segundos",2,600,true), e = num(v,"escenas",1,12,true), c = num(v,"cierre",0,599,true);
      if (s-c < e) throw new Error("Deja al menos un segundo por escena además del cierre.");
      const base = Math.floor((s-c)/e);
      let offset = 0;
      const lines = Array.from({length:e}, (_,i) => {
        const inicio = offset;
        offset += base + (i < (s-c)%e ? 1 : 0);
        return "Escena " + (i+1) + ": " + inicio + "–" + offset + " s.";
      });
      return c ? [...lines, "Cierre: " + offset + "–" + s + " s."] : lines;
    },
  },
  automatizaciones: {
    nombre: "Simular un conflicto de citas", nota: "Simulación del mismo día, sin acceso a Calendar. La prueba real se valida en su panel.",
    campos: { inicio: text("Inicio de la solicitud", "10:00","time"), duracion: number("Duración (min)", 30), ocupada: text("Inicio de la cita existente", "10:15","time"), fin: text("Fin de la cita existente","10:45","time") },
    ejecutar: v => {
      const a = hora(v.inicio), z = a + num(v,"duracion",1,480,true), b = hora(v.ocupada), f = hora(v.fin);
      if (f <= b || z > 1440) throw new Error("Ambas franjas deben quedar dentro del mismo día.");
      return [a < f && b < z ? "Hay solapamiento: no confirmar automáticamente." : "No se solapan con el intervalo introducido.", "Esto no consulta citas reales ni comprueba toda la agenda."];
    },
  },
  plataforma: {
    nombre: "Diagnosticar Ollama local", nota: "Comprueba el modelo ya instalado; no descarga modelos ni llama a servicios de pago.",
    campos: {},
    ejecutar: async (_v, ctx) => ["Ollama local disponible. Modelo verificado: " + (await ctx.motor()) + ".", "Este resultado no verifica Google Calendar ni el entorno publicado."],
  },
  legal: {
    nombre: "Checklist de revisión de datos y permisos", nota: "Genera puntos a revisar sin pedir datos personales. No acredita cumplimiento ni sustituye asesoramiento.",
    campos: { caso: select("Qué quieres revisar","citas",{citas:"Formulario de citas", anuncios:"Imágenes y anuncios", contacto:"Contacto comercial"}) },
    ejecutar: v => {
      const casos = {
        citas:["Identifica quién recibe las solicitudes y para qué.", "Revisa que se pidan solo datos necesarios y evita datos sensibles por defecto.", "Verifica quién accede a la bandeja, cuánto se guardan las solicitudes y qué verá la persona antes de enviarlas."],
        anuncios:["Comprueba si hay autorización para fotos de personas, logotipos o testimonios.", "Comprueba los derechos de música y recursos para el canal donde se publicarán.", "Contrasta las condiciones y precios con la oferta aprobada."],
        contacto:["Verifica procedencia del dato y canal de contacto.", "Revisa el fundamento aplicable al contacto y cómo se gestionarán las bajas antes de enviar nada."],
      };
      if (!Object.hasOwn(casos,v.caso)) throw new Error("Elige un caso válido.");
      return [...casos[v.caso], "Esto es un checklist preliminar, no una revisión jurídica verificada."];
    },
  },
  calidad: {
    nombre: "Comprobar contenido de la página guardada", nota: "Marca campos incompletos sin hacer pasar la prueba por una auditoría completa.",
    campos: {}, enlace: editar,
    ejecutar: (_v,ctx) => revisarPagina(ctx.web(), "calidad"),
  },
  interfaz: {
    nombre: "Revisar la estructura de la página", nota: "Resume títulos, formato del botón y bloques largos. Comprueba el diseño en la vista móvil del editor.",
    campos: {}, enlace: editar,
    ejecutar: (_v,ctx) => revisarPagina(ctx.web(), "interfaz"),
  },
  webs: {
    nombre: "Preparar la página guardada para exportar", nota: "Revisa secciones y destino del botón. Para crear, editar o exportar, abre el editor.",
    campos: {}, enlace: editar,
    ejecutar: (_v,ctx) => revisarPagina(ctx.web(), "webs"),
  },
};

export function recorteImagen(w, h, formato) {
  if (!["1:1","4:5","9:16","16:9"].includes(formato)) throw new Error("Formato no válido.");
  const [x,y] = formato.split(":").map(Number);
  const d = Math.floor(Math.min(w/x,h/y));
  if (!Number.isFinite(d) || d <= 0) throw new Error("La imagen es demasiado pequeña para este formato.");
  return { ancho: d*x, alto: d*y };
}

function revisarPagina(p, modo) {
  if (!p) throw new Error("Primero guarda una página en el editor web.");
  const s = p.secciones;
  const vacias = s.filter(i => !i.texto.trim()).length;
  const salida = ["Página guardada: " + (p.titulo.trim() || "sin título") + ".",
    s.length + " secciones, " + vacias + " sin contenido.", p.intro.trim() ? "Presentación presente." : "Falta texto de presentación."];
  if (modo === "interfaz") {
    salida.push(s.length ? "Orden: " + s.map(i => i.nombre || i.tipo).join(" → ") : "No hay secciones.", "Bloques de más de 300 caracteres: " + s.filter(i => i.texto.length > 300).length + ".");
  }
  let link = false;
  try { const u = new URL(p.enlace); link = u.protocol === "https:" && !u.username && !u.password; } catch { /* Enlace ausente. */ }
  salida.push(p.boton.trim() ? (link ? "Botón con URL HTTPS válida en formato, sin comprobar el destino." : "Botón sin un enlace HTTPS válido.") : "No hay texto de botón.");
  salida.push("No se han probado enlaces externos, un formulario real ni la accesibilidad completa.");
  return salida;
}
