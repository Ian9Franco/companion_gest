# Acceso a clientes

## Uso

- En **Clientes** o **Equipo → Acceso a clientes**, elegí **Solicitar acceso**. Buscá un cliente activo de tu agencia y elegí el cliente completo o varias plataformas y servicios. Hay un pedido pendiente por persona y cliente. Si lo rechazan, podés volver a pedirlo.
- Como admin, en **Equipo → Solicitudes de acceso** o en **Gestionar accesos** vas a ver pedidos pendientes de todas las agencias que administrás, aunque tu agencia activa sea otra. Aceptar suma los permisos solicitados. Rechazar conserva los actuales. Para asignar sin pedido, elegí cliente e integrante en la agencia activa. **Guardar accesos** reemplaza los permisos anteriores y cierra el pedido pendiente. Desmarcá todo para quitar el acceso. Ser admin permite gestionar permisos sin tener acceso automático a las fichas.
- Usá **Actualizar lista** en el panel de accesos para ver decisiones y sincronizar el espacio. No se envían correos por estos pedidos.

## Alcance

El directorio devuelve nombres, identificadores y códigos conocidos. Usa los enlaces sociales, sitios y servicios activos de la ficha y las plataformas, estados, categorías, tipos y contadores de las tareas. Instagram incluye feed e historias. Las demás opciones quedan disponibles para trabajos nuevos. No se publican enlaces, tarifas, etiquetas libres ni textos de tareas.

El acceso completo sigue en `clients.member_ids`. No requiere migrar datos. El parcial se guarda en `client_assignments` y permite consultar y editar la **ficha compartida**, ver recursos del cliente y participar en los chats habilitados. La ficha incluye contactos y datos comerciales. Las tareas y sus comentarios requieren que coincida **al menos uno** de los códigos asignados. Una tarea con varias plataformas se comparte entera. Cerrar meses, consultar cierres completos, archivar y borrar el cliente requieren acceso completo.

Las tareas sin cliente y sin responsable se comparten con la agencia activa. Las internas asignadas quedan para su creador y responsables. Un cliente sin responsables en una tarea sigue siendo privado. Se conservan el canal general y los recursos generales. Se bloquean los snapshots de agencia y se limita el historial global a eventos de perfil porque el texto histórico carece de una referencia confiable al cliente.

Las tablas nuevas tienen RLS y no admiten acceso directo desde el navegador. `list_client_access`, `request_client_access` y `admin_set_client_access` validan la cuenta aprobada y la agencia activa. El último exige una membresía `user_flavors.role = 'admin'` en la agencia del cliente. Las asignaciones directas también requieren que esa agencia esté activa. Las decisiones bloquean el cliente, verifican el pedido guardado en `client_access_requests` y rechazan ediciones desactualizadas.

## Puesta en marcha

1. Después de revisar, ejecutá en `ealoanvogcbyrgdoimje` (en orden) `supabase/migrations/20261215170000_client_access.sql` y, si corresponde, `20261215180000_client_access_admin_cross_flavor.sql`, después de las migraciones hasta `20261215160000`.
2. Actualizá la Edge Function `task-push` desde `edge/task-push/index.ts` junto con el despliegue del frontend. La función usa `task_push_recipients` para filtrar avisos de tareas y comentarios antes de enviarlos. No hay variables nuevas.
3. Probá con dos cuentas de la misma agencia. Pedí Instagram, aceptá y comprobá que una tarea exclusiva de Web siga oculta. Asigná Web, revocá y actualizá el espacio. Verificá también una cuenta de otra agencia.

Para probar sin conectarte a Supabase, instalá `@electric-sql/pglite@0.6.3` en un entorno temporal y ejecutá `node db/tests/client-access.mjs` desde la raíz. La prueba crea un esquema mínimo en memoria.
