"use client";

export function PdfReportDeliverableStats({
  total,
  completed,
  planned,
  backgroundColor,
  color,
}: {
  total: number;
  completed: number;
  planned: number;
  backgroundColor: string;
  color: string;
}) {
  const items = [
    { value: total, label: "Entregables" },
    { value: completed, label: "Completados" },
    { value: planned, label: "Planificados" },
  ] as const;

  return (
    <div
      className="pdf-report-stats w-full overflow-hidden rounded-2xl border border-white/20 shadow-sm"
      style={{ backgroundColor, color }}
    >
      <div className="grid grid-cols-3 divide-x divide-current/20">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-col items-center justify-center px-1.5 py-2 sm:px-2 print:py-1.5"
          >
            <span className="font-editorial text-xl sm:text-2xl print:text-xl font-extrabold tabular-nums leading-none">
              {item.value}
            </span>
            <span className="mt-1 text-[8px] sm:text-[9px] print:text-[8px] font-bold uppercase tracking-wide leading-tight text-center opacity-90">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}