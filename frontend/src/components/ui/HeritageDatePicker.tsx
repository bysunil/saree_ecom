"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

interface HeritageDatePickerProps {
  value: string; // YYYY-MM-DD or ""
  onChange: (value: string) => void;
  placeholder?: string;
  minDate?: string; // YYYY-MM-DD
  required?: boolean;
  className?: string;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parseYMD(ymd: string): Date | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function HeritageDatePicker({
  value,
  onChange,
  placeholder = "Select date",
  minDate,
  required = false,
  className = "",
}: HeritageDatePickerProps) {
  const initialDate = parseYMD(value) || new Date();
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parsed = parseYMD(value);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const syncPos = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const calW = 256;
      const calH = 310;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - calW - 12));
      const fitsBelow = rect.bottom + 6 + calH <= window.innerHeight - 12;
      const top = fitsBelow
        ? rect.bottom + 6
        : Math.max(12, rect.top - calH - 6);
      setPos({ top, left });
    };
    syncPos();
    window.addEventListener("resize", syncPos);
    window.addEventListener("scroll", syncPos, true);
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", syncPos);
      window.removeEventListener("scroll", syncPos, true);
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const parsedValue = parseYMD(value);
  const formattedLabel = parsedValue
    ? parsedValue.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {/* Hidden input for native required form validation if needed */}
      {required && (
        <input
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
          aria-hidden="true"
        />
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-xs flex items-center justify-between gap-2 hover:border-kanjeevaram-maroon/70 focus:outline-none focus:border-kanjeevaram-maroon transition"
      >
        <span className={formattedLabel ? "text-charcoal-ink" : "text-muted-bronze"}>
          {formattedLabel || placeholder}
        </span>
        <Calendar className="w-3.5 h-3.5 text-kanjeevaram-maroon shrink-0" />
      </button>

      {open && (
        <div
          style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
          className="t-popover-in fixed z-[95] w-64 bg-ivory-silk border border-antique-gold rounded-xl shadow-xl p-3 space-y-2.5"
        >
          {/* Month / Year Header */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1 rounded hover:bg-sandstone-card text-kanjeevaram-maroon"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-serif text-sm font-bold text-kanjeevaram-maroon">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 rounded hover:bg-sandstone-card text-kanjeevaram-maroon"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-muted-bronze">
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {cells.map((day, idx) => {
              if (!day) return <span key={`e-${idx}`} />;
              const cellStr = toYMD(new Date(viewYear, viewMonth, day));
              const isSelected = cellStr === value;
              const isDisabled = Boolean(minDate && cellStr < minDate);
              return (
                <button
                  key={cellStr}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    onChange(cellStr);
                    setOpen(false);
                  }}
                  className={`py-1.5 rounded-md tabular-nums transition ${
                    isSelected
                      ? "bg-kanjeevaram-maroon text-ivory-silk font-semibold"
                      : isDisabled
                        ? "text-charcoal-ink/25 cursor-not-allowed"
                        : "text-charcoal-ink hover:bg-sandstone-card"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1.5 border-t border-outline-subtle text-[11px]">
            <button
              type="button"
              onClick={() => {
                const today = toYMD(new Date());
                if (!minDate || today >= minDate) {
                  onChange(today);
                  setOpen(false);
                }
              }}
              className="text-kanjeevaram-maroon font-medium hover:underline"
            >
              Today
            </button>
            {!required && value && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="text-muted-bronze hover:text-charcoal-ink"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
