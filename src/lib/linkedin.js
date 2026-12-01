export function linkedinSearch(name) {
  return "https://www.linkedin.com/search/results/companies/?keywords=" + encodeURIComponent(name);
}

export function linkedinUrl(value, evidence = false) {
  if (typeof value !== "string" || value.length > 2000) return "";
  try {
    const url = new URL(value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port ||
        !/(^|\.)linkedin\.com$/.test(url.hostname)) return "";
    const company = url.pathname.match(/^\/company\/([a-z0-9_%.-]+)(?:\/|$)/i);
    if (!evidence && company) return `https://www.linkedin.com/company/${company[1]}/`;
    if (evidence && /^(?:\/posts\/[^/]+\/?$|\/feed\/update\/urn:li:(?:activity|share|ugcPost):\d+\/?$|\/jobs\/view\/[^/]+\/?$)/i.test(url.pathname)) {
      return "https://www.linkedin.com" + url.pathname;
    }
  } catch {
    return "";
  }
  return "";
}
