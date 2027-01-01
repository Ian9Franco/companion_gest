# Estado migraciones SQL (repo vs Supabase `companion`)

Proyecto Supabase: **ealoanvogcbyrgdoimje** (`companion`, Palo Alto org).

## Fuente de verdad en el repo

- `supabase/migrations/` — único directorio de migraciones SQL (formato `YYYYMMDDHHMMSS_nombre.sql`, estándar Supabase CLI).

**No asumas que todo lo del repo está aplicado en producción** hasta contrastar con `supabase migration list` en el proyecto o la tabla `supabase_migrations.schema_migrations`. Los timestamps en remoto pueden diferir del prefijo del archivo local si hubo squashes o reaplicación manual.

## Producción (referencia, 2026-12-17)

Migraciones aplicadas en el proyecto live (30 entradas en `schema_migrations`), en orden:

1. `20261212053338_team_shared_access`
2. `20261212055305_workspace_snapshot_access`
3. `20261212130746_realtime_replica_identity`
4. `20261212132316_chat_channels_and_dms`
5. `20261212132622_client_chat_delete_stays_hidden`
6. `20261212134513_chat_paging_prune_notes`
7. `20261212142157_push_assignments_archive_and_delete`
8. `20261212143804_push_sender_grants`
9. `20261212153245_notification_targets_and_comments`
10. `20261214050324_add_tasks_assigned_by`
11. `20261214050945_allow_video_resource_kind`
12. `20261214051613_fix_multi_flavor_direct_messages`
13. `20261214052402_add_tasks_item_type`
14. `20261214055432_drop_profile_icon_check_and_unique`
15. `20261214061508_push_residue_cleanup`
16. `20261214223605_chat_flavor_isolation_and_participants`
17. `20261214225659_task_priority_alta_media_baja`
18. `20261214234511_client_monthly_archives_and_discarded_cleanup`
19. `20261215024926_signup_approval`
20. `20261215030512_signup_approval_vercel_admin`
21. `20261215033351_flavor_access_requests`
22. `20261215143126_revoke_anon_security_definer_functions`
23. `20261215171847_client_access_admin_cross_flavor`
24. `20261216175407_meet_invite_push_email`
25. `20261216175414_drive_spaces`
26. `20261216175422_task_drive_refs`
27. `20261216185106_profile_username`
28. `20261216191019_companion_bot_profile`
29. `20261216201947_meta_ads_metrics`
30. `20261216210626_meta_entity_metrics_daily`

Varios archivos del repo (p. ej. fixes RLS, multi-agency, onboarding) pueden corresponder a entradas remotas con otro timestamp o estar agrupados en migraciones locales distintas.

## Últimas migraciones aplicadas (2026-12-31 → 2027-01-01)

- `20261231180000_resource_media_bucket.sql` — Bucket público `resource-media` (máx. 5 MB, lectura pública).
- `20261231190000_fix_audit_log_read_policy.sql` — Ajuste de política de lectura de `audit_log`.
- `20270101024500_tasks_links_comments_media.sql` — Vínculos `source_task_id`, `source_chat_message_id`, `source_chat_channel_id` en `tasks`, ampliación de `task_comments` (`author_name`, `via_agent`, `kind`, `reply_to_id`, `attachments`, `reactions`, `updated_at`, `deleted_at`) y bucket `task-media` (máx. 5 MB, lectura pública). `task_reads` ya existía.

## Cómo alinear

1. Compará `supabase migration list` (local o remoto) con la lista anterior.
2. Añadí migraciones nuevas solo bajo `supabase/migrations/` y aplicá con `supabase db push` o el SQL Editor.
3. Tras aplicar, redeploy edge functions afectadas (`task-push`, etc.) y variables (`RESEND_API_KEY`, `PUBLIC_APP_URL`).