import { Copy, Globe, MapPin, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mapsUrl, telUrl, whatsappUrl } from "@/lib/format";

export function CandidateActions({ candidate, enrichment }) {
  const phone = enrichment?.phone || candidate.phone;
  const email = enrichment?.email;
  const web = enrichment?.final_url || candidate.website;
  const whatsapp = whatsappUrl(enrichment?.whatsapp || candidate.phone, candidate.name);

  const copyEmail = async () => {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      toast.success("Email copiado.");
    } catch {
      toast.error("No se pudo copiar el email.");
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {phone && (
        <Button asChild variant="outline" size="sm" className="h-8">
          <a href={telUrl(phone)}>
            <Phone className="mr-1.5 h-3.5 w-3.5" /> Llamar
          </a>
        </Button>
      )}
      {whatsapp && (
        <Button asChild variant="outline" size="sm" className="h-8 border-teal-200 text-teal-800 hover:bg-teal-50">
          <a href={whatsapp} target="_blank" rel="noreferrer noopener">
            <MessageCircle className="mr-1.5 h-3.5 w-3.5" /> WhatsApp
          </a>
        </Button>
      )}
      {email && (
        <Button variant="outline" size="sm" className="h-8" onClick={copyEmail}>
          <Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar email
        </Button>
      )}
      {web && (
        <Button asChild variant="outline" size="sm" className="h-8">
          <a href={web} target="_blank" rel="noreferrer noopener">
            <Globe className="mr-1.5 h-3.5 w-3.5" /> Abrir web
          </a>
        </Button>
      )}
      <Button asChild variant="outline" size="sm" className="h-8">
        <a href={mapsUrl(candidate)} target="_blank" rel="noreferrer noopener">
          <MapPin className="mr-1.5 h-3.5 w-3.5" /> Google Maps
        </a>
      </Button>
    </div>
  );
}