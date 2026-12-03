
import assert from "node:assert/strict";
import { test } from "node:test";
import { ejecutarEncargo, dependenciasPendientes, MotorNoDisponible } from "../src/components/oficina/encargos.js";

const plan = [
  { agente:"buscador", encargo:"Comprobar datos de entrada", dependeDe:[] },
  { agente:"comercial", encargo:"Preparar propuesta paralela", dependeDe:[] },
  { agente:"legal", encargo:"Revisar datos ya comprobados", dependeDe:[1] },
  { agente:"calidad", encargo:"Revisar propuesta comercial", dependeDe:[2] },
];
const objetivo = "Prepara una campaña";
const agentes = new Set(plan.map(t=>t.agente));
async function run(solicitar, anterior = { objetivo, tareas: [] }, signal = new AbortController().signal) {
  let job = anterior;
  await ejecutarEncargo(anterior, {
    solicitar, agentes, signal, registrar: v => { job = v; }, actividad: () => {}, preferencias: () => "",
  });
  return job;
}

test("un agente bloqueado no frena a un agente independiente ni a sus dependientes", async () => {
  const vistos = [];
  const primerIntento = await run(async (accion, datos) => {
    if (accion === "plan") return { tareas: plan };
    vistos.push(datos);
    if (datos.agente === "buscador") return {
      entrega: "Lista inicial aún sin verificar", problema: "Falta el ámbito de búsqueda.", siguientePaso: "Indica el barrio.",
    };
    return { entrega: "Material listo de " + datos.agente };
  });
  assert.deepEqual(vistos.map(t=>t.agente), ["buscador","comercial","calidad"]);
  assert.match(vistos[2].contexto,/Material listo de comercial/);
  assert.doesNotMatch(vistos[2].contexto,/sin verificar/);
  assert.equal(primerIntento.estado,"bloqueado");
  assert.deepEqual(dependenciasPendientes(primerIntento.tareas,2), [1]);
  assert.equal(primerIntento.tareas[0].parcial,"Lista inicial aún sin verificar");
  assert.equal(primerIntento.tareas[0].problema,"Falta el ámbito de búsqueda.");
  assert.equal(primerIntento.tareas[0].siguientePaso,"Indica el barrio.");
  assert.equal(primerIntento.tareas[0].entrega,"");
  const llamados = [];
  const segundoIntento = await run(async (accion, datos) => {
    assert.equal(accion,"ejecutar");
    llamados.push(datos);
    return { entrega: "Comprobado por " + datos.agente };
  }, { ...primerIntento, datoAdicional: "El barrio es Sants." });
  assert.deepEqual(llamados.map(t=>t.agente), ["buscador","legal"]);
  assert.equal(llamados[0].borradorPrevio, "Lista inicial aún sin verificar");
  assert.equal(llamados[0].incidenciaPrevia, "Falta el ámbito de búsqueda.");
  assert.equal(llamados[0].datoAdicional, "El barrio es Sants.");
  assert.match(llamados[1].contexto,/Comprobado por buscador/);
  assert.equal(segundoIntento.estado,"completo");
  assert.equal(segundoIntento.tareas[0].problema,"");
});

test("si falla una petición, aún se ejecutan las otras ramas y se conserva la causa", async () => {
  const job = await run(async (accion, datos) => {
    if (accion === "plan") return { tareas: plan };
    if (datos.agente === "buscador") throw new MotorNoDisponible("Ollama no encuentra el modelo local seleccionado.");
    return { entrega: "Hecho " + datos.agente };
  });
  assert.match(job.tareas[0].problema,/no encuentra el modelo/);
  assert.match(job.tareas[0].siguientePaso,/comprueba el modelo/);
  assert.equal(job.tareas[2].entrega,"");
  assert.equal(job.tareas[3].entrega,"Hecho calidad");
});

test("un encargo antiguo sin dependencias declaradas conserva el orden original", async () => {
  const vistas = [];
  const previo = { objetivo, tareas: plan.map(({ agente, encargo })=>({ agente, encargo, entrega: "" })) };
  await run(async (_, datos) => { vistas.push(datos.agente); throw Error("Falta el recurso anterior"); }, previo);
  assert.deepEqual(vistas,["buscador"]);
});

test("cancelar una ejecución no arranca ningún otro agente", async () => {
  const ctrl = new AbortController();
  const vistas = [];
  const job = await run(async (accion, datos) => {
    if (accion === "plan") return { tareas: plan };
    vistas.push(datos.agente);
    ctrl.abort();
    throw new Error("cancelado");
  }, undefined, ctrl.signal);
  assert.deepEqual(vistas,["buscador"]);
  assert.equal(job.tareas[0].problema, undefined);
});
