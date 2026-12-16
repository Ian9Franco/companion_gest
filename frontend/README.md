# Frontend de Companion Gest

Aplicación web y PWA construida con **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4** y **Framer Motion**.

## Arranque rápido

```bash
npm install
cp .env.example .env.local
# Completar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para datos reales
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000).

- **Datos reales:** Supabase configurado en `.env.local` (ver [`.env.example`](./.env.example)).
- **Demo sin backend:** agregá `MOCK_DATA=true` o `NEXT_PUBLIC_ENABLE_MOCK_DATA=true` en `.env.local` (usa datos estáticos de `lib/seedData.ts`).

## Scripts

```bash
npm run dev        # Servidor de desarrollo
npm run lint       # ESLint
npm run typecheck  # Verificación TypeScript (tsc --noEmit)
npm run build      # Build de producción
```

## Integraciones opcionales y herramientas locales

- **Aprobación de registros:** ver [`../docs/SIGNUP-APPROVAL.md`](../docs/SIGNUP-APPROVAL.md).
- **Google Drive:** ver [`../docs/drive.md`](../docs/drive.md).
- **Acceso granular a clientes:** ver [`../docs/CLIENT-ACCESS.md`](../docs/CLIENT-ACCESS.md).
- **Herramientas nativas en desarrollo (`localhost`):**
  Agregá `COMPANION_NATIVE_TOOLS=true` a `.env.local` e iniciá sesión en Supabase para habilitar `/api/open-path` (abrir carpetas locales) y `/api/media-control` (control multimedia de Spotify/YouTube en Windows). Configurá `COMPANION_NATIVE_ROOTS` con las rutas absolutas autorizadas separadas por `;` en Windows.

Para más detalles sobre arquitectura, migraciones y despliegue, consultá el [README de la raíz](../README.md) y [`../docs/README.md`](../docs/README.md).
