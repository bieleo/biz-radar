import assert from "node:assert/strict";
import test from "node:test";
import { ejecutarEncargo } from "../src/components/oficina/encargos.js";

test("reanuda una tarea pendiente con las preferencias y la entrega anterior", async () => {
  const inicial = { objetivo: "Campaña", tareas: [
    { agente: "comercial", encargo: "Redactar", entrega: "Oferta aprobada" },
    { agente: "imagenes", encargo: "Diseñar", entrega: "" },
  ] };
  let final;
  const llamadas = [];
  await ejecutarEncargo(inicial, {
    solicitar: async (ruta, datos) => {
      llamadas.push(ruta);
      assert.equal(datos.agente, "imagenes");
      assert.equal(datos.preferencias, "Usar verde");
      assert.match(datos.contexto, /Oferta aprobada/);
      return { entrega: "Cartel" };
    },
    registrar: paso => { final = paso; },
    actividad: () => {},
    agentes: new Set(["comercial", "imagenes"]),
    signal: { throwIfAborted() {} },
    preferencias: () => "Usar verde",
  });
  assert.deepEqual(llamadas, ["ejecutar"]);
  assert.equal(final.estado, "completo");
  assert.equal(final.tareas[1].entrega, "Cartel");
});
