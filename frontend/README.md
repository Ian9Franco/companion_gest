This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

```bash
npm install
cp .env.example .env.local
# Completar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para datos reales
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Datos reales:** Supabase configurado en `.env.local` (ver `.env.example`).
- **Demo offline:** `MOCK_DATA=true` en `.env.local` (sin credenciales Supabase).

Ver también el README del repositorio (`../README.md`) para migraciones y despliegue.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Acceso a agencias y adjuntos privados

Aplicá la migración `db/migrations/20261214150000_private_onboarding_and_chat_media.sql` junto con el despliegue del frontend. Las cuentas con membresía existente conservan su acceso. Para incorporar una cuenta nueva, el operador valida su identidad y registra su UUID de Supabase Auth y la agencia permitida en `public.agency_profile_invitations` desde el backend. Al iniciar sesión en esa agencia, la creación del perfil consume la invitación.

La migración mantiene el acceso a los adjuntos antiguos vinculados a mensajes existentes, según los permisos del mensaje. Los uploads nuevos se guardan en el bucket privado `chat-media-private`.

## Integraciones nativas en desarrollo

Para habilitar las integraciones del equipo local, iniciá Next con `npm run dev -- --hostname localhost`, agregá `COMPANION_NATIVE_TOOLS=true` a `.env.local` e iniciá sesión en Supabase. Para abrir carpetas, configurá `COMPANION_NATIVE_ROOTS` con las rutas absolutas autorizadas. En Windows se separan con punto y coma. Una ruta a un archivo abre la carpeta que lo contiene.
