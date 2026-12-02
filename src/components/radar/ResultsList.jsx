import { Link } from "@tanstack/react-router";
import { Globe, MapPin, Phone, Mail, Plus, Check, ExternalLink } from "lucide-react";
import { linkedinSearch } from "@/lib/linkedin";
import { Button } from "@/components/ui/button";
import { displayUrl, formatDate, mapsUrl } from "@/lib/format";
import { sectorLabel } from "@/lib/sectors";
import { preliminary, publicEmail } from "@/lib/search-priority";

export function ResultsList({ items, savedIds, selectedKey, onSelect, onSave, savingKey }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const key = item.dedupe_key || item.external_id;
        const savedId = savedIds[key];
        const active = key === selectedKey;
        const opportunity = preliminary(item);
        const email = publicEmail(item.email);
        return (
          <li
            key={key}
            onClick={() => onSelect?.(key)}
            className={`panel cursor-pointer p-4 transition-shadow ${
              active ? "ring-2 ring-[#0EA5A5]/50" : "hover:shadow-md"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-heading text-sm font-semibold text-primary">{item.name}</p>
                <p className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                  {sectorLabel(item.sector)}
                  {item.district ? ` · ${item.district}` : ""}
                </p>
              </div>
              <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {item.confidence}% datos
              </span>
            </div>

            <div className="mt-3 rounded-lg bg-slate-50 p-2.5">
              <div className="flex items-center justify-between text-xs"><span className="font-semibold text-primary">Prioridad de revisión</span><strong className="text-teal-800">{opportunity.score}/100</strong></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-teal-600" style={{width: opportunity.score + "%"}} /></div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">{opportunity.reason}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Reservas, chat y redes: sin comprobar.</p>
              <a className="mt-1 inline-block text-xs text-[#0F766E] underline" href={"https://www.google.com/search?q="+encodeURIComponent([item.name,item.address,"Barcelona","web oficial"].filter(Boolean).join(" "))} target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()}>Comprobar presencia en Google</a>
            </div>
            <div className="mt-2.5 space-y-1 text-xs text-muted-foreground">
              {item.address && (
                <p className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {item.address}
                </p>
              )}
              {item.website && (
                <p className="flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                  <a
                    href={item.website}
                    target="_blank"
                    rel="noreferrer noopener"
                    onClick={(event) => event.stopPropagation()}
                    className="truncate text-[#0F766E] hover:underline"
                  >
                    {displayUrl(item.website)}
                  </a>
                </p>
              )}
              {!item.website && <p>Web no registrada · verificar</p>}
              <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 shrink-0" /> {email ? <a href={"mailto:" + email} className="break-all text-[#0F766E] hover:underline" onClick={e=>e.stopPropagation()}>{email}</a> : <span>Email no publicado en las fuentes consultadas</span>}</p>
              {item.phone && (
                <p className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0" /> {item.phone}
                </p>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
              <span className="text-[10px] text-muted-foreground">
                {item.source_label} · {formatDate(item.source_date)}
              </span>
              <div className="flex items-center gap-1.5">
                <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-[11px]">
                  <a href={linkedinSearch(item.name)} target="_blank" rel="noopener noreferrer"
                    onClick={(event) => event.stopPropagation()}>
                    LinkedIn
                  </a>
                </Button>
                <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-[11px]">
                  <a
                    href={mapsUrl(item)}
                    target="_blank"
                    rel="noreferrer noopener"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <ExternalLink className="mr-1 h-3 w-3" /> Maps
                  </a>
                </Button>
                {savedId ? (
                  <Button asChild size="sm" variant="secondary" className="h-7 px-2 text-[11px]">
                    <Link
                      to="/negocio/$candidateId"
                      params={{ candidateId: savedId }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Check className="mr-1 h-3 w-3" /> Ver ficha
                    </Link>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="h-7 bg-[#0F766E] px-2 text-[11px] hover:bg-[#115E59]"
                    disabled={savingKey === key}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSave(item);
                    }}
                  >
                    <Plus className="mr-1 h-3 w-3" /> {savingKey === key ? "Guardando…" : "Guardar"}
                  </Button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
