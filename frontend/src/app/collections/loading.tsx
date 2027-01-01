export default function CollectionsLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading collections"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse"
    >
      <div className="space-y-2">
        <div className="h-9 w-72 rounded bg-sandstone-card" />
        <div className="h-4 w-96 max-w-full rounded bg-sandstone-card/80" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl bg-sandstone-card border border-antique-gold/30 overflow-hidden"
          >
            <div className="aspect-[3/4] bg-parchment-hover/70" />
            <div className="p-3.5 space-y-2">
              <div className="h-4 w-4/5 rounded bg-parchment-hover/80" />
              <div className="h-3 w-1/2 rounded bg-parchment-hover/60" />
              <div className="h-4 w-1/3 rounded bg-parchment-hover/80" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
