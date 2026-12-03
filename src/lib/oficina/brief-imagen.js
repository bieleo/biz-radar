const perfiles = [
  ["barberia", /\b(?:barberias?|barbershop)\b/, "Men's barbershop, traditional barber chairs and workstation mirrors", "Barber clippers, comb and shaving brush on a barber station", "kitchen, restaurant, salon sinks for dishes, ovens"],
  ["peluqueria", /\b(?:peluquerias?|salon capilar|hair salon|hairdressers?|perruqueria)\b/, "Hair salon interior, tall salon mirrors, hydraulic styling chairs, hair-washing basins and hair dryers", "Hairdressing scissors, comb and blow-dryer on a salon workstation beside a styling chair", "kitchen, cooking, chef, oven, stove, refrigerator, dining table"],
  ["manicura", /\b(?:manicuras?|pedicuras?|nail salons?|estudio de unas|salon de belleza|centre d.estetica)\b/, "Nail salon and beauty studio, manicure table, nail polish display, technician chairs", "Manicure table detail with nail polish bottles, file and nail lamp", "kitchen, cookware, food, dining room, hair washing basins"],
  ["pizzeria", /\bpizzerias?\b/, "Pizzeria, stone pizza oven, wood pizza peel and freshly baked artisan pizzas", "Fresh artisan pizza with blistered crust on a pizza board", "hair salon, manicure table, ice cream parlor"],
  ["cafeteria", /\b(?:cafeterias?|coffee shops?|cafeteries)\b/, "Neighborhood coffee shop, espresso machine, coffee counter and ceramic cups", "Espresso pouring into a ceramic cup on a barista workstation", "hair salon, hydraulic styling chair, professional medical room"],
  ["panaderia", /\b(?:panaderias?|pastelerias?|forn de pa|bakeries|bakery)\b/, "Artisan bakery shop, shelves with loaves and a baked goods counter", "Fresh bakery products and pastries on a bakery display", "hair salon, office, supermarket aisle"],
  ["restaurante", /\b(?:restaurantes?|restaurants?)\b/, "Restaurant dining room, professionally set tables and dining chairs", "Restaurant table setting and a freshly plated dish", "hairdresser chairs, nail salon, office"],
  ["floristeria", /\b(?:floristerias?|florist)\b/, "Flower shop, vases, stems, bouquets and an arrangement workbench", "Fresh flowers, florist shears and a bouquet in progress", "restaurant, kitchen counter, household appliances"],
  ["gimnasio", /\b(?:gimnasios?|gimnas|gym|centro deportivo)\b/, "Fitness gym, squat rack, rubber flooring, weight benches and dumbbells", "Exercise equipment and weights on rubber gym flooring", "restaurant, domestic living room, hair salon"],
  ["yoga", /\byoga\b/, "Calm yoga studio with exercise mats, yoga blocks and a clear practice floor", "Rolled yoga mat, blocks and soft studio light", "restaurant, kitchen, gym machines"],
  ["dentista", /\b(?:dentistas?|clinica dental|odontologia|dentist)\b/, "Modern dental practice treatment room, dental chair and articulated examination lamp", "Clean dental instruments on a dental workstation without patients", "surgery scene, injury, kitchen, salon chair"],
  ["taller", /\b(?:taller mecanico|taller de coches|auto repair shop)\b/, "Automotive repair garage, car lift, mechanic tool chest and workshop equipment", "Mechanic tools beside a vehicle wheel in an automobile workshop", "kitchen, beauty salon, dining room"],
  ["inmobiliaria", /\b(?:inmobiliarias?|immobiliaries|real estate agency)\b/, "Real estate agency office, property presentation workspace and architectural sample materials", "Real estate presentation with a floor plan, keys and a small property model", "restaurant, industrial workshop"],
  ["veterinaria", /\b(?:veterinari[ao]s?|clinica veterinaria|veterinary clinic)\b/, "Veterinary clinic, pet examination table and veterinary supplies", "Veterinary examination tools prepared for a routine animal checkup", "restaurant, hair salon, human hospital surgery"],
];
const temas = perfiles.findIndex(([id]) => id === "manicura");
const sinRelleno = texto => String(texto ?? "").split(/\r?\n/)
  .filter(l => !/^\s*(?:fotos p[úu]blicas|busca en internet)\s*:/iu.test(l)).join(" ")
  .replace(/\s+/gu, " ").trim();

export function briefImagen(descripcion, formato) {
  const visual = sinRelleno(descripcion);
  const foco = visual.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const directo = perfiles.map(perfil => [perfil, foco.search(perfil[1])])
    .filter(([, pos]) => pos >= 0).sort((a, b) => a[1] - b[1])[0]?.[0];
  const manicura = perfiles[temas];
  const pideManicura = directo?.[0] === "peluqueria" && formato === "galeria" &&
    /\b(?:manicuras?|pedicuras?)\b/.test(foco) && !/\bsin\s+(?:manicura|pedicura)\b/.test(foco);
  const perfil = pideManicura ? manicura : directo;
  const esPortada = formato === "portada";
  const escena = perfil ? perfil[esPortada ? 2 : 3] : visual.replace(/^(?:(?:crea(?:me)?|haz(?:me)?|disena(?:me)?|diseña(?:me)?|genera(?:me)?|prepara|quiero|necesito)\s+)?(?:(?:una?\s+)?(?:página web|pagina web|web|landing|portada|foto|imagen)\s+(?:para|de)\s+)/iu, "").slice(0, 360);
  const composicion = esPortada ? "wide landscape website hero, clear subject" : "close-up of the requested service, product or tools";
  const detalle = perfil ? ". Requested details (keep the same business category): " + visual.slice(0, 500) : "";
  return {
    prompt: escena + ", " + composicion + ", natural editorial photography, fictional illustrative scene" + detalle,
    evitar: perfil?.[4] ?? "",
  };
}
