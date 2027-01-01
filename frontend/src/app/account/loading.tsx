export default function AccountLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading account"
      className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6 animate-pulse"
    >
      <div className="h-24 rounded-xl bg-sandstone-card border border-antique-gold/30" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-lg bg-sandstone-card border border-antique-gold/30"
          />
        ))}
      </div>
      <div className="h-48 rounded-xl bg-sandstone-card border border-antique-gold/30" />
    </div>
  );
}
