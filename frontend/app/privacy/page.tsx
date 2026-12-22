import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidad · Companion",
  description:
    "Política de privacidad de Companion y detalle de uso de datos en integraciones (Pinterest, Meta Ads, Instagram, Tiendanube, Google Drive, proveedores de inteligencia competitiva y OpenWeather).",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] px-5 py-12">
      <article className="mx-auto max-w-3xl space-y-8 rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-10">
        <header className="space-y-2 border-b border-[var(--border-subtle)] pb-6">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            Companion · Privacy Policy
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold">
            Política de Privacidad
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Última actualización: 20 de diciembre de 2026
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            1. Alcance e información general
          </h2>
          <p>
            Companion es una plataforma interna de gestión creativa, planificación y seguimiento
            de clientes para agencias y equipos de trabajo. Recopilamos únicamente los datos
            necesarios para operar el workspace (nombre, correo electrónico, perfil interno, tareas,
            notas, historial de cambios y membresía de agencia) y los recursos que cada usuario o
            administrador decide conectar explícitamente mediante API u OAuth 2.0.
          </p>
          <p>
            Companion <strong>no vende, alquila ni comercializa</strong> datos personales ni datos
            obtenidos de integraciones de terceros.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            2. Pinterest API v5 (OAuth 2.0)
          </h2>
          <p>
            Cuando un integrante conecta su cuenta de Pinterest, Companion solicita únicamente
            permisos de <strong>solo lectura</strong>:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <code>user_accounts:read</code>: identificador básico y nombre de usuario.
            </li>
            <li>
              <code>boards:read</code>: tableros públicos accesibles y metadatos básicos.
            </li>
            <li>
              <code>pins:read</code>: Pines públicos (título, descripción, imagen, enlace original y
              fecha) para la biblioteca visual compartida en <strong>Recursos</strong>.
            </li>
          </ul>
          <p>
            No solicitamos contraseñas ni permisos de publicación, edición o eliminación. Cada
            usuario puede desconectar su cuenta desde <strong>Recursos → Pinterest → Desconectar</strong>,
            eliminando sus tokens cifrados y los tableros/Pines sincronizados.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            3. Meta Ads e Instagram (Marketing API y datos orgánicos)
          </h2>
          <p>
            Para clientes vinculados por administradores del workspace, cada agencia conecta su
            propio portfolio comercial mediante un token de solo lectura (<code>ads_read</code>)
            aislado por agencia (System User Token o User Token según el flavor), cifrado en la base
            de datos (<code>AES-256-GCM</code>) o mediante mapa estricto de variables de servidor
            sin fallback cruzado. Companion consulta métricas de campañas publicitarias (gasto,
            impresiones, clics, resultados, objetivos y cambios de estructura), almacena un caché
            temporal en Supabase con enfriamientos/circuit breakers y no publica ni modifica
            anuncios.
          </p>
          <p>
            En el módulo orgánico e inteligencia competitiva, Companion puede consultar únicamente
            información pública de perfiles, publicaciones, carruseles, reels e historias visibles
            públicamente mediante proveedores externos de datos públicos bajo demanda y con
            caché/cuotas controladas.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            4. Tiendanube (OAuth 2.0)
          </h2>
          <p>
            Cuando un administrador vincula una tienda de Tiendanube a un cliente, Companion usa el
            token OAuth cifrado para consultar métricas agregadas de ventas, órdenes y estado del
            e-commerce dentro de la solapa <strong>Sitio web</strong> del cliente. No almacenamos
            datos de tarjetas ni medios de pago de compradores finales, y no modificamos pedidos ni
            catálogos.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            5. Google Drive y archivos del equipo
          </h2>
          <p>
            Los accesos a Google Drive se utilizan para navegar, previsualizar y vincular carpetas
            o archivos de trabajo a tareas y al planificador del equipo. Companion guarda
            referencias/metadatos mínimos y no redistribuye ni hace públicos archivos privados.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            6. OpenWeather y ubicación
          </h2>
          <p>
            Para los efectos visuales climáticos de la interfaz, Companion consulta únicamente el
            clima general de <strong>Buenos Aires</strong> a través de OpenWeather desde el
            servidor. <strong>No solicitamos ni almacenamos la ubicación GPS ni la IP</strong> de
            las personas que usan la aplicación.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            7. Seguridad, cifrado y aislamiento por workspace
          </h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Todos los tokens OAuth y credenciales sensibles (Pinterest, Meta, Tiendanube) se
              almacenan cifrados en reposo con <strong>AES-256-GCM</strong> y se descifran
              exclusivamente en el backend.
            </li>
            <li>
              Nunca exponemos <em>client secrets</em> ni tokens de API en variables públicas del
              navegador.
            </li>
            <li>
              El acceso a datos en Supabase está aislado por agencia/workspace mediante{" "}
              <strong>Row Level Security (RLS)</strong>.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            8. Retención, desconexión y derechos del usuario
          </h2>
          <p>
            Los administradores y miembros pueden revocar integraciones y solicitar la eliminación
            de datos sincronizados desde la propia interfaz o revocando el permiso directamente en
            la plataforma de origen (Pinterest, Meta, Tiendanube o Google).
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-6">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            English Summary (for API &amp; App Review)
          </h2>
          <p>
            Companion is an internal agency workspace that integrates with third-party platforms
            solely to display authorized data and streamline team workflows:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Pinterest API v5:</strong> strictly read-only OAuth 2.0 scopes (
              <code>user_accounts:read</code>, <code>boards:read</code>, <code>pins:read</code>).
              Tokens are encrypted with AES-256-GCM and permanently deleted on disconnect.
            </li>
            <li>
              <strong>Meta Ads &amp; Instagram:</strong> read-only ad metrics, structure diffs,
              and cached public organic content for workspace clients and competitor monitoring.
            </li>
            <li>
              <strong>Tiendanube:</strong> OAuth 2.0 read-only store/order metrics displayed in the
              client dossier. No payment card data is stored.
            </li>
            <li>
              <strong>Google Drive:</strong> file browsing and linking to tasks/planner entries.
            </li>
            <li>
              <strong>OpenWeather:</strong> server-side weather lookup for Buenos Aires only; no
              user geolocation is requested or stored.
            </li>
          </ul>
          <p>
            Data is isolated per workspace via Supabase Row Level Security (RLS). Companion never
            sells or shares user data with third parties.
          </p>
        </section>

        <footer className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>Companion · Gestión creativa</span>
          <Link href="/" className="font-semibold text-[var(--text-primary)] hover:underline">
            Volver a Companion
          </Link>
        </footer>
      </article>
    </main>
  );
}
