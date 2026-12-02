import test from "node:test";
import assert from "node:assert/strict";
import { consultaCrm, conConsultaCrm } from "../src/components/oficina/consulta-crm.js";
import { ejecutarEncargo } from "../src/components/oficina/encargos.js";

test("la Oficina lista y cuenta fichas consultando el CRM sin llamar a Ollama", async () => {
  const entidad = {
    list: async () => ({ items: [{ name: "Salón ficticio", status: "nuevo" }], total: 1 }),
    count: async () => 1,
  };
  for (const objetivo of ["Muéstrame los negocios del CRM.", "¿Cuántos negocios tengo en mi CRM?"]) {
    let resultado;
    await ejecutarEncargo({ objetivo, tareas: [] }, {
      solicitar: conConsultaCrm(() => assert.fail("No debe usar Ollama"), () => entidad),
      registrar: estado => { resultado = estado; },
      actividad() {}, preferencias: () => "", agentes: new Set(["crm"]),
      signal: { throwIfAborted() {} },
    });
    assert.equal(resultado.estado, "completo");
    const [tarea] = resultado.tareas;
    assert.equal(tarea.agente, "crm");
    assert.match(tarea.entrega, /Fichas guardadas: 1/);
    assert.match(tarea.entrega, /Fuente: CRM local/);
    if (consultaCrm(objetivo) === "listado") assert.match(tarea.entrega, /Salón ficticio/);
  }
});

test("el lector conserva la planificación normal de búsquedas, campañas y escrituras", () => {
  for (const texto of ["Borra los negocios del CRM", "Muéstrame los negocios del CRM y envíales una oferta",
    "Busca peluquerías nuevas en Barcelona", "Prepara una campaña para los negocios del CRM",
    "Cuenta los negocios del CRM sin web"]) assert.equal(consultaCrm(texto), null);
});
