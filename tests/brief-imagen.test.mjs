import test from "node:test";
import assert from "node:assert/strict";
import { briefImagen } from "../src/lib/oficina/brief-imagen.js";

test("una peluquería recibe rasgos del oficio y excluye elementos de cocina", () => {
  const portada = briefImagen("Portada para una peluquería moderna, luz natural, sin texto ni logos", "portada");
  assert.match(portada.prompt, /^Hair salon interior.*salon mirrors.*styling chairs.*hair-washing basins/);
  assert.match(portada.evitar, /kitchen.*oven.*stove/);
  assert.match(portada.prompt, /luz natural/);
});
test("la galería ilustra el servicio pedido sin cambiar el sector de la portada", () => {
  const encargo = "Crea una web para una peluquería que también hace manicura.\nFotos públicas: cocina";
  assert.match(briefImagen(encargo, "portada").prompt, /^Hair salon interior/);
  const galeria = briefImagen(encargo, "galeria");
  assert.match(galeria.prompt, /^Manicure table detail/);
  assert.doesNotMatch(galeria.prompt, /Fotos públicas|cocina/);
  assert.match(briefImagen("Peluquería sin manicura", "galeria").prompt, /^Hairdressing scissors/);
});
test("varios sectores reciben instrucciones distintas y los desconocidos conservan el encargo al principio", () => {
  assert.match(briefImagen("cafetería", "portada").prompt, /^Neighborhood coffee shop.*espresso machine/);
  assert.match(briefImagen("pizzería", "portada").prompt, /stone pizza oven/);
  assert.match(briefImagen("taller mecánico", "galeria").prompt, /^Mechanic tools/);
  assert.match(briefImagen("dentista", "portada").prompt, /dental chair/);
  assert.match(briefImagen("Crea una web para un taller de violines, madera y luz suave", "portada").prompt, /^un taller de violines, madera y luz suave/);
});
