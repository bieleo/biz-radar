export const STATUSES = [
  { value: "nuevo", label: "Nuevo", color: "#64748B", chip: "bg-slate-100 text-slate-700" },
  { value: "revisar", label: "Revisar", color: "#D97706", chip: "bg-amber-100 text-amber-800" },
  { value: "contactado", label: "Contactado", color: "#2563EB", chip: "bg-blue-100 text-blue-800" },
  { value: "interesado", label: "Interesado", color: "#7C3AED", chip: "bg-violet-100 text-violet-800" },
  { value: "descartado", label: "Descartado", color: "#94A3B8", chip: "bg-slate-100 text-slate-500" },
  { value: "cliente", label: "Cliente", color: "#0D9488", chip: "bg-teal-100 text-teal-800" },
];

export const STATUS_VALUES = STATUSES.map((s) => s.value);

export function statusMeta(value) {
  return STATUSES.find((s) => s.value === value) || STATUSES[0];
}