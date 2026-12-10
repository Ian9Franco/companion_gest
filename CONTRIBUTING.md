# Contribuir a companion_gest

Gracias por interesarte en el proyecto. Este repositorio está en fase inicial; el MVP se centra en tareas offline y sincronización con Supabase.

## Antes de abrir un PR

1. Crea una rama desde `main` con un nombre descriptivo (`feat/...`, `fix/...`, `chore/...`).
2. Mantén los cambios acotados al objetivo del PR.
3. Para el frontend Next.js en `frontend/`:
   - `npm run lint`
   - `npm run build` cuando el cambio afecte al build

## Convenciones

- **TypeScript** estricto en el frontend.
- App Router de Next.js; rutas bajo `frontend/app/` (sin directorio `src/` en el scaffold actual).
- Documentación del MVP y decisiones de arquitectura: carpeta `docs/` en la raíz cuando aplique.

## Reportar problemas

Usa los issues de GitHub con contexto (plataforma, pasos para reproducir, comportamiento esperado).

## Licencia

Al contribuir, aceptas que tus aportes se publiquen bajo la [licencia MIT](./LICENSE).