export default function LoadingState({ label = 'Loading...', rows = 4, compact = false }) {
  if (compact) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-slate-500 dark:text-slate-400 anim-backdrop">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600 dark:border-slate-700 dark:border-t-blue-500" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 anim-backdrop" aria-label={label} role="status">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 w-full rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex h-full items-center gap-3">
            <div className="h-8 w-8 shrink-0 rounded-lg subly-skeleton" />
            <div className="flex-1 space-y-2">
              <div className="h-2.5 w-1/3 rounded-full subly-skeleton" />
              <div className="h-2 w-1/5 rounded-full subly-skeleton" />
            </div>
            <div className="h-3 w-20 shrink-0 rounded-full subly-skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}
