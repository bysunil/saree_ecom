export function OrnateDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-4 my-10">
      <div className="flex-1 h-px bg-antique-gold/45" />
      <div className="flex items-center gap-2.5 text-antique-gold">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8 1L10.2 5.8L15 8L10.2 10.2L8 15L5.8 10.2L1 8L5.8 5.8L8 1Z"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>
        <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-kanjeevaram-maroon">
          {label}
        </span>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8 1L10.2 5.8L15 8L10.2 10.2L8 15L5.8 10.2L1 8L5.8 5.8L8 1Z"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>
      </div>
      <div className="flex-1 h-px bg-antique-gold/45" />
    </div>
  );
}
