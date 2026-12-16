"use client";

import Link from "next/link";
import { ArrowLeft, Home, RefreshCw, ShieldAlert } from "lucide-react";

export type HeritageStatusCode = 401 | 403 | 404 | 500;

interface HeritageStatusSceneProps {
  status: HeritageStatusCode;
  title?: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  onRetry?: () => void;
  secondaryAction?: React.ReactNode;
}

const DEFAULTS: Record<
  HeritageStatusCode,
  { badge: string; title: string; description: string }
> = {
  404: {
    badge: "404 • Unwoven Thread",
    title: "This Weave Has Left the Loom",
    description:
      "The heirloom page or 1-of-1 edition you are looking for may have been archived, moved, or never woven.",
  },
  403: {
    badge: "403 • Restricted Sanctuary",
    title: "Atelier Operations Only",
    description:
      "This inner treasury is reserved for authorized Kalyani Heritage curators and master ops stewards.",
  },
  500: {
    badge: "500 • Loom Calibration",
    title: "A Thread Snapped on Our Loom",
    description:
      "Something unexpected tangled on our servers. Our artisans are re-threading the loom — please try again shortly.",
  },
  401: {
    badge: "401 • Royal Invitation",
    title: "Sign In to Enter the Atelier",
    description:
      "Please present your Kalyani Heritage credentials to view this private collection or commission.",
  },
};

function StatusIllustration({ status }: { status: HeritageStatusCode }) {
  if (status === 404) {
    return (
      <svg viewBox="0 0 260 190" className="w-60 h-44 mx-auto" fill="none" aria-hidden="true">
        {/* Decorative Mandala Halo */}
        <circle cx="130" cy="95" r="74" stroke="#B8860B" strokeOpacity="0.22" strokeDasharray="4 4" strokeWidth="1.5" />
        <circle cx="130" cy="95" r="58" fill="#FAF6EE" stroke="#B8860B" strokeOpacity="0.4" strokeWidth="1.2" />

        {/* Wooden Pit Loom Frame */}
        <rect x="64" y="42" width="132" height="10" rx="3" fill="#6B1D2F" />
        <rect x="64" y="138" width="132" height="10" rx="3" fill="#6B1D2F" />
        <rect x="70" y="48" width="8" height="94" rx="2" fill="#4A1120" />
        <rect x="182" y="48" width="8" height="94" rx="2" fill="#4A1120" />

        {/* Vertical Silk Warp Threads (with a gap in the middle!) */}
        {[88, 98, 108, 152, 162, 172].map((x) => (
          <line
            key={x}
            x1={x}
            y1="52"
            x2={x}
            y2="138"
            stroke="#B8860B"
            strokeOpacity="0.6"
            strokeWidth="1.4"
          />
        ))}

        {/* Broken / Unwoven Center Threads Curling */}
        <path
          d="M122 52C122 68 114 74 118 84"
          stroke="#B8860B"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M138 138C138 122 146 116 141 106"
          stroke="#B8860B"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Wooden & Brass Flying Shuttle Resting Idle */}
        <path
          d="M92 95C105 84 155 84 168 95C155 106 105 106 92 95Z"
          fill="#6B1D2F"
          stroke="#D4AF37"
          strokeWidth="2"
        />
        <ellipse cx="130" cy="95" rx="14" ry="5" fill="#FAF6EE" />
        <line x1="120" y1="95" x2="140" y2="95" stroke="#B8860B" strokeWidth="2.5" strokeLinecap="round" />

        {/* Floating Loose Gold Zari Thread */}
        <path
          d="M168 95C186 95 198 84 206 96C212 106 196 122 212 126"
          stroke="#D4AF37"
          strokeWidth="2"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (status === 403 || status === 401) {
    return (
      <svg viewBox="0 0 260 190" className="w-60 h-44 mx-auto" fill="none" aria-hidden="true">
        {/* Temple Arch Aura */}
        <circle cx="130" cy="96" r="74" stroke="#B8860B" strokeOpacity="0.22" strokeDasharray="4 4" strokeWidth="1.5" />

        {/* Carved Temple Treasury Arch Door */}
        <path
          d="M78 152V84C78 52 101 34 130 34C159 34 182 52 182 84V152H78Z"
          fill="#6B1D2F"
          stroke="#D4AF37"
          strokeWidth="2.5"
        />
        <path
          d="M88 152V86C88 60 106 45 130 45C154 45 172 60 172 86V152"
          stroke="#D4AF37"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
        {/* Center Door Seam & Gold Studs */}
        <line x1="130" y1="45" x2="130" y2="152" stroke="#4A1120" strokeWidth="2" />
        {[76, 98, 120].map((y) => (
          <g key={y}>
            <circle cx="106" cy={y} r="2.5" fill="#D4AF37" fillOpacity="0.75" />
            <circle cx="154" cy={y} r="2.5" fill="#D4AF37" fillOpacity="0.75" />
          </g>
        ))}

        {/* Ornate Brass Padlock */}
        <path
          d="M116 92V80C116 72.3 122.3 66 130 66C137.7 66 144 72.3 144 80V92"
          stroke="#D4AF37"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <rect
          x="108"
          y="91"
          width="44"
          height="36"
          rx="7"
          fill="#FAF6EE"
          stroke="#B8860B"
          strokeWidth="2.5"
        />
        <circle cx="130" cy="106" r="4.5" fill="#6B1D2F" />
        <path d="M128 109L127 118H133L132 109H128Z" fill="#6B1D2F" />
      </svg>
    );
  }

  // 500 — Snapped Zari Spool & Calibration Needle
  return (
    <svg viewBox="0 0 260 190" className="w-60 h-44 mx-auto" fill="none" aria-hidden="true">
      <circle cx="130" cy="95" r="74" stroke="#B8860B" strokeOpacity="0.22" strokeDasharray="4 4" strokeWidth="1.5" />
      <circle cx="130" cy="95" r="58" fill="#FAF6EE" stroke="#B8860B" strokeOpacity="0.4" strokeWidth="1.2" />

      {/* Brass Zari Spool */}
      <rect x="86" y="54" width="46" height="8" rx="3" fill="#6B1D2F" stroke="#D4AF37" strokeWidth="1.5" />
      <rect x="86" y="128" width="46" height="8" rx="3" fill="#6B1D2F" stroke="#D4AF37" strokeWidth="1.5" />
      <rect x="93" y="62" width="32" height="66" fill="#B8860B" fillOpacity="0.25" stroke="#B8860B" strokeWidth="1.5" />
      {[72, 82, 92, 102, 112, 120].map((y) => (
        <line key={y} x1="94" y1={y} x2="124" y2={y} stroke="#B8860B" strokeWidth="2" />
      ))}

      {/* Snapped Thread + Spark */}
      <path
        d="M125 90C144 90 146 74 156 80"
        stroke="#6B1D2F"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M168 106C178 112 186 100 198 110"
        stroke="#D4AF37"
        strokeWidth="2.2"
        strokeDasharray="3 3"
        strokeLinecap="round"
      />
      {/* Tiny Lightning / Snapped Spark */}
      <path
        d="M161 78L155 91H164L158 104"
        stroke="#991B1B"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Weaver's Needle */}
      <path
        d="M174 58L152 134"
        stroke="#6B1D2F"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <ellipse cx="172.5" cy="63" rx="1.6" ry="3.5" transform="rotate(16 172.5 63)" fill="#FAF6EE" />
    </svg>
  );
}

export function HeritageStatusScene({
  status,
  title,
  description,
  actionLabel = "Return to Storefront",
  actionHref = "/",
  onRetry,
  secondaryAction,
}: HeritageStatusSceneProps) {
  const meta = DEFAULTS[status];

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 bg-ivory-silk">
      <div className="max-w-lg w-full bg-sandstone-card border border-antique-gold/60 rounded-2xl p-7 sm:p-10 text-center space-y-5 shadow-sm relative overflow-hidden">
        <div className="absolute inset-3 border border-antique-gold/25 rounded-xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <StatusIllustration status={status} />

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ivory-silk border border-antique-gold/50 text-[11px] uppercase tracking-[0.2em] text-kanjeevaram-maroon font-semibold">
            {status === 403 && <ShieldAlert className="w-3.5 h-3.5 text-antique-gold" />}
            {meta.badge}
          </span>

          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon leading-tight">
            {title || meta.title}
          </h1>

          <p className="text-sm text-charcoal-ink/80 leading-relaxed max-w-md mx-auto">
            {description || meta.description}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
              >
                <RefreshCw className="w-3.5 h-3.5 text-gold-shimmer" />
                Try Again
              </button>
            )}
            <Link
              href={actionHref}
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded text-xs font-semibold transition ${
                onRetry
                  ? "border border-antique-gold bg-ivory-silk text-kanjeevaram-maroon hover:bg-parchment-hover"
                  : "bg-kanjeevaram-maroon text-ivory-silk hover:bg-deep-maroon"
              }`}
            >
              {actionHref === "/" ? (
                <Home className="w-3.5 h-3.5" />
              ) : (
                <ArrowLeft className="w-3.5 h-3.5" />
              )}
              {actionLabel}
            </Link>
            {secondaryAction}
          </div>
        </div>
      </div>
    </div>
  );
}
