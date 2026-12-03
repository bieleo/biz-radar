// Only whole, unambiguous read requests may bypass the language model.
const listado = /^(?:(?:muestra(?:me)?|lista(?:me)?|enumera(?:me)?|consulta|ver|dime) (?:todos )?(?:(?:los|mis) )?|que )(?:negocios|contactos)(?: guardados)? (?:(?:hay|tengo) )?(?:(?:en|de) (?:mi |el )?|del )crm(?: local)?$/;
const conteo = /^(?:(?:dime )?cuantos (?:negocios|contactos)(?: guardados)? (?:hay|tengo)|cuenta (?:los |mis )?(?:negocios|contactos)) (?:en (?:mi |el )?|del )crm(?: local)?$/;

export function consultaCrm(objetivo) {
  const frase = objetivo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim().replace(/^[¿¡]/, "").replace(/[.?!]+$/, "").replace(/\s+/g, " ").trim();
  if (conteo.test(frase)) return "conteo";
  if (listado.test(frase)) return "listado";
  return null;
}

export function conConsultaCrm(motor, entidad) {
  return async (accion, datos, signal) => {
    if (accion !== "plan" && accion !== "ejecutar") return motor(accion, datos, signal);
    const tipo = consultaCrm(datos.objetivo);
    if (!tipo) return motor(accion, datos, signal);
    const encargo = tipo === "conteo" ? "Contar fichas del CRM local" : "Consultar fichas del CRM local";
    if (accion === "plan") return { tareas: [{ agente: "crm", encargo }] };
    if (accion !== "ejecutar" || datos.agente !== "crm" || datos.encargo !== encargo) {
      return motor(accion, datos, signal);
    }
    signal.throwIfAborted();
    const negocios = await entidad();
    const fuente = "Fuente: CRM local de Biz Radar.";
    if (tipo === "conteo") {
      const total = await negocios.count({});
      return { entrega: `Fichas guardadas: ${total}.\n${fuente}` };
    }
    const { items, total } = await negocios.list({ limit: 50, sort: "-created_date" });
    const filas = items.map((fila, i) => `${i + 1}. ${fila.name || "Sin nombre"} · ${fila.status || "nuevo"}`);
    const detalle = total > items.length ? ` Se muestran las ${items.length} más recientes.` : "";
    return { entrega: [`Fichas guardadas: ${total}.${detalle}`, ...filas, fuente].join("\n") };
  };
}
