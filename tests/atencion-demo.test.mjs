import assert from "node:assert/strict";
import test from "node:test";
import { actualizarDemo, citaOcupada, claveDemo, leerDemo, registro } from "../src/lib/oficina/atencion-demo.js";

test("una respuesta editada se guarda localmente y no se simula dos veces", () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k) };
  const draft = actualizarDemo(leerDemo(storage),"precio","borrador","Hola, revisamos el precio.");
  assert.equal(registro(draft,"precio").respuesta,"");
  const next = actualizarDemo(draft,"precio","simular","Hola, revisamos el precio de ese servicio.");
  values.set(claveDemo,JSON.stringify(next));
  assert.deepEqual(leerDemo(storage),next);
  assert.throws(()=>actualizarDemo(next,"precio","simular","Otra"),/ya se ha simulado/);
  assert.throws(()=>actualizarDemo(next,"cambio","simular","  "),/Escribe/);
});

test("la agenda ficticia no duplica una cita ni acepta una franja solapada", () => {
  const demo = {registros:{}};
  const conCita = actualizarDemo(demo,"cita","confirmar");
  assert.equal(actualizarDemo(conCita,"cita","confirmar"),conCita);
  assert.equal(citaOcupada(conCita,"solape"),true);
  assert.throws(()=>actualizarDemo(conCita,"solape","confirmar"),/Franja ocupada/);
  assert.throws(()=>actualizarDemo(conCita,"precio","confirmar"),/no tiene solicitud/);
  assert.equal(registro(conCita,"solape").cita,false);
});
