const nombres = {
  analista: "Analista de campañas",
  automatizaciones: "Automatizaciones",
  buscador: "Buscador",
  calidad: "Calidad",
  comercial: "Asesor comercial",
  crm: "CRM",
  imagenes: "Imágenes publicitarias",
  interfaz: "Interfaz",
  legal: "Legal y privacidad",
  plataforma: "Plataforma",
  publicidad: "Publicidad",
  video: "Vídeo",
  webs: "Webs",
};

// Los perfiles del proyecto usan dos cadenas simples y un bloque multilínea.
export function leerPerfil(raw) {
  const campo = (clave) => {
    const linea = raw.match(new RegExp(`^${clave}\\s*=\\s*("(?:[^"\\\\]|\\\\.)*")\\s*$`, "m"));
    return linea && JSON.parse(linea[1]);
  };
  const id = campo("name");
  const descripcion = campo("description");
  const instrucciones = raw.match(/^developer_instructions\s*=\s*"""([\s\S]*?)"""\s*$/m)?.[1].trim();
  if (!id || !descripcion || !instrucciones) throw new Error("Perfil de oficina incompleto");
  return { id, nombre: nombres[id] || id, descripcion, instrucciones };
}
