export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-8 animate-pulse"
    >
      <div className="h-64 sm:h-80 rounded-2xl bg-sandstone-card border border-antique-gold/30" />
      <div className="space-y-3">
        <div className="h-7 w-56 rounded bg-sandstone-card" />
        <div className="h-4 w-96 max-w-full rounded bg-sandstone-card/80" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl bg-sandstone-card border border-antique-gold/30 overflow-hidden"
          >
            <div className="aspect-[3/4] bg-parchment-hover/70" />
            <div className="p-4 space-y-2">
              <div className="h-4 w-3/4 rounded bg-parchment-hover/80" />
              <div className="h-3 w-1/2 rounded bg-parchment-hover/60" />
              <div className="h-5 w-1/3 rounded bg-parchment-hover/80 mt-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
