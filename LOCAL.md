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
