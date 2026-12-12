# Estrategia de Almacenamiento: Supabase DB vs. Local Index

Para mantener la base de datos de **Supabase** rápida, ligera y dentro de las cuotas gratuitas o iniciales de almacenamiento, `companion_gest` divide la información en dos capas:

---

## 1. Qué se guarda en Supabase (PostgreSQL)
Datos estructurados, livianos y compartidos en tiempo real entre todo el equipo:

| Tabla | Qué almacena | Peso estimado |
| --- | --- | --- |
| `flavors` & `profiles` | Configuración de agencia, email, icono único, color, `anydesk_id`. | Muy bajo |
| `clients` + `client_*` | Contactos, direcciones, protocolo, brief, Ads tracking, changelog web y solapas personalizadas. | Bajo |
| `tasks` + `task_*` | Tareas, tipo de contenido, plataformas, notas, fechas y asignaciones. | Bajo / Medio |
| `resources` | Solo URLs y metadatos (nunca binarios pesados). | Muy bajo |
| `team_messages` & `notifications` | Mensajes internos y avisos de asignación/correo. | Bajo |
| `audit_log` / `sync_changes` | Historial tipo Git (quién, cuándo, qué cambió) para sincronización offline. | Bajo (rotar/archivar historial antiguo anualmente) |

---

## 2. Qué se guarda en el Local Index (`frontend/lib/localIndex.ts`)
Archivos pesados o específicos de la máquina local que **no** deben saturar Postgres ni Storage remoto:

- **Capturas de pantalla e imágenes de referencia rápidas** (subidas en la solapa *Carpetas, Links & Capturas* de cada cliente, indexadas localmente como `DataURL` o `Blob` en IndexedDB/localStorage).
- **Rutas de carpetas locales** (`D:\Clientes\StudioNomada\Crudos\...`) que solo tienen sentido en la PC del editor/diseñador (y en la futura versión **Tauri / Rust**, se enlazarán directo al explorador de archivos del sistema con `fs` nativo).
- **Borradores temporales y caché offline** de la PWA (`LocalSyncStore`).

### Regla de oro para escalar
> **Nunca guardar `base64` / imágenes dentro de tablas de Supabase.** Si en el futuro se necesitan capturas compartidas entre dispositivos, subir el archivo a un bucket de **Cloudflare R2** o **Supabase Storage** con compresión WebP y guardar únicamente la URL corta en Postgres.
