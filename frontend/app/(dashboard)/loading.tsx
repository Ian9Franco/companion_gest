export default function DashboardSectionLoading() {
  return (
    <div
      className="min-w-0 w-full animate-pulse space-y-3 pt-1"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="h-7 w-40 rounded-lg bg-[var(--bg-surface)]" />
      <div className="h-4 w-full max-w-md rounded bg-[var(--bg-surface)]" />
      <div className="h-32 rounded-2xl bg-[var(--bg-surface)]" />
    </div>
  );
}