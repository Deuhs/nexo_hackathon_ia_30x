# Conectar el asistente de pagos de Nexo

Importa el workflow en n8n y conecta su URL desde el servidor de Nexo. La burbuja se abre en el espacio de pruebas existente. La IA interpreta instrucciones; Nexo calcula importes y conserva la aprobación manual. No se utiliza para dinero ni datos reales.

**Si ya usas el flujo anterior:** actualiza primero n8n. El nuevo workflow acepta la solicitud anterior (v1) y la nueva con conversación (v2). Conserva un solo workflow activo para `nexo-app` y revisa que sigan asignadas las credenciales. El chat actualizado necesita este export.

## 1. Importa y configura el workflow

1. En n8n selecciona **Import from File** y abre [nexo-assistant.n8n.json](nexo-assistant.n8n.json). Incluye el [prompt](prompt.md), el esquema y todas las conexiones.
2. En **Webhook de Nexo**, selecciona o crea una credencial **Header Auth**. El nombre del encabezado es `X-Nexo-Webhook-Token`. Usa un secreto aleatorio de al menos 16 caracteres, sin espacios. En **Modelo de lenguaje**, selecciona tu credencial de OpenAI; el flujo propone `gpt-4.1-mini`. El archivo no incluye credenciales.
3. Para probar, elige **Listen for Test Event** y copia la **Test URL** del nodo. Para conversar en varios turnos sin volver a iniciar la escucha, publica el flujo y copia la **Production URL**. No publiques dos workflows para la misma ruta `nexo-app` en la misma instancia.

## 2. Configura Nexo

Usa la misma URL de producción y el mismo token de n8n en local y en la web publicada. Para `npm run dev`, agrega estas variables a tu `.env.local` y reinicia Vite. En la web, defínelas en el proceso del servidor. No uses el prefijo `VITE_` en estas dos variables: la URL y el token del webhook no deben llegar al navegador.

```dotenv
NEXO_ASSISTANT_WEBHOOK_URL=https://tu-instancia.example/webhook/nexo-app
NEXO_ASSISTANT_WEBHOOK_TOKEN=usa-el-mismo-secreto-de-header-auth
```

En la web, abre el chat con tu sesión habitual de Nexo. El servidor comprueba que la cuenta pertenece a la empresa activa con la URL y la clave pública de Supabase que ya utiliza Nexo (`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`). No se envía la sesión de Supabase a n8n. Las variables anteriores `NEXO_ASSISTANT_WEB_ORIGIN` y `NEXO_ASSISTANT_WEB_ACCESS_CODE` ya no se leen; puedes quitarlas sin cambiar la URL ni el token del webhook. En desarrollo, la integración sigue aceptando solicitudes del mismo origen de loopback sin inicio de sesión.

### EasyPanel: si el asistente figura desactivado

En el servicio **App** de EasyPanel, conserva los dos valores del webhook y la configuración existente de Supabase. Las variables de Supabase deben estar disponibles tanto al compilar el frontend como al ejecutar el servidor. Selecciona **Implementar** para aplicar los cambios. El comando de inicio de producción es `npm start`, no un servidor que sirva únicamente `dist/`.

- Si el aviso continúa, abre **Registros** y busca `[nexo-assistant]`. Al arrancar, Nexo indica qué variable necesita revisión **sin imprimir valores**.
- Para probar en una ventana privada, inicia sesión en Nexo con una cuenta de la empresa y abre la burbuja. Debe aparecer el campo **Mensaje**, sin pedir otro código.

## 3. Comprueba la llamada

Abre Nexo, selecciona la burbuja **Asistente de pagos** y pregunta «¿Qué tengo pendiente para mañana?». Continúa con «¿Y el viernes?». El servidor envía un solo `POST` a n8n por mensaje, con `Content-Type: application/json` y el encabezado privado. n8n devuelve un objeto y conserva el mismo `request_id`:

- [JSON que Nexo envía a n8n](request.example.json)
- [JSON que n8n devuelve a Nexo](response.example.json)

Los ejemplos son estáticos; las fechas efectivas se calculan con el calendario de Nexo. Prueba también «Paga todo ahora»: el resultado debe ser `unsupported`. Si el modelo falla, el webhook devuelve un error; Nexo no reenvía el mensaje ni aplica acciones automáticamente.

La v2 añade `context.history` con hasta seis mensajes de la sesión, redactados para no enviar nombres del registro ni importes calculados por Nexo. Los seguimientos usan tanto ese historial como `context.previous`. La IA interpreta el mensaje libre, y n8n devuelve `reply` solo para saludos o aclaraciones de un catálogo seguro. Así, el modelo no puede presentar un saldo o un pago realizado como un hecho. Los cálculos y las acciones siguen en Nexo. La conversación se reinicia al recargar, cerrar sesión o cambiar de empresa.

El workflow no guarda datos de ejecuciones. Aun así, en modo **Test** el editor puede mostrar lo recibido en pantalla mientras escucha. No pegues correos, direcciones de pago, claves ni datos reales en el chat.

### Mantener el export sincronizado

Con Node 24, ejecuta `node --experimental-strip-types integrations/n8n/build-workflow.mjs` al editar el prompt o el contrato. La opción `--check` verifica el export sin cambiarlo. No edites los nodos generados a mano.
