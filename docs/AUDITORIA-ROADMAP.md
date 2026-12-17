# Auditoría técnica y roadmap de Companion Gest

Revisión del 17 de diciembre de 2026 sobre el commit `0613d3e`. Incluye revisión del código, build, TypeScript, lint, Vitest y una prueba local de acceso a clientes. La configuración desplegada y el historial remoto de Supabase quedaron fuera de la verificación.

## Cómo operar Palo Alto y Fanger

Usá una cuenta con dos membresías en `user_flavors`. Palo Alto conserva tu rol de administrador para gestionar freelancers. Fanger conserva el rol que te asignó la agencia y agrega acceso a los clientes o servicios de tu portfolio mediante los permisos de cliente existentes. Si Fanger ya te otorgó administración, se conserva esa membresía. Cambiar de agencia desde el selector solo cambia el contexto de trabajo.

La corrección del sync tiene que preservar esa separación. El servidor debe validar tu membresía y el permiso de la operación en la agencia activa antes de usar el cliente privilegiado. Con permiso de administración en ambas agencias, podés sincronizar manualmente desde cada una por separado. Si tu acceso en Fanger es por portfolio y necesitás disparar el sync, conviene definir un permiso específico para las cuentas de esos clientes, acordado con Fanger.

El contexto actual se guarda en `profiles.active_flavor_id`, así que dos pestañas con la misma cuenta pueden compartir el cambio de agencia. Por ahora, trabajá con el selector y verificá la agencia activa antes de operar. Si necesitás las dos abiertas en paralelo, el roadmap debería incluir un contexto explícito por pestaña o ruta, validado en el servidor en cada operación. Ese cambio necesita contemplar las políticas RLS que hoy dependen de `current_user_flavor()`.

Referencias: [membresías y selector](../supabase/migrations/20261213230000_multi_agency_isolation.sql), [acceso a clientes](CLIENT-ACCESS.md).

## P0 · Meta Ads

**Implementado · Alcance del sync manual.** La ruta toma el flavor activo de la sesión autorizada y lo exige al invocar el servicio. La selección de cuentas y el conteo de pendientes se filtran por ese flavor, incluso cuando la solicitud incluye un identificador de cliente o vínculo. El cron conserva el alcance global bajo su propia autorización. [Ruta manual](../frontend/app/api/meta/sync/route.ts) · [Servicio de sync](../frontend/lib/meta/sync.ts) · [Cron](../frontend/app/api/cron/meta-sync/route.ts)

**Verificado.** La prueba de regresión cubre Palo Alto y Fanger en ambos sentidos, incluidos los identificadores de la otra agencia. Pasaron TypeScript y los 29 tests de Vitest. [Prueba de regresión](../frontend/lib/meta/manualSyncScope.test.ts)

**Implementado en el repo · Roles por membresía.** Las nuevas aprobaciones cross-flavor crean una membresía `member` desde el panel y por correo. Las comprobaciones de administración de Meta, aprobaciones y accesos a clientes consultan la membresía del flavor de la operación. Las notificaciones de Meta y los controles de la interfaz también usan el rol de la agencia. Las asignaciones existentes se conservan. Las pruebas locales cubren una misma cuenta admin en Palo Alto y member en Fanger.

**Aplicación manual en Supabase.** Ejecutar en orden [membresía member por defecto](../supabase/migrations/20261217190000_flavor_access_member_default.sql) y [autorización por membresía](../supabase/migrations/20261217200000_authorize_by_flavor_membership.sql). Antes de aplicar, verificar que los administradores de cada agencia tengan el rol `admin` en `user_flavors`. La migración conserva las filas actuales. El acceso administrativo que dependía solo de `profiles.app_role` deja de ser efectivo cuando se aplica.

### Configurar las credenciales de Meta por flavor

**Implementado.** Cada flavor puede usar varias credenciales para listar y sincronizar cuentas publicitarias. En modo por flavor, el cron selecciona cuentas de agencias con credenciales configuradas. Para cada cuenta, el sync puede probar otra credencial del mismo flavor si Meta rechaza el acceso o indica que el token venció.

1. Definí los tokens como variables privadas del servidor. En desarrollo van en `frontend/.env.local`. Usá solo credenciales autorizadas para las cuentas de la agencia. Los nombres de las variables deben empezar con `META_` e incluir `TOKEN`.
2. Definí `META_TOKEN_ENV_BY_FLAVOR` como un objeto JSON que asocia cada ID de flavor con una lista ordenada de **nombres de variables**. El ejemplo usa nombres ficticios de credenciales adicionales y la variable existente para Palo Alto.

```dotenv
META_TOKEN_ENV_BY_FLAVOR='{"palo-alto":["META_SYSTEM_USER_TOKEN"],"fanger":["META_FANGER_TOKEN","META_FANGER_COLLAB_TOKEN"],"nuevo-flavor":["META_NUEVO_TOKEN"]}'
```

3. Para sumar una credencial, agregá su variable privada y su nombre al array del flavor. Para sumar una agencia, agregá una entrada con su ID. Al habilitar el mapeo, incluí también las agencias existentes que deban conservar sus credenciales. Las agencias sin entrada o sin credenciales válidas quedan sin integración. Si la variable de mapeo está ausente, sigue vigente el modo compartido anterior con `META_SYSTEM_USER_TOKEN` y `META_USER_TOKEN`.

**Verificado.** Pasaron el build, TypeScript y los 31 tests. La prueba cubre ejecuciones concurrentes de Palo Alto y Fanger, el uso de una segunda credencial del mismo flavor y el comportamiento ante una configuración inválida. [Ejemplo de configuración](../frontend/.env.example) · [Pruebas de credenciales](../frontend/lib/meta/credentials.test.ts)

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

Orden sugerido para el próximo sprint. Primero aplicar y verificar las migraciones de roles. Después reconciliación de migraciones y CI. Luego persistencia del store.
