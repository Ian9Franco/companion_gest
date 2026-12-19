# Integración Tiendanube en Companion

## Variables de entorno

```env
TIENDANUBE_APP_ID=
TIENDANUBE_APP_SECRET=
TIENDANUBE_USER_AGENT="CompanionGest (contacto@tuagencia.com)"
# Opcional: si se omite, reutiliza DRIVE_ENCRYPTION_KEY (32 bytes base64)
TIENDANUBE_ENCRYPTION_KEY=
```

## Modelo de datos (migración)

`supabase/migrations/20261219220000_tiendanube_integration.sql`

- `public.client_store_links`: vínculo `client_id` + `source = 'tiendanube'` + `store_id` + `encrypted_access_token` (AES-256-GCM; solo `service_role`).
- `public.client_tiendanube_metrics_daily`: caché diaria de ventas pagadas en hora Argentina (`orders_count`, `gross_sales`, `shipping_total`). RLS: `public.client_ad_data_visible(client_id)`.
- `public.client_tiendanube_orders`: últimas 50 órdenes pagadas por cliente (`line_items` en `jsonb`). RLS: `public.client_ad_data_visible(client_id)`.

## Flujo OAuth

1. Admin del flavor (`is_flavor_admin`) abre `GET /api/tiendanube/oauth/start?clientId=<uuid>`.
2. El servidor emite una cookie `HttpOnly` cifrada con `nonce`, `clientId`, `flavor`, `uid` y expiración de 10 minutos, y redirige a Tiendanube.
3. Tiendanube vuelve a `GET /api/tiendanube/oauth/callback?code=...&state=...`.
4. El servidor valida el `state`, intercambia el `code` por `access_token`, lo cifra con AES-256-GCM (AAD `tiendanube:<clientId>:<flavor>`) y hace `upsert` en `client_store_links`.
5. Redirige a `/clients/<clientId>?tab=web&tiendanube=connected`.

## API y Cron

- `GET /api/clients/[clientId]/tiendanube/metrics` → solo caché desde Supabase.
- `GET /api/clients/[clientId]/tiendanube/metrics?refresh=1` → sincroniza con Tiendanube y actualiza caché.
- `GET /api/cron/tiendanube-sync?flavor=palo-alto` (con header `Authorization: Bearer <CRON_SECRET>`) → sincroniza todas las tiendas vinculadas del flavor.

## Permisos por flavor

- **Conectar tienda (OAuth start)**: solo `is_flavor_admin` del flavor activo.
- **Ver métricas y órdenes**: miembros del flavor con acceso visible al cliente (`client_ad_data_visible(client_id)`).
