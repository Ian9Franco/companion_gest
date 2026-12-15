export function signupApprovalHtmlPage(title: string, bodyHtml: string, status = 200) {
  const html = `<!doctype html>
<html lang="es-AR">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(title)}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1.25rem;color:#141413;background:#FAF8F3}
    h1{font-size:1.35rem;font-weight:700;margin:0 0 .75rem}
    p{line-height:1.55;color:#5C5A55;margin:.5rem 0}
    a{color:#4A1426;font-weight:600}
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${bodyHtml}
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function adminSignupEmailHtml(input: {
  name: string;
  email: string;
  flavorLabel: string;
  requestedAt: string;
  approveUrl: string;
  rejectUrl: string;
  existingFlavorsLabel?: string;
}) {
  const existingNote = input.existingFlavorsLabel
    ? `<p style="color:#555;font-size:14px">Cuenta ya activa en: <strong>${escapeHtml(input.existingFlavorsLabel)}</strong>. Si rechazás esta solicitud, mantendrá su acceso actual.</p>`
    : "";

  return `
    <p><strong>${escapeHtml(input.name)}</strong> (${escapeHtml(input.email)}) solicitó acceso al espacio <strong>${escapeHtml(input.flavorLabel)}</strong>.</p>
    ${existingNote}
    <p style="color:#777;font-size:14px">Fecha: ${escapeHtml(input.requestedAt)}</p>
    <p style="margin-top:1.5rem">
      <a href="${input.approveUrl}" style="display:inline-block;background:#2d6a4f;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;margin-right:8px">Aceptar</a>
      <a href="${input.rejectUrl}" style="display:inline-block;background:#9b2226;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Rechazar</a>
    </p>
    <p style="color:#777;font-size:12px;margin-top:1.25rem">Los enlaces vencen en 14 días y solo se pueden usar una vez.</p>
  `;
}