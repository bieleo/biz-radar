import { visualDelEncargo } from "./web-media.js";
import { plantillaPeluqueria, nuevaWeb } from "./editor-web.js";

// Templates are drafts, never answers to review, publishing or modification requests.
export function borradorWebLocal(objetivo) {
  if (typeof objetivo !== "string") return null;
  const texto = objetivo.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\bres+erv/g, "reserv");
  const web = /\b(?:web|website|landing(?: page)?|pagina(?: web)?|sitio web)\b/;
  const crear = /\b(?:crea(?:me|r)?|haz(?:me)?|hacer|prepar(?:a|ame|ar)|dise[nñ](?:a|ame|ar)|mont(?:a|ame|ar)|gener(?:a|ame|ar))\b[^.!?\n]{0,80}\b(?:web|website|landing(?: page)?|pagina(?: web)?|sitio web)\b/;
  if (!web.test(texto) || (!crear.test(texto) && !/^(?:(?:quiero|necesito) )?(?:una? )?(?:web|website|landing(?: page)?|pagina(?: web)?|sitio web)(?: con| para| de)\b/.test(texto.trim()))) return null;
  if (/\b(?:no\s*(?:quiero|necesito|crees|crear|hagas|hacer|prepares|preparar|generes|generar|montes|montar|disenes|disenar)|revisa(?:r)?|modifica(?:r)?|corrige|corrigir|actualiza(?:r)?|cambia(?:r)?|clona(?:r)?|copia(?:r)?)\b/.test(texto)) return null;
  const peluqueria = /\b(?:peluquerias?|barberias?|salon de belleza)\b/.test(texto);
  const reservas = /\b(?:reservas?|reservar|citas?|agenda)\b/.test(texto) &&
    !/\b(?:sin|no quiero|no incluyas)\s+(?:servicio de |sistema de |boton de )?(?:reservas?|citas?|agenda)\b/.test(texto);
  if (!peluqueria && !reservas) return null;
  // Do not infer confirmed names, exact services, hours, prices or destinations.
  const pagina = peluqueria ? plantillaPeluqueria() : {
    ...nuevaWeb(), titulo: "Tu negocio", intro: "Conoce nuestros servicios y consulta cómo pedir cita.",
    secciones: [{ tipo: "Servicios", nombre: "Servicios", texto: "" }],
  };
  if (peluqueria) {
    pagina.titulo = /\bbarberias?\b/.test(texto) ? "Tu barbería" :
      /\bsalon de belleza\b/.test(texto) ? "Tu salón de belleza" : "Tu peluquería";
    pagina.secciones = [{ tipo: "Servicios", nombre: "Servicios de " + pagina.titulo.slice(3).toLowerCase(), texto: "Añade aquí los servicios confirmados del negocio." }];
  }
  pagina.visual = visualDelEncargo(objetivo);
  pagina.boton = reservas ? "Reservar cita" : "";
  pagina.enlace = "";
  return { pagina, reservas };
}

