import { sectorLabel } from "@/lib/sectors";
import { statusMeta } from "@/lib/statuses";

const HEADERS = [
  "Nombre",
  "Sector",
  "Distrito",
  "Dirección",
  "Web",
  "Teléfono",
  "Email",
  "WhatsApp",
  "Estado",
  "Puntuación",
  "Favorito",
  "Fuente",
  "Fecha fuente",
  "Notas",
];

const cell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
};

export function candidatesToCsv(rows) {
  const lines = [HEADERS.map(cell).join(";")];
  for (const row of rows) {
    const candidate = row.candidate || row;
    lines.push(
      [
        candidate.name,
        sectorLabel(candidate.sector),
        candidate.district,
        candidate.address,
        candidate.website,
        candidate.phone,
        row.email,
        row.whatsapp,
        statusMeta(candidate.status).label,
        candidate.score ?? "",
        candidate.favorite ? "Sí" : "No",
        candidate.source_label,
        candidate.source_date,
        candidate.notes,
      ]
        .map(cell)
        .join(";"),
    );
  }
  return "\uFEFF" + lines.join("\r\n");
}

export function downloadCsv(filename, csv) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}