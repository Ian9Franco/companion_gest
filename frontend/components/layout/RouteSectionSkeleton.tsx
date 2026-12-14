export function RouteSectionSkeleton() {
  return (
    <div className="animate-pulse space-y-4 p-1" aria-hidden>
      <div className="h-8 w-40 rounded-lg bg-[var(--border-subtle)]" />
      <div className="h-32 rounded-2xl bg-[var(--border-subtle)]" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 rounded-2xl bg-[var(--border-subtle)]" />
        <div className="h-24 rounded-2xl bg-[var(--border-subtle)]" />
      </div>
    </div>
  );
}