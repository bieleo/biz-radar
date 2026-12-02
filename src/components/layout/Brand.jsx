import { Link } from "@tanstack/react-router";
import { Radar } from "lucide-react";

export function Brand({ compact = false }) {
  return (
    <Link to="/" className="flex items-center gap-3 group">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-[#0EA5A5] text-white shadow-[0_6px_16px_-6px_rgba(14,165,165,0.9)]">
        <Radar className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block font-heading text-[15px] font-bold tracking-tight text-white">
            Biz Radar
          </span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-white/45">
            Barcelona
          </span>
        </span>
      )}
    </Link>
  );
}