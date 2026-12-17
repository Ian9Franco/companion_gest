# Auditoría técnica y roadmap de Companion Gest

Revisión del 17 de diciembre de 2026 sobre el commit `0613d3e`. Incluye revisión del código, build, TypeScript, lint, Vitest y una prueba local de acceso a clientes. La configuración desplegada y el historial remoto de Supabase quedaron fuera de la verificación.

## Cómo operar Palo Alto y Fanger

Usá una cuenta con dos membresías en `user_flavors`. Palo Alto conserva tu rol de administrador para gestionar freelancers. Fanger conserva el rol que te asignó la agencia y agrega acceso a los clientes o servicios de tu portfolio mediante los permisos de cliente existentes. Si Fanger ya te otorgó administración, se conserva esa membresía. Cambiar de agencia desde el selector solo cambia el contexto de trabajo.

La corrección del sync tiene que preservar esa separación. El servidor debe validar tu membresía y el permiso de la operación en la agencia activa antes de usar el cliente privilegiado. Con permiso de administración en ambas agencias, podés sincronizar manualmente desde cada una por separado. Si tu acceso en Fanger es por portfolio y necesitás disparar el sync, conviene definir un permiso específico para las cuentas de esos clientes, acordado con Fanger.

El contexto actual se guarda en `profiles.active_flavor_id`, así que dos pestañas con la misma cuenta pueden compartir el cambio de agencia. Por ahora, trabajá con el selector y verificá la agencia activa antes de operar. Si necesitás las dos abiertas en paralelo, el roadmap debería incluir un contexto explícito por pestaña o ruta, validado en el servidor en cada operación. Ese cambio necesita contemplar las políticas RLS que hoy dependen de `current_user_flavor()`.

Referencias: [membresías y selector](../supabase/migrations/20261213230000_multi_agency_isolation.sql), [acceso a clientes](CLIENT-ACCESS.md).

## P0 · Corregir autorización y alcance de Meta

- La ruta de sync manual valida administración en el flavor activo y descarta el flavor antes de llamar a `syncMetaAdMetrics` con `service_role`. La consulta de cuentas y el conteo de pendientes carecen de alcance por agencia. Si Meta está configurado, el código permite procesar cuentas ajenas e incluir sus identificadores en el resultado. Evidencia en [ruta de sync manual](../frontend/app/api/meta/sync/route.ts) y [servicio de sync](../frontend/lib/meta/sync.ts).
- La función SQL `is_flavor_admin` permite administración con una membresía y `profiles.app_role = 'admin'`, incluso si `user_flavors.role` es `member`. Acotar el sync al flavor resuelve el alcance de los datos, pero deja pendiente esta herencia de permisos. Inventariar los consumidores del helper, comparar las membresías y confirmar qué autorizaciones globales son intencionales antes de modificarlo. La autoridad de operaciones locales debería venir del rol de la membresía. Si hay administradores de plataforma, modelar esa autoridad explícitamente y limitar dónde se usa. Evidencia en [definición de is_flavor_admin](../supabase/migrations/20261216230000_meta_ads_metrics.sql#L65-L75).
- Exigir alcance por agencia para el sync manual y aplicarlo a selección, procesamiento y resultados, incluido el conteo de pendientes. Validar la pertenencia de los identificadores recibidos al mismo alcance. El [cron](../frontend/app/api/cron/meta-sync/route.ts) conserva el alcance global bajo su autorización propia.
- Aceptación. Con una misma cuenta y dos membresías, verificar que cada sync manual solo toca su agencia. Cubrir admin en ambas, admin en Palo Alto y miembro en Fanger, un usuario sin membresía y los permisos de portfolio. Verificar que cambiar de agencia no altera ninguna membresía y que el cron mantiene su función.

## P1 · Hacer reproducible la base de datos

Hay 46 migraciones canónicas y dos comparten el prefijo `20261216210000`. La migración de estructura de Meta tiene además una copia idéntica en `db/migrations/`. El [inventario versionado de producción](SUPABASE-MIGRATIONS-STATUS.md) muestra 30 entradas y varios timestamps diferentes. La comparación documental por sí sola no confirma qué SQL se aplicó.

Conciliar los historiales local y remoto antes de renumerar archivos o aplicar cambios. Resolver el identificador repetido, retirar la copia redundante después de confirmar su uso y reconstruir el esquema en una base descartable. Correr ahí las pruebas de permisos y documentar el procedimiento reproducible. [Guía de migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations).

## P1 · Poner controles en cada PR

El único workflow versionado es el [cron de Meta](../.github/workflows/meta-sync.yml). Lint falla con 34 errores y 38 advertencias. Entre ellos aparecen escrituras de refs durante el render en [el autosave del planner](../frontend/lib/usePlannerDraftAutoSave.ts#L15) y actualizaciones de estado dentro de efectos.

Automatizar instalación con lockfile, TypeScript, Vitest, build y pruebas SQL. Fijar PGlite como dependencia de la [prueba de acceso a clientes](../db/tests/client-access.mjs), limpiar la línea base de lint y exigir los checks en los PR. Agendar el cambio de convención `middleware` a `proxy` que advierte el build.

## P2 · Separar persistencia de tareas del store global

[El store](../frontend/lib/store.tsx) tiene 3.350 líneas y concentra sesión, agencia, caché, Realtime y mutaciones. Al editar una tarea, la UI aplica el cambio de forma optimista. Si Supabase rechaza el guardado, ese camino reporta el error y el estado optimista queda visible. Ver [edición](../frontend/lib/store.tsx#L2255) y [persistencia](../frontend/lib/store.tsx#L1985).

Empezar por extraer la persistencia de tareas, definir cómo se revierte o reintenta un guardado rechazado y cubrir edición concurrente, cambio de agencia y sincronización Realtime. Mantener la arquitectura actual mientras se separan los flujos con impacto operativo.

## Resultados de verificación

| Chequeo | Resultado |
| --- | --- |
| Build de producción | Pasó con aviso de deprecación de `middleware` |
| TypeScript | Pasó |
| Vitest | 27 pruebas en 9 archivos, todas pasaron |
| RPC y RLS de acceso a clientes | Pasó en PGlite sobre un esquema mínimo |
| ESLint | Falló con 34 errores y 38 advertencias |

Orden sugerido para el próximo sprint. Primero autorización y alcance de Meta. Después reconciliación de migraciones y CI. Luego persistencia del store.
