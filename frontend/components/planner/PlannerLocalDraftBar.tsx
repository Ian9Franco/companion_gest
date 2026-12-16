"use client";

export function PlannerLocalDraftBar({
  isDirty,
  onSave,
  onDiscard,
  className = "",
}: {
  isDirty: boolean;
  onSave: () => void;
  onDiscard: () => void;
  className?: string;
}) {
  if (!isDirty) return null;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-50 px-2.5 py-2 text-[11px] ${className}`}
    >
      <span className="font-bold text-amber-900">Borrador local (sin publicar)</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onDiscard}
          className="keep-light rounded-lg border border-amber-300/80 bg-white px-2.5 py-1 font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={onSave}
          className="rounded-lg bg-[#141413] text-white px-2.5 py-1 font-bold hover:opacity-90 cursor-pointer"
        >
          Guardar
        </button>
      </div>
    </div>
  );
}