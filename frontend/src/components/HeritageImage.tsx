"use client";

import { useState } from "react";

interface HeritageImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  label?: string;
}

export function HeritageImage({ src, alt, className = "" }: HeritageImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-sandstone-card via-ivory-silk to-sandstone-card relative overflow-hidden ${className}`}
      >
        {/* Heritage Gold Inner Frame */}
        <div className="absolute inset-3 border border-outline-subtle rounded-md pointer-events-none" />

        {/* Cross-Folded Rhombus Silk Saree Illustration */}
        <svg
          viewBox="0 0 180 180"
          className="w-32 h-32 sm:w-36 sm:h-36"
          fill="none"
          aria-hidden="true"
        >
          {/* Back Cross-Folded Rhombus Saree Layer */}
          <path
            d="M90 22L152 84L90 146L28 84L90 22Z"
            fill="#6B1D2F"
            fillOpacity="0.14"
            stroke="#6B1D2F"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Subtle Cross-Pleat Diagonal Fold (Top-Left to Bottom-Right) */}
          <path
            d="M54 58L126 130"
            stroke="#B8860B"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Top-Right Overlapping Pallu Fold (Creating the Cross Fold) */}
          <path
            d="M90 22L152 84L118 118L56 56L90 22Z"
            fill="#6B1D2F"
            fillOpacity="0.9"
            stroke="#B8860B"
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Antique Gold Zari Border Along the Diagonal Pallu Edge */}
          <path
            d="M62 62L124 124"
            stroke="#D4AF37"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M68 56L130 118"
            stroke="#D4AF37"
            strokeOpacity="0.7"
            strokeWidth="1.4"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />

          {/* Lower Left Folded Pleat Accent */}
          <path
            d="M42 98L88 144"
            stroke="#B8860B"
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Central Diamond Zari Buti Motif */}
          <path
            d="M104 54L111 61L104 68L97 61L104 54Z"
            fill="#D4AF37"
            fillOpacity="0.9"
          />
          <path
            d="M84 40L88 44L84 48L80 44L84 40Z"
            fill="#D4AF37"
            fillOpacity="0.65"
          />
          <path
            d="M124 74L128 78L124 82L120 78L124 74Z"
            fill="#D4AF37"
            fillOpacity="0.65"
          />

          {/* Kuchu Tassels at the Bottom Rhombus Tip */}
          <path
            d="M84 146V157M90 148V160M96 146V157"
            stroke="#B8860B"
            strokeOpacity="0.8"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>

        <span className="mt-1 px-3 py-1 rounded bg-kanjeevaram-maroon/10 border border-outline-subtle text-[10px] uppercase tracking-[0.16em] text-kanjeevaram-maroon font-semibold">
          Image Not Available
        </span>
      </div>
    );
  }

  const responsiveSrcSet = (() => {
    if (!src || !src.includes("images.unsplash.com")) return undefined;
    try {
      const makeUrl = (width: number) => {
        const u = new URL(src);
        u.searchParams.set("auto", "format");
        u.searchParams.set("fit", "crop");
        u.searchParams.set("w", String(width));
        u.searchParams.set("q", "75");
        return u.toString();
      };
      return `${makeUrl(480)} 480w, ${makeUrl(800)} 800w, ${makeUrl(1200)} 1200w`;
    } catch {
      return undefined;
    }
  })();

  return (
    <img
      src={src}
      srcSet={responsiveSrcSet}
      sizes={responsiveSrcSet ? "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
