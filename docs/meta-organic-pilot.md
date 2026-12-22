# Piloto — contenido orgánico Instagram (Palo Alto)

Prueba técnica para leer **últimas publicaciones** de un perfil Business y validar tokens/permisos antes de ficha 360, dashboard y notificaciones.

## Cuenta de prueba (Ian)

| Campo | Valor |
| --- | --- |
| Flavor | `palo-alto` |
| @ | `ian.franco._` |
| Perfil | https://www.instagram.com/ian.franco._/ |

En Companion: crear cliente (ej. **Ian — piloto IG**), flavor Palo Alto, link digital con la URL del perfil.

## Endpoint de piloto

Solo miembros aprobados de **palo-alto** con sesión Companion.

```http
GET /api/meta/organic-media/pilot
GET /api/meta/organic-media/pilot?username=ian.franco._&limit=4
```

Respuesta JSON: `items[]` (`thumbnail_url`, `permalink`, `media_type`, `timestamp`, `caption`), `method`, `pagesWithInstagram`, `hints[]` si algo falla.

**No exponer** el token en el cliente; probar logueado en la app (mismo origen).

Producción (Palo Alto, sesión iniciada):

`https://companion-gest.vercel.app/api/meta/organic-media/pilot`

### Variable opcional

| Variable | Uso |
| --- | --- |
| `META_ORGANIC_IG_USER_ID` | IG Business Account ID **desde el cual** ejecutar Business Discovery (tu cuenta agencia/propia autorizada en la app) |

Si `me/accounts` no devuelve Pages, definí este ID manualmente (Business Settings → Instagram accounts).

## Permisos Meta (además de `ads_read`)

El token de **solo ads** a menudo **no** alcanza. Para el piloto, en la misma Meta App de Palo Alto:

1. Asignar al System User la **Facebook Page** vinculada a tu IG Business.
2. Solicitar / aprobar (modo desarrollo o App Review según caso): `instagram_basic`, `pages_read_engagement` (nombres pueden variar según versión de la documentación).
3. Probar en [Graph API Explorer](https://developers.facebook.com/tools/explorer/):
   - `GET /me/accounts?fields=id,name,instagram_business_account`
   - Con el `instagram_business_account.id`:
   - `GET /{ig-user-id}/media?fields=id,media_type,thumbnail_url,permalink,timestamp,caption&limit=4`
   - O Business Discovery:
   - `GET /{tu-ig-user-id}?fields=business_discovery.username(ian.franco._){media.limit(4){id,media_type,thumbnail_url,permalink,timestamp,caption}}`

Si Explorer falla, el endpoint de piloto devolverá `hints` con el mismo tipo de error.

## Código

| Archivo | Rol |
| --- | --- |
| `frontend/lib/meta/organicMediaGraph.ts` | Pages + media + business discovery |
| `frontend/app/api/meta/organic-media/pilot/route.ts` | HTTP piloto |
| `frontend/lib/meta/organicMediaGraph.test.ts` | Normalización de @ |

## Apify (producción — ficha cliente)

Cuando Meta Graph no alcanza (solo `ads_read`), usá Apify en el servidor:

| Variable | Uso |
| --- | --- |
| `APIFY_API_TOKEN` | Token de [Apify Console → Integrations](https://console.apify.com/settings/integrations) |
| `APIFY_INSTAGRAM_WAIT_SECS` | Opcional (default 90). Timeout del run sync. |

En la ficha del cliente (Resumen), si hay link **Instagram** en Webs & Redes:

```http
GET /api/clients/{clientId}/instagram-organic?limit=4
GET /api/clients/{clientId}/instagram-organic?limit=4&refresh=1
```

- Sin `refresh`: **solo caché** en Supabase (`client_instagram_organic_cache`) — respuesta inmediata.
- Con `refresh=1`: System User → Meta Graph primero; `fanger` → Apify directo.
- Con `refresh=1&allowExternalFallback=1`: autoriza Apify cuando Meta Graph no matchea el perfil.

### Aislamiento por flavor y confirmación externa

| Flavor | Token | Feed / historias | Plantillas de Conversaciones |
| --- | --- | --- | --- |
| `fanger` | Personal (`META_USER_TOKEN`), solo Ads | **Nunca** Meta Graph: Apify (feed) / InstaGapi (historias) | `403` sin tocar Meta Graph |
| `palo-alto`, `companion`, … | System User | Meta Graph primero | Meta Graph |

Si en un flavor con System User el `@` del cliente **no está en el Business Portfolio** (o es un perfil personal/no comercial), el endpoint ya no devuelve `403`: responde `200` con `needsExternalConfirm: true`, `externalProvider` (`apify` | `instagapi`) y `externalConfirmMessage` (español), conservando el caché existente. El panel muestra un banner de confirmación; al aceptar reintenta con `allowExternalFallback`.

Historias: `POST /api/clients/{clientId}/instagram-stories` acepta body JSON opcional `{ "allowExternalFallback": true }` (body vacío = `false`) y mantiene el cupo mensual y el cooldown de 12 h.

Cron bulk (mismo caché, `last_sync_source=cron`):

```http
GET /api/cron/instagram-organic?flavor=palo-alto&limit=20
Authorization: Bearer {CRON_SECRET}
```

Migración: `supabase/migrations/20261219210000_client_instagram_organic_cache.sql`.

Respuesta: `posts[]`, `stories[]`, `fetchedAt`, `cached`, `syncing`, `storiesNote`, `hints[]`.

**Historias:** caducan en 24 h; el scraper público suele devolver `no_items` aunque las tengas activas en la app.

## Siguiente paso (si el piloto responde `ok: true`)

1. Migración: `instagram_username`, `instagram_business_account_id` en cliente.
2. Sync en cron + detección de `id` nuevo → notificaciones.
3. Badge en dashboard (clientes en prioridad).