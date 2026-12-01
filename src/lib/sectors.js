export const BENEFITS = [
  {
    title: "Más clientes cada mes",
    text: "Una web clara y un sistema de citas que funciona solo convierte visitas en reservas, también fuera del horario comercial.",
  },
  {
    title: "Atención 24/7 sin contratar a nadie",
    text: "Un asistente responde dudas frecuentes, recoge datos y avisa al equipo cuando hace falta una persona.",
  },
  {
    title: "Ninguna llamada perdida",
    text: "Cada consulta que llega por WhatsApp, web o teléfono queda registrada y con respuesta automática inmediata.",
  },
  {
    title: "Menos horas en tareas repetitivas",
    text: "Recordatorios de cita, confirmaciones y seguimientos se automatizan: el equipo dedica el tiempo a atender.",
  },
  {
    title: "Imagen profesional y coherente",
    text: "Web rápida, con buen aspecto en el móvil y con la información de contacto siempre a mano.",
  },
  {
    title: "Decisiones con datos",
    text: "Sabes cuántas consultas llegan, de dónde vienen y cuántas acaban en cita o venta.",
  },
];

export const SECTORS = [
  {
    value: "dentistas",
    label: "Dentistas",
    osm: [["amenity", "dentist"], ["healthcare", "dentist"]],
    focus: "captación de pacientes y gestión de citas",
    setup: 1450,
    monthly: 190,
    recommendations: [
      "Reserva de cita online con recordatorios automáticos por WhatsApp para reducir las ausencias.",
      "Asistente que responde dudas de tratamientos, precios orientativos y horarios antes de la primera visita.",
      "Formulario de primera visita que llega ya cumplimentado a recepción.",
    ],
  },
  {
    value: "inmobiliarias",
    label: "Inmobiliarias",
    osm: [["office", "estate_agent"]],
    census: { group: "Activitats immobiliàries" },
    focus: "captación de propietarios y filtrado de leads",
    setup: 1250,
    monthly: 165,
    recommendations: [
      "Formulario de valoración de vivienda con respuesta automática y aviso al agente.",
      "Ficha web de cada inmueble generada desde una hoja de cálculo, sin trabajo manual.",
      "Asistente que cualifica al interesado antes de pasar la llamada al comercial.",
    ],
  },
  {
    value: "talleres",
    label: "Talleres",
    osm: [["shop", "car_repair"]],
    focus: "presupuestos rápidos y seguimiento de reparaciones",
    setup: 980,
    monthly: 129,
    recommendations: [
      "Presupuesto orientativo automático a partir de la matrícula y el tipo de servicio.",
      "Avisos de estado de la reparación por WhatsApp, sin llamadas entrantes.",
      "Recordatorio de mantenimiento e ITV a los clientes de los últimos dos años.",
    ],
  },
  {
    value: "estetica",
    label: "Estética",
    osm: [["shop", "beauty"], ["leisure", "spa"]],
    census: { activity: "Centres d'estètica" },
    focus: "reservas y fidelización",
    setup: 1100,
    monthly: 149,
    recommendations: [
      "Reservas online integradas con el calendario del centro y confirmación automática.",
      "Recordatorio de la siguiente sesión según el tratamiento realizado.",
      "Asistente de dudas sobre servicios y precios que deriva a reserva.",
    ],
  },
  {
    value: "restaurantes",
    label: "Restaurantes",
    osm: [["amenity", "restaurant"]],
    census: { activity: "Restaurants" },
    focus: "reservas y pedidos",
    setup: 890,
    monthly: 119,
    recommendations: [
      "Reservas por web y WhatsApp con confirmación automática y control de mesas.",
      "Menú y alérgenos siempre actualizados desde un único panel.",
      "Respuestas automáticas a las preguntas más repetidas antes de abrir.",
    ],
  },
  {
    value: "peluquerias",
    label: "Peluquerías",
    osm: [["shop", "hairdresser"]],
    census: { activity: "Perruqueries" },
    focus: "agenda llena y clientes que vuelven",
    setup: 790,
    monthly: 99,
    recommendations: [
      "Agenda online con recordatorio 24 h antes para bajar las ausencias.",
      "Automatización de la reactivación de clientes que no vuelven en 8 semanas.",
      "Asistente que informa de servicios, precios y disponibilidad real.",
    ],
  },
  {
    value: "gimnasios",
    label: "Gimnasios",
    osm: [["leisure", "fitness_centre"]],
    census: { activity: "Gimnàs /fitnes" },
    focus: "altas y retención de socios",
    setup: 1250,
    monthly: 169,
    recommendations: [
      "Alta de socio online con clase de prueba y seguimiento automático.",
      "Detección temprana de socios inactivos con mensaje personalizado.",
      "Asistente de horarios, tarifas y reserva de clases colectivas.",
    ],
  },
  {
    value: "academias",
    label: "Academias",
    osm: [["amenity", "language_school"], ["office", "educational_institution"], ["amenity", "music_school"]],
    focus: "matrículas y comunicación con familias",
    setup: 1150,
    monthly: 149,
    recommendations: [
      "Matrícula online con prueba de nivel automática y pago de reserva.",
      "Comunicación automatizada con familias: avisos, asistencia y progreso.",
      "Asistente que responde dudas de cursos, horarios y precios.",
    ],
  },
  {
    value: "autoescuelas",
    label: "Autoescuelas",
    osm: [["amenity", "driving_school"]],
    focus: "matrículas y gestión de prácticas",
    setup: 1100,
    monthly: 139,
    recommendations: [
      "Matrícula online y reserva de prácticas con el calendario del profesor.",
      "Recordatorios de clase y avisos de examen por WhatsApp.",
      "Asistente de dudas sobre tasas, temario y plazos.",
    ],
  },
  {
    value: "administradores",
    label: "Administradores de fincas",
    osm: [["office", "property_management"], ["name~administrad", "true"]],
    focus: "atención a comunidades y gestión de incidencias",
    setup: 1650,
    monthly: 210,
    recommendations: [
      "Canal de incidencias por web y WhatsApp con trazabilidad y estado.",
      "Resúmenes automáticos de incidencias por comunidad cada semana.",
      "Asistente que responde a los vecinos con la información de su comunidad.",
    ],
  },
];

export function sectorByValue(value) {
  return SECTORS.find((s) => s.value === value) || null;
}

export function sectorLabel(value) {
  return sectorByValue(value)?.label || value || "Sin sector";
}

// Sectores que el censo municipal distingue con precisión.
export function hasCensus(value) {
  return Boolean(sectorByValue(value)?.census);
}