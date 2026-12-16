# MVP de tareas offline y sincronización bidireccional

> **Nota de estado (especificación fundacional):** Este documento describe el diseño original pensado para una arquitectura *offline-first* con Tauri + SQLite y Dexie/IndexedDB. La aplicación actual en producción opera como **Web App / PWA conectada a Supabase** con caché *stale-while-revalidate* (`localStorage`) y Realtime. Para la arquitectura vigente, ver [ARQUITECTURA-UI-Y-MODULOS.md](./ARQUITECTURA-UI-Y-MODULOS.md) y [ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md](./ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md).

## Objetivo y alcance

Una app de escritorio para Windows y una web móvil para gestionar tareas por cliente. En ambos dispositivos se puede crear, editar, completar y eliminar una tarea sin conexión. Los cambios sobreviven al cierre de la app, se suben a Supabase al recuperar conexión y aparecen en el otro dispositivo en su siguiente sincronización.

El MVP usa una cuenta por espacio de trabajo, con varios clientes por espacio. Incluye datos básicos de clientes y tareas, estado de sincronización y resolución manual de conflictos. Los informes, las animaciones y la ventana personalizada quedan para una etapa posterior.

## Stack y estructura

| Capa | Elección |
| --- | --- |
| Escritorio | Next.js App Router y TypeScript, con `output: 'export'`. Tauri 2 empaqueta el directorio `out/`. Rust y `sqlx` gestionan SQLite y sus transacciones. |
| Web móvil | Next.js como PWA, con un service worker que guarda la interfaz y Dexie sobre IndexedDB para datos y cambios pendientes. |
| Interfaz | React y CSS. Componentes y validaciones compartidos, con una vista móvil **Hoy** y un listado de tareas por cliente en escritorio. |
| Nube | Supabase Postgres, Supabase Auth y `@supabase/supabase-js`. RPC SQL para subir y descargar cambios. |
| Repositorio | `apps/desktop`, `apps/web`, `packages/domain`, `packages/ui`, `packages/sync` y `supabase/migrations`. Adaptar los nombres a las convenciones existentes. |

Los componentes usan un repositorio local. El motor TypeScript de sincronización trabaja con `LocalSyncStore` y `SyncTransport`, con un adaptador SQLite en escritorio y otro IndexedDB en la web. Empaquetar los recursos que necesite la interfaz de escritorio. En la PWA, precargar la interfaz de las rutas offline y mantener los datos de la cuenta en IndexedDB, fuera de la caché de respuestas del service worker.

## Modelo de datos

| Registro | Campos y reglas |
| --- | --- |
| `workspaces` | `id` y `owner_id`. El servidor inicializa el espacio de la cuenta de forma idempotente. Cada espacio tiene una fila con su contador de cambios. |
| `clients` | UUID generado en el dispositivo, `workspace_id`, nombre, `version` del servidor y `deleted_at`. Para el MVP alcanza con crear y listar clientes. |
| `tasks` | UUID generado en el dispositivo, `workspace_id`, `client_id`, título, descripción, estado, fecha de vencimiento, `version` y `deleted_at`. Validar que la tarea y el cliente pertenezcan al mismo espacio. Si el vencimiento es solo un día, usar `YYYY-MM-DD` y Postgres `date`. |
| `sync_outbox` local | `mutation_id` UUID, entidad, ID, operación, `base_version`, contenido y estado. Persistir el cambio visible y el trabajo pendiente en la misma transacción local. |
| Estado local | Última versión confirmada por entidad, borrador pendiente y cursor por cuenta y espacio. El estado visible incorpora los borradores. |
| `sync_changes` remoto | Clave `(workspace_id, cursor)`, entidad, ID, versión y estado canónico de la fila, incluida la marca de baja. |
| `sync_receipts` remoto | Clave `(workspace_id, mutation_id)`, contenido original o su huella canónica y resultado, para reconocer reintentos. |

La versión detecta ediciones simultáneas sobre un registro. El cursor ordena el historial de todo el espacio. Si se usa `bigint`, cruzar las fronteras JSON con texto decimal y hacer las comparaciones numéricamente.

## Subida con `push_mutation`

1. Verificar en Postgres `auth.uid()` y que sea propietario del espacio. Validar operación, campos editables y relaciones. Para crear, `base_version` es `null`. Para editar o eliminar, debe coincidir con la versión remota actual.
2. Bloquear la fila del contador del espacio con `FOR UPDATE`. Buscar el recibo después de obtener el bloqueo. Si existe y coincide el contenido, devolver el resultado guardado. Rechazar un `mutation_id` reutilizado con otro contenido.
3. Ante una versión distinta, devolver un conflicto con el registro remoto, incluida una eventual baja. Si es válida, aplicar el cambio, incrementar versión y cursor y guardar el evento y el recibo en una sola transacción. Las escrituras sincronizables pasan por este flujo. El bloqueo dura hasta el commit y evita publicar un cursor superior mientras el evento anterior todavía es invisible.
4. Si se pierde la respuesta, reenviar el mismo ID y contenido. Al confirmar, retirar la operación y actualizar el estado confirmado en una transacción local, sin retroceder si ya se descargó una versión superior. El cursor de descarga se actualiza exclusivamente al aplicar páginas de `pull_changes`.

Enviar una operación por llamada en el MVP y respetar dependencias, como crear primero el cliente de una tarea. Mantener una operación en vuelo por entidad. Una vez que se intenta enviar, su contenido queda fijo. Las ediciones posteriores se guardan como borrador y se preparan sobre la versión correspondiente cuando se confirma la operación anterior. Si entretanto llegó una versión remota posterior a esa confirmación, conservar el borrador y marcar el conflicto antes de reenviar. Los errores permanentes quedan visibles y no bloquean operaciones independientes.

## Descarga con `pull_changes`

1. Verificar el acceso y consultar por `workspace_id` y `cursor > after_cursor`, con orden ascendente y límite. Un dispositivo nuevo empieza en `0` y recorre el historial por páginas.
2. Aplicar cada página y avanzar hasta el último cursor aplicado en la misma transacción local. Ignorar versiones ya aplicadas y preservar los borradores. Una baja lógica debe desaparecer del listado y seguir disponible para detectar conflictos.
3. Conservar historial, recibos y bajas durante el MVP. Si luego se necesita depurar, diseñar primero una descarga inicial consistente con un cursor y un mecanismo para recuperar dispositivos rezagados sin perder sus cambios pendientes.

## Offline, conflictos y permisos

- **Arranque.** El primer inicio de sesión y la descarga inicial requieren conexión. En móvil también debe haberse instalado/activado el service worker y guardado la interfaz. Luego abrir el espacio existente y permitir ediciones offline. Si vence la sesión, conservar la cola y retomar al volver a autenticar.
- **Disparadores.** Sincronizar al abrir, volver a primer plano, recuperar conexión o guardar con conexión. Hacer un sondeo mientras la app esté visible. Coordinar un ejecutor por cuenta y espacio, incluso entre pestañas con Web Locks o un mecanismo equivalente. Reintentar fallos transitorios con espera creciente. En móvil cerrado, la entrega puede esperar hasta que se reabra la PWA.
- **Conflicto.** Conservar el borrador y mostrarlo junto a la versión remota. Permitir aceptar la versión del servidor o revisar y reenviar el borrador sobre la versión actual con un ID de mutación nuevo. Si hubo una baja remota, ofrecer descartar el borrador o guardarlo como una tarea nueva.
- **Estado visible.** Mostrar si el cambio quedó guardado en este dispositivo, si está pendiente, si se confirmó o si requiere revisión. En la web, el almacenamiento depende del navegador y puede perderse al borrar los datos del sitio.
- **Permisos.** Aislar el almacenamiento local por cuenta y espacio. En Supabase, usar RLS, revocar escrituras directas del rol cliente y restringir las RPC a usuarios autenticados. Limitar la exposición del historial y los recibos. Si una RPC necesita `SECURITY DEFINER`, fijar `search_path`, calificar tablas y comprobar permisos dentro de la función. Usar solo la clave pública y el token del usuario en cada app.

## Orden de trabajo y criterios de aceptación

1. **Persistencia local.** Implementar clientes y tareas en ambos adaptadores. Validar creación, edición, finalización y baja. En modo avión, cerrar y reabrir ambas apps y comprobar que la interfaz y los cambios siguen disponibles.
2. **Sincronización.** Implementar migraciones, RPC y motor. Demostrar PC offline → Supabase → celular y celular offline → Supabase → PC. Probar además crear un cliente y su primera tarea juntos sin conexión.
3. **Recuperación.** Cubrir pérdida de respuesta tras un commit, reenvío con el mismo ID, corte a mitad de una descarga, dos pestañas, edición mientras hay un envío en vuelo y escrituras remotas concurrentes durante una descarga paginada. Comprobar que no se dupliquen ni se salten cambios.
4. **Conflictos y aislamiento.** Cubrir edición simultánea de una tarea, edición contra una baja, cambio de cuenta con trabajo pendiente y prohibición de leer o modificar otro espacio.
5. **Entrega.** Dejar instrucciones de configuración, migración y arranque y registrar las pruebas ejecutadas. Validar la PWA en un celular real y el escritorio empaquetado en Windows para confirmar el flujo completo de cierre y reapertura offline.

## Referencias

- [Next.js en Tauri](https://v2.tauri.app/start/frontend/nextjs/) y [exportación estática de Next.js](https://nextjs.org/docs/app/guides/static-exports)
- [Guía de PWA de Next.js](https://nextjs.org/docs/app/guides/progressive-web-apps) y [transacciones de Dexie](https://dexie.org/docs/Dexie/Dexie.transaction/)
- [RPC de Supabase y permisos de ejecución](https://supabase.com/docs/guides/database/functions), [seguridad de datos](https://supabase.com/docs/guides/database/secure-data) y [bloqueos en Postgres](https://www.postgresql.org/docs/current/explicit-locking.html)