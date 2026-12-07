"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, ShieldCheck, ArrowRight, Award, ChevronLeft, ChevronRight } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";

interface FeaturedProduct {
  id: string;
  title: string;
  slug: string;
  weave_type: string;
  base_price: number;
  stock_qty: number;
  weaver: { cluster_region: string };
  media: { url: string; media_type: string }[];
}

interface HeroBanner {
  id: string;
  badge_text?: string | null;
  headline: string;
  highlight_text?: string | null;
  subheadline: string;
  cta_label: string;
  cta_href: string;
  secondary_cta_label?: string | null;
  secondary_cta_href?: string | null;
  media_url: string;
  media_type: string;
  callout_title?: string | null;
  callout_subtitle?: string | null;
  bg_variant: "MAROON" | "DEEP_MAROON" | "IVORY" | string;
}

const FALLBACK_BANNER: HeroBanner = {
  id: "default",
  badge_text: "Single-Loom Heirloom Editions",
  headline: "Woven Once.",
  highlight_text: "Cherished Forever.",
  subheadline:
    "Every Kalyani Heritage saree is a 1-of-1 creation crafted by our invite-only network of master weavers across Kanchipuram, Varanasi, and Patan—inspected at our Bengaluru atelier.",
  cta_label: "Explore Limited Weaves",
  cta_href: "/collections",
  secondary_cta_label: "Commission a Custom Saree",
  secondary_cta_href: "/bespoke",
  media_url:
    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80",
  media_type: "IMAGE",
  callout_title: "Exclusive 5-Minute Bag Hold",
  callout_subtitle: "Each single-loom saree is held exclusively for you the moment you reserve it.",
  bg_variant: "MAROON",
};

export default function HomePage() {
  const [featured, setFeatured] = useState<FeaturedProduct[]>([]);
  const [banners, setBanners] = useState<HeroBanner[]>([FALLBACK_BANNER]);
  const [marqueeItems, setMarqueeItems] = useState<string[]>([
    "Handwoven in India",
    "Direct from Invite-Only Master Weavers",
    "Complimentary Insured Dispatch",
  ]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    apiFetch<FeaturedProduct[]>("/products?include_archive=false")
      .then((list) => setFeatured(list.slice(0, 3)))
      .catch(() => setFeatured([]));

    apiFetch<HeroBanner[]>("/banners")
      .then((list) => {
        setBanners([FALLBACK_BANNER, ...list]);
      })
      .catch(() => setBanners([FALLBACK_BANNER]));

    apiFetch<{ items: string[] }>("/banners/marquee")
      .then((res) => {
        if (res.items?.length) setMarqueeItems(res.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (banners.length <= 1 || paused) return;
    const id = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => clearInterval(id);
  }, [banners.length, paused]);

  const current = banners[activeIdx] || FALLBACK_BANNER;
  const isIvory = current.bg_variant === "IVORY";
  const heroBg =
    current.bg_variant === "DEEP_MAROON"
      ? "bg-deep-maroon text-ivory-silk"
      : isIvory
      ? "bg-ivory-silk text-charcoal-ink border-b border-antique-gold/40"
      : "bg-kanjeevaram-maroon text-ivory-silk";

  return (
    <div>
      {/* Customizable Multi-Banner Royal Heritage Hero */}
      <section
        className={`relative overflow-hidden transition-colors duration-500 ${heroBg}`}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-center">
          <div className="min-w-0 order-2 lg:order-1">
            {current.badge_text && (
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] uppercase tracking-widest mb-3 sm:mb-4 ${
                  isIvory
                    ? "border-antique-gold bg-sandstone-card text-kanjeevaram-maroon"
                    : "border-antique-gold/60 text-antique-gold"
                }`}
              >
                <Award className="w-3.5 h-3.5 shrink-0" />
                {current.badge_text}
              </span>
            )}
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight break-words">
              {current.headline || "Curated Handloom Edition"}{" "}
              {current.highlight_text && (
                <>
                  <br />
                  <span className={isIvory ? "text-kanjeevaram-maroon" : "text-antique-gold"}>
                    {current.highlight_text}
                  </span>
                </>
              )}
            </h1>
            {current.subheadline && (
              <p
                className={`mt-4 sm:mt-5 text-sm sm:text-lg max-w-xl leading-relaxed ${
                  isIvory ? "text-muted-bronze" : "text-ivory-silk/85"
                }`}
              >
                {current.subheadline}
              </p>
            )}
            <div className="mt-6 sm:mt-8 flex flex-wrap gap-3 sm:gap-4">
              <Link
                href={current.cta_href || "/collections"}
                className={`px-6 sm:px-7 py-3 sm:py-3.5 font-semibold text-xs sm:text-sm rounded transition flex items-center gap-2 ${
                  isIvory
                    ? "bg-kanjeevaram-maroon text-ivory-silk hover:bg-deep-maroon"
                    : "bg-antique-gold text-charcoal-ink hover:bg-antique-gold/90"
                }`}
              >
                {current.cta_label || "Explore Collection"}
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              {current.secondary_cta_label && current.secondary_cta_href && (
                <Link
                  href={current.secondary_cta_href}
                  className={`px-6 sm:px-7 py-3 sm:py-3.5 border font-medium text-xs sm:text-sm rounded transition flex items-center gap-2 ${
                    isIvory
                      ? "border-antique-gold text-kanjeevaram-maroon bg-sandstone-card hover:bg-parchment-hover"
                      : "border-antique-gold/70 text-ivory-silk hover:bg-ivory-silk/10"
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-antique-gold shrink-0" />
                  {current.secondary_cta_label}
                </Link>
              )}
            </div>

            {/* Carousel Controls */}
            {banners.length > 1 && (
              <div className="mt-6 sm:mt-8 flex items-center gap-3">
                <button
                  onClick={() =>
                    setActiveIdx((prev) => (prev - 1 + banners.length) % banners.length)
                  }
                  aria-label="Previous banner"
                  className="p-1.5 rounded-full border border-antique-gold/50 hover:bg-antique-gold/20 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {banners.map((b, idx) => (
                    <button
                      key={b.id}
                      onClick={() => setActiveIdx(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeIdx ? "w-6 bg-antique-gold" : "w-2 bg-antique-gold/40"
                      }`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => setActiveIdx((prev) => (prev + 1) % banners.length)}
                  aria-label="Next banner"
                  className="p-1.5 rounded-full border border-antique-gold/50 hover:bg-antique-gold/20 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="relative min-w-0 order-1 lg:order-2">
            <Link href={current.cta_href || "/collections"} className="block">
              <div className="aspect-[4/3] lg:aspect-[5/4] max-h-[260px] sm:max-h-[340px] lg:max-h-[380px] w-full rounded-xl overflow-hidden border border-antique-gold/50 shadow-2xl bg-sandstone-card/10">
                {current.media_type === "VIDEO" ? (
                  <video
                    src={current.media_url}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={current.media_url}
                    alt={current.headline || "Kalyani Heritage Banner"}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </Link>
            {current.callout_title && (
              <div className="mt-3 sm:mt-0 sm:absolute sm:-bottom-4 sm:-left-4 bg-ivory-silk text-charcoal-ink p-3.5 sm:p-4 rounded-lg border border-antique-gold shadow-lg sm:max-w-xs">
                <p className="font-serif text-base sm:text-lg font-bold text-kanjeevaram-maroon">
                  {current.callout_title}
                </p>
                {current.callout_subtitle && (
                  <p className="text-xs text-charcoal-ink/75 mt-0.5">{current.callout_subtitle}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Scrolling Heritage Marquee on Hero */}
        <div className="border-t border-antique-gold/30 bg-deep-maroon/70 py-2.5 overflow-hidden">
          <div className="animate-heritage-marquee text-xs tracking-[0.2em] uppercase text-gold-shimmer font-medium">
            <span className="px-8">{marqueeItems.join(" \u2022 ")}</span>
            <span className="px-8" aria-hidden="true">
              {marqueeItems.join(" \u2022 ")}
            </span>
            <span className="px-8" aria-hidden="true">
              {marqueeItems.join(" \u2022 ")}
            </span>
            <span className="px-8" aria-hidden="true">
              {marqueeItems.join(" \u2022 ")}
            </span>
          </div>
        </div>
      </section>

      {/* Featured Limited Weaves */}
      {featured.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-kanjeevaram-maroon font-semibold">
                Fresh Off The Loom
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon mt-1">
                Featured Limited Weaves
              </h2>
            </div>
            <Link
              href="/collections"
              className="text-sm font-medium text-kanjeevaram-maroon hover:underline flex items-center gap-1"
            >
              Browse Full Vault <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6">
            {featured.map((item) => (
              <Link
                key={item.id}
                href={`/products/${item.slug}`}
                className="group bg-sandstone-card border border-antique-gold/40 rounded-lg overflow-hidden hover:border-kanjeevaram-maroon transition"
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-ivory-silk">
                  <img
                    src={
                      item.media?.[0]?.url ||
                      "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80"
                    }
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <span className="absolute top-2 left-2 sm:top-3 sm:left-3 px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[9px] sm:text-[11px] font-semibold uppercase rounded border bg-ivory-silk/95 text-kanjeevaram-maroon border-antique-gold">
                    ONLY {item.stock_qty} PIECE
                  </span>
                </div>
                <div className="p-2.5 sm:p-4">
                  <p className="text-[10px] sm:text-xs text-kanjeevaram-maroon font-medium truncate">
                    {item.weaver.cluster_region} &bull; {item.weave_type}
                  </p>
                  <h3 className="font-serif text-sm sm:text-xl font-bold text-charcoal-ink mt-0.5 sm:mt-1 group-hover:text-kanjeevaram-maroon line-clamp-2">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 sm:mt-2 font-semibold text-xs sm:text-base text-kanjeevaram-maroon tabular-nums">
                    {formatINR(item.base_price)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Weaver Cluster Spotlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-kanjeevaram-maroon font-semibold">
              Invite-Only Loom Clusters
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon mt-1">
              Crafted by Master Guilds
            </h2>
          </div>
          <Link
            href="/collections"
            className="text-sm font-medium text-kanjeevaram-maroon hover:underline flex items-center gap-1"
          >
            View All Editions <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              cluster: "Kanchipuram, Tamil Nadu",
              weave: "Korvai & Petni Silk",
              desc: "Three-shuttle interlocking borders woven with tested 2G pure silver-gold zari.",
              slug: "kanchipuram-silk",
            },
            {
              cluster: "Madanpura, Varanasi",
              weave: "Kadwa Jangla Katan",
              desc: "Zero-float reverse motifs painstakingly brocaded over 200+ loom hours.",
              slug: "banarasi-katan",
            },
            {
              cluster: "Chanderi & Bhagalpur",
              weave: "Heritage Tussar & Tissue",
              desc: "Featherweight handspun silk-cotton drapes with subtle antique gold selvedges.",
              slug: "heritage-tussar",
            },
          ].map((item) => (
            <Link
              key={item.slug}
              href={`/collections?category=${item.slug}`}
              className="group p-6 bg-sandstone-card border border-antique-gold/40 rounded-lg hover:border-kanjeevaram-maroon transition"
            >
              <p className="text-xs uppercase tracking-wider text-kanjeevaram-maroon font-semibold">
                {item.cluster}
              </p>
              <h3 className="font-serif text-2xl font-bold text-kanjeevaram-maroon mt-2 group-hover:underline">
                {item.weave}
              </h3>
              <p className="text-sm text-charcoal-ink/80 mt-2 leading-relaxed">{item.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Bespoke Commission Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8">
        <div className="bg-sandstone-card border border-antique-gold rounded-xl p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kanjeevaram-maroon mb-2">
              <ShieldCheck className="w-4 h-4" />
              Atelier Live • Chat &amp; Video Salon
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
              Dreaming of a Custom Bridal Trousseau or Sold Archive Recreate?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-charcoal-ink/80">
              Share your occasion, color palette, and target date. Join our textile designers
              inside Atelier Live for real-time chat and video consultations to finalize motifs,
              fall/pico/kuchu add-ons, and a custom loom schedule.
            </p>
          </div>
          <Link
            href="/bespoke"
            className="shrink-0 px-7 py-3.5 bg-antique-gold text-charcoal-ink font-medium text-sm rounded hover:bg-antique-gold/90 transition"
          >
            Start Bespoke Wizard
          </Link>
        </div>
      </section>
    </div>
  );
}
