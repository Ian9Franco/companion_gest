import type { Client, CommissionExtra, CommissionRates } from "@/lib/types";

export interface CommissionMatrixRow {
  client: Client;
  pub: number;
  dis: number;
  flyer: number;
  carrusel: number;
  vid: number;
  mailing: number;
  webDev: number;
  otro: number;
  servicesCount: number;
  servicesAmount: number;
  workSubtotal: number;
  subtotal: number;
}

export interface CommissionLineItem {
  id: string;
  label: string;
  qty: number;
  unitRate: number;
  subtotal: number;
  core: boolean;
}

export interface CommissionExportPayload {
  agencyName: string;
  memberName: string;
  periodLabel: string;
  rates: CommissionRates;
  lines: CommissionLineItem[];
  servicesCount: number;
  servicesSum: number;
  commissionsTotal: number;
  extras: CommissionExtra[];
  extrasSum: number;
  grandTotal: number;
  matrix: CommissionMatrixRow[];
  clientsById: Map<string, string>;
}

export function formatArs(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(value);
}

function csvCell(value: string | number): string {
  const str = String(value);
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Construye un resumen en texto plano limpio (listo para pegar en WhatsApp, mail o facturación).
 */
export function buildCommissionSummaryText(data: CommissionExportPayload): string {
  const out: string[] = [
    `HONORARIOS & COMISIONES — ${data.agencyName.toUpperCase()}`,
    `Integrante: ${data.memberName}`,
    `Período: ${data.periodLabel}`,
    "",
    "DETALLE POR TARIFA UNITARIA",
  ];

  for (const line of data.lines) {
    if (line.core || line.qty > 0 || line.subtotal > 0) {
      out.push(`• ${line.label}: ${line.qty} × ${formatArs(line.unitRate)} = ${formatArs(line.subtotal)}`);
    }
  }

  if (data.servicesSum > 0 || data.servicesCount > 0) {
    out.push(`• Servicios activos (${data.servicesCount}): ${formatArs(data.servicesSum)}`);
  }

  out.push(`Subtotal comisiones + servicios: ${formatArs(data.commissionsTotal)}`);

  if (data.extras.length > 0) {
    out.push("", "ADICIONALES");
    for (const extra of data.extras) {
      const clientName = extra.clientId ? data.clientsById.get(extra.clientId) : undefined;
      const scope = clientName ? ` (${clientName})` : "";
      const note = extra.notes ? ` — ${extra.notes}` : "";
      out.push(`• ${extra.title}${scope}: ${formatArs(extra.amount)}${note}`);
    }
    out.push(`Subtotal adicionales: ${formatArs(data.extrasSum)}`);
  }

  out.push("", `TOTAL HONORARIOS: ${formatArs(data.grandTotal)}`);
  return out.join("\n");
}

/**
 * Construye un CSV UTF-8 con BOM y separador `;` compatible con Excel (es-AR) y Google Sheets.
 */
export function buildCommissionCsv(data: CommissionExportPayload): string {
  const rows: (string | number)[][] = [
    ["HONORARIOS Y COMISIONES", data.agencyName],
    ["Integrante", data.memberName],
    ["Período", data.periodLabel],
    [],
    ["RESUMEN POR TARIFA UNITARIA"],
    ["Concepto", "Cantidad", "Valor unitario (ARS)", "Subtotal (ARS)"],
  ];

  for (const line of data.lines) {
    if (line.core || line.qty > 0 || line.unitRate > 0) {
      rows.push([line.label, line.qty, line.unitRate, line.subtotal]);
    }
  }

  rows.push(["Servicios activos", data.servicesCount, "", data.servicesSum]);
  rows.push(["Subtotal Comisiones + Servicios", "", "", data.commissionsTotal]);
  rows.push(["Subtotal Adicionales", data.extras.length, "", data.extrasSum]);
  rows.push(["TOTAL HONORARIOS", "", "", data.grandTotal]);

  rows.push([]);
  rows.push(["DETALLE POR CLIENTE"]);
  rows.push([
    "Cliente",
    "Publicaciones",
    "Diseño",
    "Flyer",
    "Carrusel",
    "Video",
    "Mailing",
    "Web",
    "Otro",
    "Servicios (#)",
    "Servicios (ARS)",
    "Subtotal (ARS)",
  ]);

  for (const r of data.matrix) {
    rows.push([
      r.client.name,
      r.pub,
      r.dis,
      r.flyer,
      r.carrusel,
      r.vid,
      r.mailing,
      r.webDev,
      r.otro,
      r.servicesCount,
      r.servicesAmount,
      r.subtotal,
    ]);
  }

  if (data.extras.length > 0) {
    rows.push([]);
    rows.push(["TRABAJOS ADICIONALES"]);
    rows.push(["Título", "Cliente", "Detalle", "Monto (ARS)"]);
    for (const extra of data.extras) {
      rows.push([
        extra.title,
        (extra.clientId && data.clientsById.get(extra.clientId)) || "General",
        extra.notes || "",
        extra.amount,
      ]);
    }
  }

  const body = rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
  return `\uFEFF${body}`;
}

/**
 * Genera HTML limpio y autocontenido para imprimir o guardar como PDF.
 */
export function buildCommissionPrintHtml(data: CommissionExportPayload): string {
  const lineRows = data.lines
    .filter((l) => l.core || l.qty > 0 || l.subtotal > 0)
    .map(
      (l) => `
        <tr>
          <td>${escapeHtml(l.label)}</td>
          <td class="num">${l.qty}</td>
          <td class="num">${escapeHtml(formatArs(l.unitRate))}</td>
          <td class="num strong">${escapeHtml(formatArs(l.subtotal))}</td>
        </tr>`,
    )
    .join("");

  const extraRows = data.extras
    .map((e) => {
      const client = (e.clientId && data.clientsById.get(e.clientId)) || "General";
      return `
        <tr>
          <td>${escapeHtml(e.title)}${e.notes ? `<div class="muted">${escapeHtml(e.notes)}</div>` : ""}</td>
          <td>${escapeHtml(client)}</td>
          <td class="num strong">${escapeHtml(formatArs(e.amount))}</td>
        </tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Honorarios · ${escapeHtml(data.memberName)} · ${escapeHtml(data.periodLabel)}</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #18181b; margin: 32px; font-size: 12px; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #18181b; padding-bottom: 12px; margin-bottom: 20px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: #52525b; margin: 20px 0 8px; }
    p { margin: 0; color: #52525b; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 10px; border-bottom: 1px solid #e4e4e7; text-align: left; }
    th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #52525b; background: #f4f4f5; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, monospace; }
    .strong { font-weight: 700; }
    .muted { font-size: 10px; color: #71717a; margin-top: 2px; }
    .total-box { margin-top: 20px; padding: 14px 16px; border: 1.5px solid #18181b; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; font-size: 16px; font-weight: 800; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Liquidación de Honorarios</h1>
      <p>${escapeHtml(data.agencyName)} · ${escapeHtml(data.memberName)}</p>
    </div>
    <p class="strong">${escapeHtml(data.periodLabel)}</p>
  </header>

  <h2>Detalle por tarifa unitaria</h2>
  <table>
    <thead>
      <tr><th>Concepto</th><th class="num">Cantidad</th><th class="num">Tarifa unitaria</th><th class="num">Subtotal</th></tr>
    </thead>
    <tbody>
      ${lineRows}
      ${
        data.servicesCount > 0 || data.servicesSum > 0
          ? `<tr><td>Servicios activos de clientes</td><td class="num">${data.servicesCount}</td><td class="num">—</td><td class="num strong">${escapeHtml(formatArs(data.servicesSum))}</td></tr>`
          : ""
      }
      <tr><td colspan="3" class="strong">Subtotal Comisiones + Servicios</td><td class="num strong">${escapeHtml(formatArs(data.commissionsTotal))}</td></tr>
    </tbody>
  </table>

  ${
    data.extras.length > 0
      ? `<h2>Trabajos adicionales</h2>
        <table>
          <thead><tr><th>Concepto</th><th>Cliente</th><th class="num">Monto</th></tr></thead>
          <tbody>
            ${extraRows}
            <tr><td colspan="2" class="strong">Subtotal Adicionales</td><td class="num strong">${escapeHtml(formatArs(data.extrasSum))}</td></tr>
          </tbody>
        </table>`
      : ""
  }

  <div class="total-box">
    <span>Total Honorarios</span>
    <span class="num">${escapeHtml(formatArs(data.grandTotal))}</span>
  </div>
</body>
</html>`;
}

export function slugifyFilename(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "honorarios"
  );
}
