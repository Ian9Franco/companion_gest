# Drive en Companion

**Go-live en producción:** checklist, carpeta raíz `companion` (`pontornoian@gmail.com`) y estado de Vercel → [DRIVE-GO-LIVE.md](./DRIVE-GO-LIVE.md).

**Velocidad e interacción en la app** (tokens, cuellos de botella, plan de mejoras): [DRIVE-GUIA-INTERACCION.md](./DRIVE-GUIA-INTERACCION.md).

## Alcance y privacidad

Cada miembro puede conectar varias cuentas Gmail. Una misma cuenta Google solo se vincula con un titular de Companion. El dueño conecta la cuenta y el resto entra con su sesión habitual. La autorización limitada `drive.file` permite usar elementos creados por la app y elementos elegidos con el selector. La app administra un índice propio. Los archivos ya existentes, incluso dentro de una carpeta seleccionada, no se publican automáticamente.

La raíz configurada en el servidor contiene dos carpetas distintas administradas por la aplicación. Las carpetas con el mismo nombre que se hayan creado a mano quedan intactas. La operación inicial requiere que el titular tenga acceso aprobado a Fanger y Palo Alto. Se habilitan lectura, descarga, carga y organización para los miembros aprobados de cada equipo dentro de su propia carpeta. El propietario puede restringir esto desde Permisos. Los nuevos espacios personales arrancan privados.

El equipo recibe identificadores internos. No recibe el enlace raíz, enlaces de descarga de Google ni credenciales del titular. El propietario sí conoce la ubicación en su propio Drive. El selector oficial recibe brevemente un token de esa cuenta en el navegador de su titular. Las claves de renovación y las sesiones de carga se cifran en el servidor mediante AES-256-GCM.

**En Google Drive, configurá la raíz como Restringido, con el propietario como único usuario.** Revisá también la carpeta superior y cualquier acceso heredado. Si el propietario comparte una carpeta o archivo directamente desde Google, esos permisos funcionan fuera de Companion. El servidor rechaza operar con la raíz si detecta permisos adicionales. No se pueden retirar copias ya descargadas.

## Preparar el despliegue

1. En Google Cloud creá un proyecto exclusivo para Companion Drive. Habilitá Google Drive API y Google Picker API en ese mismo proyecto.
2. En Google Auth Platform, completá Branding con nombre, correo de soporte y contacto. Elegí público externo. En modo de pruebas agregá los Gmail que van a conectar cuentas. Un miembro que solo usa un espacio compartido en Companion no necesita autorizar a Google.
3. En Data Access agregá únicamente `https://www.googleapis.com/auth/drive.file`. No agregues el alcance completo de Drive.
4. En Clients creá un cliente OAuth de tipo Aplicación web. Usá el dominio real de la app. El ejemplo del repositorio usa estos orígenes y retornos.

| Entorno | Origen JavaScript | Redirección autorizada |
| --- | --- | --- |
| Producción | `https://companion-gest-two.vercel.app` | `https://companion-gest-two.vercel.app/api/drive` |
| Local | `http://localhost:3000` | `http://localhost:3000/api/drive` |

5. En APIs y servicios → Credenciales generá una clave de API para Google Picker. Restringila a Google Picker API y a sitios web autorizados, por ejemplo `https://companion-gest-two.vercel.app/*` y `http://localhost:3000/*`. La clave de Picker llega al navegador del propietario. El secreto del cliente OAuth jamás debe llegar al navegador.
6. En Supabase SQL Editor ejecutá una vez `supabase/migrations/20261216190000_drive_spaces.sql` y luego `supabase/migrations/20261216200000_task_drive_refs.sql` sobre el proyecto que ya tenga las migraciones previas de Companion. Si usás el flujo de migraciones de Supabase aplicala por ese medio una sola vez. No habilites acceso directo de usuarios a esas tablas.
7. En Vercel → proyecto → Settings → Environment Variables completá las variables indicadas abajo y hacé un despliegue del código actualizado. Para desarrollar localmente usá `frontend/.env.local` y reiniciá Next.js. Usá una base y un proyecto OAuth separados para pruebas si es posible.

| Variable | Valor |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Origen exacto de esta instalación sin barra final. Debe coincidir con el dominio abierto por el usuario. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Configuración normal del proyecto Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio de Supabase. Solo servidor. |
| `DRIVE_CLIENT_ID` | ID de cliente web, incluido el sufijo de Google. |
| `DRIVE_CLIENT_SECRET` | Secreto de ese cliente. Solo servidor. |
| `DRIVE_PICKER_API_KEY` | Clave restringida del paso 5. |
| `DRIVE_TEAM_ROOT_ID` | ID de la carpeta raíz del titular (producción: carpeta `companion` — ver [DRIVE-GO-LIVE.md](./DRIVE-GO-LIVE.md)). Solo servidor. |
| `DRIVE_ENCRYPTION_KEY` | 32 bytes aleatorios en Base64. Ya generado localmente. Conservar de forma segura. |

Los entornos que usen la misma base de datos deben usar el mismo cliente OAuth y la misma clave de cifrado. Cambiar la clave sin migrar los secretos obliga a reconectar las cuentas. Nunca publiques los valores en el repositorio ni los pegues en chats.

## Primera vinculación

1. Ingresá como titular a Fanger o Palo Alto. Abrí Equipo → Archivos → Conexiones → Conectar Google Drive.
2. Elegí la cuenta propietaria de la raíz y aceptá el permiso. Al volver, junto a esa cuenta pulsá Vincular raíz de equipos y seleccioná exactamente la carpeta acordada en Google Picker.
3. Confirmá la creación. Dentro de la raíz aparecerán Fanger y Palo Alto. La app solo presenta el espacio del flavor activo. No muevas estas carpetas manualmente en Drive.
4. Si querés limitar el acceso, abrí el espacio y pulsá el icono de personas. Elegí Solo titular, Miembros elegidos o Todo el equipo. Solo listado permite ver nombres y tamaños. Ver y descargar permite obtener contenido. Editar y organizar permite subir, crear y mover. Administrar accesos también permite cambiar la audiencia.
5. Para otros Gmail usá Conectar Google Drive y Espacio privado. Se crea en Companion Gest / equipo / nombre. También podés usar Importar copia para archivos descargables elegidos por su titular. Para documentos nativos de Google, exportá primero una copia. La importación consume almacenamiento, no sincroniza cambios posteriores.
6. Verificá con dos usuarios de prueba de equipos distintos. Subí un archivo inocuo en cada uno. Comprobá que cada miembro vea solo el de su equipo y que el panel de permisos de Google muestre únicamente al titular.

## Uso y mantenimiento

- Consultar uso total incluye la cuenta Google completa. Ajustar límite se aplica a la pareja cuenta y flavor. Se mide el tamaño registrado de subidas y copias, incluyendo reservas incompletas durante una hora. No refleja ediciones externas, revisiones ni la papelera. El medidor avisa desde el 85 %.
- Las subidas pasan por el servidor en bloques de 2 MiB. Una carga debe terminar en una hora. No cierres la pestaña durante el proceso. Una carpeta local se sube desde el selector de carpetas. Los archivos vacíos y directorios vacíos no se importan. La descarga actual arma un archivo en memoria, por lo que conviene probar el tamaño habitual del equipo antes de migrar archivos grandes.
- Favoritos y Recientes guardan únicamente referencias a espacios en este navegador. El historial administrativo muestra los últimos 100 movimientos registrados de cada espacio. Una desconexión afecta a todos los equipos del titular para esa cuenta, conserva datos y archivos y vuelve privados los espacios. Al reconectar, revisá los permisos y volvé a compartir explícitamente.
- En modo Testing de Google los permisos de renovación de Drive vencen a los siete días. Para uso continuo pasá la app a producción en Audience y completá los requisitos que indique Google. Hacé una nueva conexión después del cambio.
- Si ves redirect_uri_mismatch revisá dominio, puerto, protocolo y ruta exacta. Si el selector falla revisá proyecto de la clave, restricciones de origen y Picker API. Si se bloquea la carpeta, comprobá el propietario, ubicación y permisos heredados antes de reintentar.
- Documentación de Google sobre [permisos](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [OAuth web](https://developers.google.com/identity/protocols/oauth2/web-server), [caducidad](https://developers.google.com/identity/protocols/oauth2#expiration) y [Picker](https://developers.google.com/workspace/drive/picker/guides/overview).

## Adjuntos en tareas y publicaciones

En una tarea abierta, una entrada de Agenda, Semana o Mes, o el formulario de alta, usá Drive → Vincular. Elegí un espacio y navegá por las carpetas. Podés marcar varios archivos, vincular la carpeta actual o mezclar elementos de distintos espacios. Pulsá Listo y guardá el formulario o borrador si corresponde.

La tarea solo guarda referencias internas. Cada apertura comprueba los permisos actuales y resuelve la ruta de nuevo. Vincular un archivo no otorga permisos adicionales. Desvincularlo conserva el original en Drive.
