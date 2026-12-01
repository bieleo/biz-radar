import { linkedinUrl } from "../linkedin.js";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+34[\s.-]?)?(?:6|7|8|9)\d{2}[\s.-]?\d{3}[\s.-]?\d{3}/g;
const IGNORED_EMAIL = /(sentry|wixpress|example\.|domain\.|email\.com|\.png|\.jpg|\.jpeg|\.gif|\.webp|\.svg|@2x)/i;

const SOCIALS = {
  instagram: /https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9_.]{2,}/i,
  facebook: /https?:\/\/(?:www\.)?facebook\.com\/(?!tr\?)[A-Za-z0-9_.\-/]{2,}/i,
};

const BOOKING = [
  { name: "Calendly", re: /calendly\.com/i },
  { name: "Booksy", re: /booksy\.com/i },
  { name: "Treatwell", re: /treatwell\./i },
  { name: "Doctolib", re: /doctolib\./i },
  { name: "TheFork", re: /thefork\./i },
  { name: "OpenTable", re: /opentable\./i },
  { name: "Resy", re: /resy\.com/i },
  { name: "Fresha", re: /fresha\.com/i },
  { name: "Mindbody", re: /mindbody/i },
  { name: "Simplebooking", re: /simplebooking/i },
  { name: "Reservio", re: /reservio/i },
];

const CHAT = [
  { name: "Tawk.to", re: /tawk\.to/i },
  { name: "Crisp", re: /crisp\.chat/i },
  { name: "Intercom", re: /intercom/i },
  { name: "Drift", re: /drift\.com/i },
  { name: "Zendesk", re: /zendesk/i },
  { name: "Tidio", re: /tidio/i },
  { name: "HubSpot", re: /hs-scripts|hubspot/i },
  { name: "LiveChat", re: /livechat/i },
  { name: "Chatwoot", re: /chatwoot/i },
  { name: "Smartsupp", re: /smartsupp/i },
];

const BOOKING_WORDS = /(reservar|reserva (tu|ahora|online)|pedir cita|pide cita|cita online|book now|booking|agendar)/i;

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractSiteData(html, finalUrl) {
  const text = htmlToText(html);
  const mailtos = [...html.matchAll(/mailto:([^"'?>\s]+)/gi)].map((m) => decodeURIComponent(m[1]));
  const emails = [...new Set([...mailtos, ...(html.match(EMAIL_RE) || [])])]
    .map((e) => e.trim().toLowerCase())
    .filter((e) => !IGNORED_EMAIL.test(e));
  const host = (() => {
    try {
      return new URL(finalUrl).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const email = emails.find((e) => host && e.endsWith(host)) || emails[0] || "";

  const telLinks = [...html.matchAll(/tel:([+\d\s().-]{6,})/gi)].map((m) => m[1].trim());
  const phone = (telLinks[0] || (text.match(PHONE_RE) || [])[0] || "").trim();

  const whatsappMatch = html.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=|web\.whatsapp\.com\/send\?phone=)(\d{6,15})/i);

  const socials = {};
  for (const [key, re] of Object.entries(SOCIALS)) {
    const match = html.match(re);
    if (match) socials[key] = match[0];
  }
  const companyLinks = new Set(
    [...html.matchAll(/<a\b[^>]*\s+href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
      .map((match) => linkedinUrl(match[1] ?? match[2] ?? match[3]))
      .filter(Boolean),
  );
  if (companyLinks.size === 1) socials.linkedin = [...companyLinks][0];

  const mapsMatch = html.match(/https?:\/\/(?:maps\.app\.goo\.gl|(?:www\.)?google\.[a-z.]+\/maps)[^"'\s<)]*/i);
  const bookingProvider = BOOKING.find((b) => b.re.test(html));
  const bookingLink = bookingProvider
    ? (html.match(new RegExp(`https?://[^"'\\s<)]*${bookingProvider.re.source.slice(0, 12)}[^"'\\s<)]*`, "i")) || [])[0] || ""
    : "";

  const chatProvider = CHAT.find((c) => c.re.test(html));
  const title = (html.match(/<title[^>]*>([^<]{2,140})<\/title>/i) || [])[1]?.trim() || "";

  const signals = {
    https: {
      state: finalUrl.startsWith("https:") ? "presente" : "ausente",
      detail: finalUrl.startsWith("https:") ? "El sitio carga por HTTPS." : "El sitio carga sin HTTPS.",
    },
    viewport: {
      state: /<meta[^>]+name=["']viewport["']/i.test(html) ? "presente" : "ausente",
      detail: /<meta[^>]+name=["']viewport["']/i.test(html)
        ? "Declara viewport para móvil."
        : "No declara viewport: la web no está adaptada a móvil.",
    },
    chat: {
      state: chatProvider ? "presente" : "no_detectado",
      detail: chatProvider
        ? `Widget de conversación detectado (${chatProvider.name}).`
        : "No se ha detectado ningún widget de chat en el HTML.",
    },
    forms: {
      state: /<form[\s>]/i.test(html) ? "presente" : "ausente",
      detail: /<form[\s>]/i.test(html) ? "Hay al menos un formulario." : "No hay formularios en la página de inicio.",
    },
    booking: {
      state: bookingProvider || BOOKING_WORDS.test(text) ? "presente" : "no_detectado",
      detail: bookingProvider
        ? `Sistema de reservas detectado (${bookingProvider.name}).`
        : BOOKING_WORDS.test(text)
          ? "Se menciona la reserva o cita, pero sin sistema externo identificado."
          : "No se ha detectado sistema de reservas en la página analizada.",
    },
    whatsapp: {
      state: whatsappMatch ? "presente" : "no_detectado",
      detail: whatsappMatch ? "Enlace de WhatsApp en la web." : "No se ha detectado enlace de WhatsApp.",
    },
  };

  return {
    title,
    text: text.slice(0, 7000),
    contacts: {
      email,
      phone,
      whatsapp: whatsappMatch ? whatsappMatch[1] : "",
      instagram: socials.instagram || "",
      facebook: socials.facebook || "",
      linkedin: socials.linkedin || "",
      google_maps_url: mapsMatch ? mapsMatch[0] : "",
      booking_url: bookingLink,
      booking_provider: bookingProvider?.name || "",
    },
    signals,
  };
}
