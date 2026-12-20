import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidad · Companion",
  description:
    "Política de privacidad de Companion y uso de integraciones OAuth de terceros (Pinterest API v5, Google Drive, Meta Ads y Tiendanube).",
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
            1. Información que recopilamos
          </h2>
          <p>
            Companion es una plataforma de gestión interna para agencias y equipos de trabajo.
            Recopilamos únicamente los datos de cuenta necesarios para operar el workspace (nombre,
            correo electrónico, membresía de equipo) y los recursos que cada usuario decide conectar
            explícitamente mediante OAuth 2.0.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            2. Integración con Pinterest API v5
          </h2>
          <p>
            Cuando un integrante conecta su cuenta de Pinterest mediante OAuth 2.0, Companion
            solicita exclusivamente permisos de <strong>solo lectura</strong>:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <code>user_accounts:read</code>: identificador básico y nombre de usuario de la cuenta
              conectada.
            </li>
            <li>
              <code>boards:read</code>: tableros públicos accesibles y sus metadatos básicos.
            </li>
            <li>
              <code>pins:read</code>: Pines públicos (título, descripción, imagen, enlace original y
              fecha) para mostrarlos en la biblioteca visual interna del workspace.
            </li>
          </ul>
          <p>
            Companion <strong>no solicita contraseñas</strong>, no publica, edita ni elimina Pines
            o tableros en Pinterest, y no vende ni comparte datos de Pinterest con terceros.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            3. Almacenamiento y seguridad de tokens
          </h2>
          <p>
            Los tokens OAuth (<code>access_token</code> y <code>refresh_token</code>) se almacenan
            cifrados con <strong>AES-256-GCM</strong> en el backend y nunca se exponen al navegador
            ni a otros integrantes del equipo. El acceso a tableros y Pines sincronizados está
            restringido a los miembros autorizados del mismo workspace mediante Row Level Security
            (RLS).
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            4. Desconexión y eliminación de datos
          </h2>
          <p>
            Cualquier usuario puede desconectar su cuenta de Pinterest en cualquier momento desde{" "}
            <strong>Recursos → Pinterest → Desconectar</strong>. Al desconectar, Companion elimina
            de forma inmediata los tokens cifrados, los tableros y los Pines asociados a esa
            conexión. También es posible revocar el acceso directamente desde la configuración de
            seguridad de Pinterest.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-6">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            English Summary (for API Review)
          </h2>
          <p>
            Companion uses Pinterest API v5 strictly with read-only OAuth 2.0 scopes (
            <code>user_accounts:read</code>, <code>boards:read</code>, <code>pins:read</code>) to
            display a team member&apos;s authorized boards and Pins inside their private workspace
            library. OAuth tokens are encrypted at rest with AES-256-GCM and never exposed to the
            browser. Companion does not modify Pinterest content, never sells or shares data with
            third parties, and permanently deletes tokens and synced records when a user
            disconnects their account.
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
