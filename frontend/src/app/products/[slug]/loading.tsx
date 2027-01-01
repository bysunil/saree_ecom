export default function ProductDetailLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading saree details"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid lg:grid-cols-2 gap-10 animate-pulse"
    >
      <div className="aspect-[3/4] rounded-2xl bg-sandstone-card border border-antique-gold/30" />
      <div className="space-y-5 pt-2">
        <div className="h-4 w-36 rounded bg-sandstone-card" />
        <div className="h-10 w-4/5 rounded bg-sandstone-card" />
        <div className="h-7 w-40 rounded bg-sandstone-card" />
        <div className="h-24 w-full rounded-xl bg-sandstone-card border border-antique-gold/20" />
        <div className="h-12 w-full rounded-lg bg-parchment-hover/80" />
        <div className="h-12 w-full rounded-lg bg-sandstone-card" />
      </div>
    </div>
  );
}
