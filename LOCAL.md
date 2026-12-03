# BizRadar — modo local de prueba (Windows)

Este modo es **personal y solo local**, no un despliegue público. No requiere iniciar sesión en Base44 ni llamar a su IA. Utiliza el diseño y las páginas existentes, búsqueda de fuentes públicas, CRM persistido localmente mediante KV emulado y propuestas por plantilla (no IA). Los datos previos en Base44 no se importan. La auditoría web automática se desactiva en este modo hasta disponer de un escáner seguro para redes domésticas; la manual sigue disponible.

## Arrancar

Node.js 22.12+ (preferible LTS reciente) y Git instalados. En PowerShell, dentro de la copia del proyecto:

```powershell
npm.cmd ci
npm.cmd run dev:local
```

Abre http://127.0.0.1:5173. Para detenerlo, Ctrl+C. No cambies el host, no uses túneles ni publiques esta configuración: el modo de prueba no tiene autenticación multiusuario. La persistencia local está en .wrangler (no subir a GitHub; haz copias con el servidor detenido).

Para actualizar, detén primero el servidor, ejecuta git pull en la rama correspondiente y vuelve a ejecutar npm.cmd ci si cambiaron las dependencias.

## Pruebas y límites

### Oficina de agentes

En el menú local, abre **Oficina de agentes**. Selecciona un puesto para consultar su ficha o ajustar el objetivo, los límites y un ejemplo. Usa **Escribir al coordinador** para enviar un encargo. El coordinador utiliza Ollama en este PC (puerto 11434) y elige un modelo de chat instalado localmente. Puedes fijar el modelo antes de arrancar con `$env:BIZRADAR_OLLAMA_MODEL = 'qwen3:8b'` si lo tienes instalado.

Mantén la oficina abierta durante la ejecución. El historial y las preferencias se guardan en este navegador. Tras cerrar o recargar, abre el encargo y continúa desde el primer paso pendiente. El coordinador distribuye el trabajo y cada especialista recibe las entregas previas. En las tareas creativas compatibles puedes descargar un cartel PNG, un vídeo de texto animado sin audio o una página HTML. El acceso a cuentas de clientes, la consulta de fuentes externas y la publicación de campañas quedan fuera de este motor local.

`npm.cmd run test:local` comprueba el adaptador de datos con un KV simulado, sin instalar librerías externas. Antes de fusionar, verificar instalación, inicio, búsqueda, guardado, recarga/reinicio, CRM, propuestas y auditoría manual en un navegador. El despliegue online necesita autenticación y almacenamiento aislado; no se puede usar el modo local como servidor público.

### Google Calendar: prueba privada en la Oficina

El panel comprueba una agenda y permite crear manualmente un único **tipo de cita ficticia**: 30 minutos, sin personas invitadas, recordatorios ni datos de clientes. No habilita reservas desde el chat ni abre un formulario público.

1. En [Google Calendar](https://calendar.google.com/), crea un calendario secundario privado con el nombre exacto **Biz Radar · Pruebas**. En sus ajustes, copia su identificador de integración (acabado en `@group.calendar.google.com`).
2. En un proyecto de [Google Cloud](https://console.cloud.google.com/), activa [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com). Crea una cuenta de servicio dedicada **sin rol de IAM para el proyecto ni delegación de dominio**. En los ajustes del calendario de pruebas, comparte solo esa agenda con el correo `…@….iam.gserviceaccount.com`, con permiso para **hacer cambios en eventos**, no para gestionar permisos. No compartas tu calendario personal.
3. En la cuenta de servicio, crea una clave JSON y guárdala **fuera de la carpeta de Biz Radar**, en una carpeta privada que no se sincronice. No pegues la clave ni el archivo en un chat o en Git. La política de algunas organizaciones bloquea la creación de claves o compartir con cuentas externas; no desactives esa política.
4. En la carpeta de Biz Radar, crea el archivo local ignorado por Git **.env.biz-local.local** con estos dos ajustes. Sustituye los ejemplos por tus datos. La ruta debe ser absoluta; en Windows puedes escribirla con barras hacia delante.

```dotenv
BIZRADAR_TEST_CALENDAR_ID=identificador@group.calendar.google.com
BIZRADAR_GOOGLE_KEY_FILE="C:/Users/TU_USUARIO/AppData/Local/BizRadarSecrets/calendar.json"
```

5. Reinicia Biz Radar. En **Oficina de agentes → Google Calendar de pruebas**, pulsa **Comprobar acceso**, elige una franja libre y pulsa **Crear cita ficticia**. Comprueba en Google Calendar que aparece una vez. Si reintentas con la **misma fecha y hora**, se comprueba si el evento ya existe antes de intentar crear otro. Si hubo un corte, no cambies de franja sin revisar primero la agenda.
6. Para desconectar, quita el permiso de esa cuenta en la agenda, elimina la clave de la cuenta en Google Cloud, borra la copia local y retira los dos ajustes. Puedes eliminar la cita ficticia desde Google Calendar.

El diagnóstico por sí solo comprueba lectura, no escritura. La exclusión de escrituras simultáneas solo cubre este proceso local; un cambio manual en Google Calendar sigue pudiendo ocurrir después de consultar la disponibilidad. El piloto público con bandeja y reservas de clientes no está habilitado.

Referencias: [cuenta de servicio](https://developers.google.com/identity/protocols/oauth2/service-account?hl=es), [permisos de Calendar](https://developers.google.com/workspace/calendar/api/concepts/sharing).

### Editor web de la Oficina

Abre **Oficina de agentes → Abrir el editor web**. Puedes crear una página desde cero, editarla sin Ollama o pedirle al agente Webs que modifique la que estás viendo. Las entregas HTML del Coordinador también se pueden abrir con **Abrir en el editor web**. Se cargan como propuesta y no reemplazan la página al abrirlas.

La columna de vista previa permite comparar la propuesta con la versión actual. **Aplicar propuesta** guarda una nueva versión; **Descartar propuesta** no cambia la página actual. **Guardar cambios** conserva los cambios manuales. Cada proyecto guarda hasta 12 versiones anteriores, incluidas las versiones recuperadas, y hay hasta 16 páginas por navegador. El botón de contacto mantiene el enlace que has introducido al pedir una revisión de una página existente. El agente no asigna enlaces.

Puedes descargar HTML para llevártelo fuera del proyecto. Los borradores viven en el navegador de Biz Radar, no en GitHub ni en una cuenta online. Descargar no publica. Las páginas no aceptan solicitudes de cita por sí solas: el formulario y el calendario son integraciones aparte.

### Herramientas gratuitas por agente

En **Oficina de agentes → Abrir las herramientas gratuitas**, elige un especialista. Ejecuta la herramienta y revisa el resultado. Si quieres que el agente use esos datos, escribe el encargo y pulsa **Enviar resultado al agente** (requiere Ollama). No se envía al modelo el archivo de imagen original. Estas respuestas rápidas se muestran en el panel; no se guardan automáticamente como un encargo del Coordinador.

- **Buscador y CRM**: búsqueda en las fuentes públicas del Radar y consulta de CRM en solo lectura. El Buscador puede llamar a fuentes externas públicas ya usadas por Biz Radar; no consulta webs individuales ni guarda automáticamente.
- **Comercial, Publicidad y Analista**: presupuesto sencillo, reparto del gasto previsto y cálculo de métricas.
- **Imágenes y Vídeo**: recorte local a PNG y reparto de tiempos de una pieza; las exportaciones creativas desde los encargos siguen disponibles.
- **Automatizaciones y Plataforma**: simulación de solapamiento de citas y diagnóstico de Ollama.
- **Calidad, Interfaz y Webs**: comprobaciones básicas sobre la página activa guardada en el editor.
- **Legal**: checklist preliminar de datos y permisos, sin comprobación jurídica automática.

No se publican webs, crean anuncios, envían mensajes ni cambian fichas o citas desde este panel.

### Probar atención por WhatsApp e Instagram

En **Oficina de agentes → Probar atención por WhatsApp**, elige una consulta ficticia de Salón Demo. **Pedir borrador al agente** usa Ollama en tu PC; también puedes usar la plantilla sin Ollama o escribir a mano. Edita el texto y pulsa **Simular respuesta**. Queda guardada en este navegador, no enviada a una cuenta.

Para comprobar una doble reserva, elige el primer caso y confirma su cita solo en la demo. Después abre la segunda solicitud: se solapa y el botón de confirmación queda bloqueado. Puedes reiniciar la demo sin tocar el CRM, el editor web ni Google Calendar. El panel separado de Calendar requiere autorización de la agenda de pruebas y no está conectado a la bandeja.

No se abre ningún acceso desde Internet. Para probar con mensajes reales más adelante, primero se debe configurar una cuenta y un número de negocio autorizados mediante la [plataforma oficial de WhatsApp Business](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) y probar recepción y revisión manual. No expongas el servidor local de Biz Radar con un túnel.

### Memoria compartida de la Oficina

Dentro de un encargo, el Coordinador asigna los pasos y cada especialista recibe las entregas previas de ese encargo. Para reutilizar un aprendizaje en otros encargos, abre **Memoria compartida** y añade una nota breve. También puedes pulsar **Preparar nota para la memoria** en el texto de una entrega, corregirla o resumirla, y aprobarla. Las entregas no se añaden solas.

En **Memoria que usará este encargo**, elige el cuaderno general o el cuaderno de un negocio. El valor inicial es **Sin memoria**. Solo se leen notas del cuaderno elegido, hasta cinco por ejecución o reanudación, priorizando coincidencias con el objetivo. Otros cuadernos no se mezclan. Las notas no se mandan a herramientas que no forman parte del encargo, ni son accesibles desde la demo de WhatsApp, el generador de webs o el panel de entregas rápidas.

La memoria se guarda en el navegador de Biz Radar. No reentrena el modelo de Ollama. Corrige o quita notas para que la próxima ejecución use su estado nuevo. Los resultados ya guardados no se reescriben. No guardes contraseñas, teléfonos de clientes ni historiales de conversaciones; en el cuaderno general usa aprendizajes sin datos de ningún negocio.


### Fuentes públicas de respaldo sin Ollama

Al crear un encargo, escribe un tema en **Tema público para buscar si falla Ollama**. También puedes usar una línea como `Busca en internet: gestión de citas para peluquerías` o indicar el tema en un encargo pendiente antes de continuar. Si el motor no responde o un especialista deja un bloqueo, la Oficina intenta una búsqueda de solo lectura y guarda hasta cinco enlaces. Las fuentes no completan el encargo: quedan separadas y pasan como referencias, no como hechos verificados, cuando lo reanudas.

Sin instalar nada más consulta la [API de Wikipedia en español](https://www.mediawiki.org/wiki/API:Search). Para buscar en la web general con [SearXNG](https://docs.searxng.org/dev/search_api.html):

1. Abre [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) en el mismo PC, con contenedores Linux y Docker Engine 28 o posterior.
2. En la carpeta de Biz Radar, haz doble clic en **Activar-Buscador.cmd**. También puedes ejecutar `npm.cmd run buscador:activar` en PowerShell. El primer arranque descarga la imagen oficial de SearXNG; no contrata servicios ni instala Docker.
3. Cuando veas «SearXNG conectado», cierra y vuelve a abrir Biz Radar. La Oficina intentará SearXNG antes que Wikipedia. El buscador queda disponible solo en este PC, en `127.0.0.1:8878`. No lo expongas a internet.

Para ver su estado usa `npm.cmd run buscador:estado`. Para pararlo, `npm.cmd run buscador:parar` y reinicia Biz Radar; no se borran los ajustes. Si usas tu propia instancia local, `BIZRADAR_SEARXNG_PORT` en `.env.biz-local.local` prevalece sobre la instalación guiada. Si el buscador local no responde o no encuentra fuentes válidas, la Oficina intenta Wikipedia.

Escribe únicamente un tema que quieras enviar al proveedor de búsqueda. No pegues datos de clientes, contraseñas, contactos ni enlaces internos. Biz Radar no envía automáticamente el encargo completo, el CRM, el cuaderno ni las entregas. No abre enlaces encontrados, no inicia sesión y no envía mensajes.

En **Oficina → Estado de las fuentes → Comprobar fuentes** puedes verificar, por separado, Wikipedia, el servidor de referencia de OpenStreetMap, el censo municipal y SearXNG. El diagnóstico no lee el CRM ni usa datos de tus encargos.


### Fotos y diseño visual en el editor web

En **Oficina → Editor web**, una propuesta nueva de peluquería o su plantilla local incluye portada y galería con imágenes ilustrativas generadas para la demo. No son fotos del negocio. Cambia el diseño de portada o sube tus fotos JPG, PNG o WebP en **Imágenes: portada y galería**. En un borrador anterior, el botón de imágenes de peluquería rellena la portada o galería vacías sin sustituir fotos existentes. Añade una descripción a tus fotos, guarda y prueba la vista móvil. Las fotos se optimizan en el navegador; Ollama no las recibe. El HTML descargado incluye las fotos y se abre sin conexión. Nada se publica ni se activa una agenda: el botón de cita solo funciona al configurar un enlace HTTPS válido.


### Imágenes originales para las webs (ComfyUI local)

Biz Radar puede crear una portada y una imagen de galería antes de pasar el encargo al agente Webs. Es **opcional y local**: no se conecta a servicios de pago, no sube tus datos y no usa Ollama para generar imágenes.

1. Instala [ComfyUI para Windows](https://docs.comfy.org/installation/comfyui_portable_windows) con soporte para tu GPU. Usa solo nodos incluidos, sin extensiones. Arranca ComfyUI en este PC, en su dirección local `127.0.0.1:8188`. No lo expongas en la red.
2. En `ComfyUI/models/checkpoints`, coloca un modelo base **SDXL** en formato `.safetensors` (por ejemplo `sd_xl_base_1.0.safetensors` de la [ficha oficial de SDXL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0)). Conserva el nombre del archivo. Revisa la licencia del modelo para el uso que vayas a darle.
3. Biz Radar busca `sd_xl_base_1.0.safetensors` de forma predeterminada. No hace falta crear un `.env` si usas ese archivo. Solo para otro modelo SDXL, configura `BIZ_RADAR_IMAGE_CHECKPOINT` con el nombre exacto de su archivo en `.env.biz-local.local` y reinicia Biz Radar.
4. Abre **Oficina → Imágenes → Comprobar motor de imágenes**. Puedes generar una foto de prueba del sector que elijas. Después, prueba un encargo nuevo desde **Coordinador** o crea una web desde el editor de **Webs**.

En la entrega, abre la web en el editor para ver y sustituir las imágenes. Las generadas se marcan como ilustrativas; nunca se presentan como fotos reales del negocio. Si prefieres usar tus fotos, escribe «sin imágenes» en el encargo y súbelas luego al editor. Si ComfyUI está apagado o falla, Webs continúa y el encargo indica el motivo. El HTML conserva las imágenes sin necesitar ComfyUI. ComfyUI también deja sus PNG originales en su carpeta de salida.


### Fotos públicas y textos editables

Para una web nueva, Imágenes busca primero fotos ilustrativas en **Wikimedia Commons**. Solo envía un tema genérico del sector, no el nombre del cliente, su ficha ni sus conversaciones. Para elegir otro tema genérico, añade al encargo una línea tipo `Fotos públicas: cerámica artesanal`. Escribe «sin buscar fotos» para usar solo las opciones locales, o «sin imágenes» para empezar sin fotos. Cuando faltan imágenes, el motor local intenta completarlas. Las fotos aportadas por el negocio se pueden subir y sustituir en el editor sin pedir una nueva web.

El borrador y el HTML incluyen enlace al original, autor y licencia (CC BY, CC BY-SA o CC0). Las imágenes de Commons son ilustrativas, no fotos del negocio. Antes de publicar, revisa la ficha original y otros derechos que la licencia pueda no cubrir, como las personas o marcas visibles. En CC BY-SA la imagen adaptada conserva la misma licencia. [Guía de reutilización de Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia). Los títulos, subtítulos, servicios y textos de botones son editables por separado.
