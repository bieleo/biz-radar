# Encargo del Coordinador · Citas de peluquería con Google Calendar

**Objetivo.** Una peluquería recibe solicitudes desde un formulario. La persona responsable elige cuáles confirmar y Biz Radar crea una única cita en el calendario de prueba. El piloto cubre un salón, un calendario y una cita simultánea. Se usa la zona Europe/Madrid. Trabajar con datos ficticios hasta superar la aceptación.

**Estado.** Encargo preparado y revisión estática inicial completada. Quedan pendientes la implementación, la configuración del entorno y las pruebas. El propietario del calendario crea la agenda de prueba y configura las credenciales por el canal de secretos antes de la primera conexión.

## 1. Plataforma y Calidad · Entorno y condiciones de apertura

Usar un despliegue Base44 de pruebas aislado para validar la conexión y los permisos. Reservar el modo local con Ollama para desarrollo con calendario simulado. La confirmación es una operación de servidor que exige una decisión humana y reglas comprobables.

| Comprobación inicial | Observación en el proyecto | Acción antes de abrir el piloto |
| --- | --- | --- |
| Acceso de red en `fetchSite` | `src/lib/server/ssrf.server.js` permite seguir redirecciones antes de validar el destino final. La comprobación de robots también sigue redirecciones. En la lectura del código no se identificó un control sobre la dirección efectiva de conexión. | Aislar o desactivar esa función en el despliegue piloto hasta verificar las protecciones. El conector de Calendar solo usa destinos oficiales fijos. |
| Registro y administración | Existe la ruta `/register`. La política efectiva del proveedor está pendiente de verificar. `requireUser` acredita sesión. | Verificar la política de altas del despliegue y restringir la bandeja, el registro y las decisiones al responsable del salón, con autorización en servidor. Enviar una solicitud pública no crea una cuenta. |
| Persistencia y abuso | La revisión del SDK no acredita una transacción que cubra exclusión de franjas, reserva y registro. Las variables y bindings de Wrangler del proyecto no se publican automáticamente en Base44. | Plataforma debe demostrar unicidad, exclusión y límite de frecuencia compartido entre instancias. Mantener el formulario cerrado hasta verificar el mecanismo. |

## 2. Plataforma · Contrato de la reserva

- **Datos.** Guardar identificador opaco de solicitud, clave de idempotencia estable, salón, nombre mínimo para la atención, contacto si se necesita, inicio y fin con zona, estado, versión, `eventId` y fechas. Validar duración, horario y datos en servidor. Rechazar horas locales ambiguas o inexistentes. La agenda y el salón se fijan en servidor.
- **Entrada pública.** Aceptar únicamente nuevos datos de solicitud. Aplicar límite de frecuencia en servidor con contador compartido, devolver 429 al superarlo y validar tamaño y campos. Responder con referencia y estado pendiente. Repetir una clave con el mismo contenido recupera la misma solicitud; reutilizarla con datos incompatibles devuelve conflicto. La ruta pública carece de acceso de lectura a la bandeja, al registro y a las credenciales.
- **Decisiones.** La persona responsable puede confirmar o rechazar. Reservar en almacenamiento duradero el derecho a procesar esa solicitud y serializar por calendario las confirmaciones que puedan solaparse. Una confirmación en curso o de resultado incierto se reconcilia antes de permitir otra decisión incompatible.
- **Idempotencia en Google.** Antes de comprobar disponibilidad o insertar, buscar con `privateExtendedProperty=bizRadarSolicitud=<clave>`. Usar también un identificador de evento estable compatible con Calendar, derivado del identificador opaco del salón y de la solicitud. Al insertar, escribir `extendedProperties.private.bizRadarSolicitud`. Si ya existe, comprobar calendario, clave, vigencia y franja y reutilizar el `eventId`. Una coincidencia ambigua o incompatible exige revisión.
- **Disponibilidad.** Consultar `freebusy` para el intervalo inmediatamente antes de insertar. Una ocupación pasa la solicitud a conflicto. Si falta información o Google comunica un error para ese calendario, mantenerla pendiente. Una consulta libre no bloquea la agenda frente a cambios manuales entre la consulta y la inserción. Conciliar las discrepancias con la persona responsable.
- **Fallos.** Tras un corte o una respuesta de inserción incierta, conservar la clave y reconciliar antes de repetir. Marcar confirmada al persistir el `eventId` verificado. Un error de permisos conserva la solicitud pendiente y genera una entrada de registro con una acción concreta. Evitar reintentos automáticos continuos mientras falte acceso.
- **Trazabilidad.** Registrar referencia, hora, acción, transición, responsable o proceso y resultado saneado. Separar los datos de contacto del registro técnico. Publicar, contactar a clientes y enviar recordatorios quedan para encargos independientes.

### Acceso al calendario

Para el piloto, usar una cuenta de servicio dedicada, compartir solo el calendario de prueba con permiso para modificar eventos y prescindir de delegación de dominio. El identificador de calendario y el material de cuenta de servicio se configuran mediante `base44 secrets set`, con los nombres propuestos `GOOGLE_CALENDAR_ID` y `GOOGLE_SERVICE_ACCOUNT_JSON`. El servidor los lee mediante `secrets.get`. Las claves quedan fuera de chats, Git, clientes web y registros. Si se usa OAuth, verificar conjuntamente los permisos del token y los calendarios accesibles por esa identidad. El propietario del negocio conserva la capacidad de revocar el acceso.

## 3. Interfaz · Qué ve cada persona

El formulario muestra «Solicitud recibida · pendiente de confirmación» con una referencia. La bandeja privada muestra las franjas en hora de Barcelona y las acciones permitidas para cada estado. Un conflicto permite revisar la agenda, proponer otra franja o rechazar. Una pérdida de acceso muestra «Pendiente · restaurar acceso y reintentar». La vista de registro permite seguir una solicitud por su referencia después de recargar la página.

## 4. Calidad · Seis pruebas de aceptación

| Prueba con datos ficticios | Resultado que debe quedar demostrado |
| --- | --- |
| 1. Solicitud y confirmación de una franja libre | Al solicitar no aparece una cita. Tras confirmar existe exactamente un evento con la clave privada y la reserva guarda su `eventId`. |
| 2. Doble envío y doble confirmación simultánea | Una solicitud lógica y un evento; las respuestas repetidas remiten a la misma referencia. |
| 3. Corte después de insertar en Google, antes de guardar localmente | Tras reiniciar y reintentar se recupera el evento existente, se guarda su identificador y queda una única cita. |
| 4. Franja ocupada y solicitudes solapadas | Una cita previa provoca conflicto; dos confirmaciones simultáneas desde Biz Radar no producen dos citas solapadas. Un error de disponibilidad nunca cuenta como franja libre. |
| 5. Rechazo humano | La solicitud queda rechazada, aparece la decisión en el registro y el calendario permanece sin evento para esa solicitud. |
| 6. Revocación y recuperación | Retirar el acceso real a la agenda de prueba. La solicitud sigue pendiente con error comprensible. Restaurar el acceso y reintentar produce una sola cita. |

Conservar evidencias por referencia de solicitud y evento. Distinguir resultados con simulador de observaciones en Google. En particular, la prueba 6 exige retirar y restaurar el permiso en la agenda de prueba.

## 5. Asesor comercial · Borrador de página del servicio

**Solicitudes de cita para tu peluquería, conectadas a Google Calendar**

Tus clientes eligen una franja en un formulario y tu equipo recibe la solicitud en una bandeja. Cuando la confirmas, el sistema comprueba la disponibilidad y añade la cita al calendario. Si la franja está ocupada, puedes revisar la solicitud antes de responder.

**Instalación: 790 €. Cuota: 99 €/mes.** Alcance propuesto: un salón, un formulario y un calendario. Antes de publicar, concretar con el negocio la duración de los servicios, las condiciones de soporte y el tratamiento de impuestos. Borrador interno hasta validar el piloto. Sin envío comercial.

## Referencias técnicas

- [Google Calendar · Propiedades extendidas y búsqueda](https://developers.google.com/workspace/calendar/api/guides/extended-properties)
- [Google Calendar · Inserción de eventos e identificadores](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)
- [Google Calendar · Consulta de disponibilidad y errores por calendario](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query)
