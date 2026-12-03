import assert from "node:assert/strict";
import { test } from "node:test";
import { ejecutarEncargo, guardarEncargo, leerEncargo, MotorNoDisponible } from "../src/components/oficina/encargos.js";
import { borradorWebLocal } from "../src/lib/oficina/alternativas-locales.js";
import { exportarWeb } from "../src/lib/oficina/editor-web.js";

const objetivo = "haz una web con servicio de resservas para una peluquería";
const sinMotor = async () => { throw new MotorNoDisponible("Ollama no responde"); };
const equipo = new Set(["webs","legal","automatizaciones"]);

async function ejecutar(job, solicitar = sinMotor, signal = new AbortController().signal) {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k,v) => values.set(k,v) };
  await ejecutarEncargo({ id: "prueba", objetivo, estado: "bloqueado", tareas: [], ...job }, {
    solicitar, registrar: item => guardarEncargo(storage, item), actividad: () => {}, agentes: equipo,
    signal, preferencias: () => "",
  });
  return leerEncargo(storage, "prueba");
}

test("sin Ollama desde el principio se guarda una web editable sin inventar reservas", async () => {
  const job = await ejecutar();
  assert.equal(job.estado, "bloqueado");
  assert.deepEqual(job.tareas, []);
  assert.ok(job.borradorLocal.reservas);
  const html = exportarWeb(job.borradorLocal.pagina);
  assert.match(html, /Botón pendiente de enlace: Reservar cita/);
  assert.doesNotMatch(html, /<a[^>]*href="(?!#galeria")|<form/);
});

test("el borrador avanza aunque falle otro agente, y al continuar no se repite Legal", async () => {
  const tareas = [
    { agente:"legal", encargo:"Revisar el encargo", entrega:"Revisión previa" },
    { agente:"automatizaciones", encargo:"Preparar agenda", entrega:"" },
    { agente:"webs", encargo:"Crear borrador web", entrega:"" },
  ];
  const detenido = await ejecutar({ tareas });
  assert.deepEqual(detenido.tareas[0], tareas[0]);
  assert.equal(detenido.tareas[1].problema, "Ollama no responde");
  assert.deepEqual(detenido.tareas[2], tareas[2]);
  assert.equal(detenido.borradorLocal.pagina.titulo, "Tu peluquería");
  const llamados = [];
  const final = await ejecutar(detenido, async (_, datos) => {
    llamados.push(datos.agente);
    return { entrega: "Borrador del especialista" };
  });
  assert.deepEqual(llamados, ["automatizaciones","webs"]);
  assert.deepEqual(final.borradorLocal, detenido.borradorLocal);
});

test("no sustituye una revisión o edición por una página nueva ni oculta errores de acceso", async () => {
  for (const objetivo of ["Revisa la web de mi peluquería","No quiero crear una web con reservas","Quiero saber si la web con reservas funciona"]) {
    assert.equal(borradorWebLocal(objetivo), null);
  }
  const sinAlternativa = await ejecutar({ objetivo: "Revisa la publicidad de la peluquería" });
  assert.match(sinAlternativa.error, /No hay una alternativa local/);
  assert.equal(sinAlternativa.borradorLocal, undefined);
  const restringido = await ejecutar({}, async () => { throw new Error("Acceso no autorizado"); });
  assert.equal(restringido.borradorLocal, undefined);
});

test("no inventa servicios ni añade reservas si se han excluido", () => {
  const borrador = borradorWebLocal("Monta una web para una peluquería sin reservas");
  assert.equal(borrador.reservas, false);
  assert.equal(borrador.pagina.boton, "");
  assert.equal(borrador.pagina.enlace, "");
  assert.match(borrador.pagina.secciones[0].texto, /servicios confirmados/);
});

