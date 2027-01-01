export default function CheckoutLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading checkout"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid lg:grid-cols-3 gap-8 animate-pulse"
    >
      <div className="lg:col-span-2 space-y-6">
        <div className="h-9 w-64 rounded bg-sandstone-card" />
        <div className="h-48 rounded-xl bg-sandstone-card border border-antique-gold/30" />
        <div className="h-36 rounded-xl bg-sandstone-card border border-antique-gold/30" />
      </div>
      <div className="h-96 rounded-xl bg-sandstone-card border border-antique-gold/40" />
    </div>
  );
}
