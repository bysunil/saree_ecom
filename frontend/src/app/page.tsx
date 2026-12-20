"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ShieldCheck,
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Landmark,
  Video,
} from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { OrnateDivider } from "@/components/OrnateDivider";
import { HeritageImage } from "@/components/HeritageImage";

interface FeaturedProduct {
  id: string;
  title: string;
  slug: string;
  weave_type: string;
  base_price: number;
  stock_qty: number;
  loom_hours?: number | null;
  silk_mark_certified?: boolean;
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
  callout_title: "Limited Loom Editions",
  callout_subtitle: "Each single-loom saree is woven in small numbers — claim yours before it sells out.",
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
  const curatedRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateCuratedArrows = useCallback(() => {
    const el = curatedRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateCuratedArrows();
    window.addEventListener("resize", updateCuratedArrows);
    return () => window.removeEventListener("resize", updateCuratedArrows);
  }, [updateCuratedArrows]);

  const scrollCurated = (direction: -1 | 1) => {
    const el = curatedRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 220, behavior: "smooth" });
  };

  useEffect(() => {
    let cancelled = false;
    const loadFeatured = async (attempt = 0) => {
      try {
        const list = await apiFetch<FeaturedProduct[]>("/products?include_archive=false");
        if (!cancelled) setFeatured(list.slice(0, 4));
      } catch {
        if (attempt < 1 && !cancelled) {
          setTimeout(() => loadFeatured(attempt + 1), 800);
        } else if (!cancelled) {
          setFeatured([]);
        }
      }
    };
    loadFeatured();

    Promise.all([
      apiFetch<HeroBanner[]>("/banners").catch(() => [] as HeroBanner[]),
      apiFetch<{ enabled: boolean }>("/banners/default-status").catch(() => ({ enabled: true })),
    ]).then(([list, defaultStatus]) => {
      if (defaultStatus.enabled) {
        setBanners([FALLBACK_BANNER, ...list]);
      } else {
        setBanners(list);
        setActiveIdx(0);
      }
    });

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

  const current = banners[activeIdx] || banners[0] || null;
  const isIvory = current?.bg_variant === "IVORY";
  const heroBg =
    current?.bg_variant === "DEEP_MAROON"
      ? "bg-deep-maroon text-ivory-silk"
      : isIvory
      ? "bg-ivory-silk text-charcoal-ink border-b border-antique-gold/40"
      : "bg-kanjeevaram-maroon text-ivory-silk";

  return (
    <div>
      {/* Customizable Multi-Banner Royal Heritage Hero */}
      {current && (
      <div className="px-3 sm:px-5 mt-3">
      <section
        className={`max-w-[1440px] mx-auto rounded border border-antique-gold/40 relative overflow-hidden transition-colors duration-500 ${heroBg}`}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <div className="px-4 sm:px-8 py-8 sm:py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-center">
          <div className="min-w-0 order-2 lg:order-1">
            {current.badge_text && (
              <span
                className={`inline-flex items-center gap-2 px-3 py-1 rounded border text-[11px] uppercase tracking-widest mb-3 sm:mb-4 ${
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
      </section>
      </div>
      )}

      {/* Standalone Scrolling Heritage Marquee */}
      <div className="px-3 sm:px-5 mt-3">
        <div className="max-w-[1440px] mx-auto rounded border border-antique-gold/40 bg-kanjeevaram-maroon py-2.5 overflow-hidden">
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
      </div>

      {/* Shop by Occasion & Weave Quick Strip */}
      <div className="px-3 sm:px-5 mt-3">
      <section className="max-w-[1440px] mx-auto rounded bg-sandstone-card/55 border border-antique-gold/30">
        <div className="px-4 sm:px-6 py-3 relative flex items-center">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollCurated(-1)}
              aria-label="Scroll curated edits left"
              className="absolute left-1.5 sm:left-3 z-10 w-7 h-7 rounded-full bg-ivory-silk/95 border border-antique-gold text-kanjeevaram-maroon shadow-sm flex items-center justify-center hover:bg-kanjeevaram-maroon hover:text-ivory-silk transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div
            ref={curatedRef}
            onScroll={updateCuratedArrows}
            className={`flex items-center gap-2 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              canScrollLeft ? "pl-8" : ""
            } ${canScrollRight ? "pr-8" : ""}`}
          >
            <span className="text-[11px] uppercase tracking-widest text-muted-bronze font-semibold shrink-0 mr-1">
              Curated Edits:
            </span>
            {[
              { label: "All Heirloom Sarees", href: "/collections" },
              { label: "Kanchipuram Korvai", href: "/collections?weave_type=Korvai" },
              { label: "Banarasi Kadwa", href: "/collections?weave_type=Kadhua" },
              { label: "Silk Mark Certified", href: "/collections?silk_mark=true" },
              { label: "Pure Gold & Silver Zari", href: "/collections?zari_grade=2G%20Tested%20Pure%20Silver%20Zari" },
              { label: "Bespoke Trousseau", href: "/bespoke" },
            ].map((pill) => (
              <Link
                key={pill.label}
                href={pill.href}
                className="shrink-0 px-3.5 py-1.5 rounded text-xs font-medium bg-ivory-silk border border-antique-gold/50 text-kanjeevaram-maroon hover:bg-kanjeevaram-maroon hover:text-ivory-silk hover:border-kanjeevaram-maroon transition"
              >
                {pill.label}
              </Link>
            ))}
          </div>
          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollCurated(1)}
              aria-label="Scroll curated edits right"
              className="absolute right-1.5 sm:right-3 z-10 w-7 h-7 rounded-full bg-ivory-silk/95 border border-antique-gold text-kanjeevaram-maroon shadow-sm flex items-center justify-center hover:bg-kanjeevaram-maroon hover:text-ivory-silk transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>
      </div>

      {/* Featured Limited Weaves */}
      {featured.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-3 sm:px-5 pt-10 sm:pt-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-7 gap-4">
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

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {featured.map((item) => {
              const primaryImg = item.media?.[0]?.url || null;
              const secondaryImg = item.media?.find(
                (m, idx) => idx > 0 && m.media_type !== "DRAPE_VIDEO"
              )?.url;

              return (
                <Link
                  key={item.id}
                  href={`/products/${item.slug}`}
                  className="group bg-sandstone-card border border-antique-gold/45 rounded-lg overflow-hidden hover:border-kanjeevaram-maroon hover:shadow-md transition"
                >
                  <div className="relative aspect-[4/5] overflow-hidden bg-ivory-silk">
                    <HeritageImage
                      src={primaryImg}
                      alt={item.title}
                      label={item.weave_type}
                      className={`w-full h-full object-cover transition duration-500 ${
                        secondaryImg ? "group-hover:opacity-0" : "group-hover:scale-105"
                      }`}
                    />
                    {secondaryImg && (
                      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 group-hover:scale-105 transition duration-500 pointer-events-none">
                        <HeritageImage
                          src={secondaryImg}
                          alt={`${item.title} weave detail`}
                          label={item.weave_type}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    {item.stock_qty < 10 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-semibold uppercase rounded border bg-ivory-silk/95 text-kanjeevaram-maroon border-antique-gold">
                        {item.stock_qty} left
                      </span>
                    )}
                    {item.loom_hours && (
                      <span className="inline-flex items-center gap-1 absolute bottom-2 left-2 px-2 py-0.5 text-[10px] font-medium rounded bg-charcoal-ink/75 text-ivory-silk backdrop-blur-sm tabular-nums">
                        <Clock className="w-3 h-3 text-gold-shimmer shrink-0" />
                        {item.loom_hours}h
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 sm:p-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="text-[10px] sm:text-[11px] text-kanjeevaram-maroon font-medium truncate">
                        {item.weaver.cluster_region} &bull; {item.weave_type}
                      </p>
                      {item.silk_mark_certified && (
                        <span className="hidden sm:inline-block text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-antique-gold/20 text-kanjeevaram-maroon font-semibold shrink-0">
                          Silk Mark
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-sm sm:text-base font-bold text-charcoal-ink mt-1 group-hover:text-kanjeevaram-maroon line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    <div className="mt-1.5 flex items-center justify-between">
                      <p className="font-semibold text-xs sm:text-sm text-kanjeevaram-maroon tabular-nums">
                        {formatINR(item.base_price)}
                      </p>
                      <span className="text-[10px] font-medium text-muted-bronze group-hover:text-kanjeevaram-maroon inline-flex items-center gap-0.5">
                        View <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Contrast Heritage Provenance Band */}
      <div className="px-3 sm:px-5 mt-14">
      <section className="max-w-[1440px] mx-auto rounded bg-kanjeevaram-maroon text-ivory-silk border border-antique-gold/50">
        <div className="px-4 sm:px-8 py-10 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Award,
              title: "100% Silk Mark Certified",
              desc: "Verified pure mulberry & katan silk with tested zari.",
            },
            {
              icon: Clock,
              title: "180+ Loom Hours",
              desc: "Handwoven on traditional pit looms—never power-loomed.",
            },
            {
              icon: Landmark,
              title: "Direct Weaver Guilds",
              desc: "Transparent provenance & fair direct ledger payouts.",
            },
            {
              icon: ShieldCheck,
              title: "Silk Mark Certified",
              desc: "Authentic handwoven pure silk with insured pan-India delivery.",
            },
          ].map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="space-y-2">
                <div className="w-9 h-9 rounded-full bg-deep-maroon border border-antique-gold/50 flex items-center justify-center text-gold-shimmer">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="font-serif text-base sm:text-lg font-bold text-gold-shimmer">
                  {pillar.title}
                </h3>
                <p className="text-xs text-ivory-silk/80 leading-relaxed">{pillar.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
      </div>

      {/* Weaver Cluster Spotlight — Editorial Photography Cards */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 pt-8 pb-6">
        <OrnateDivider label="Invite-Only Loom Clusters" />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
              Crafted by Master Guilds
            </h2>
            <p className="text-xs sm:text-sm text-muted-bronze mt-1">
              Explore regional heirloom traditions curated directly from India&apos;s finest weaving clusters.
            </p>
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
              image:
                "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80",
            },
            {
              cluster: "Madanpura, Varanasi",
              weave: "Kadwa Jangla Katan",
              desc: "Zero-float reverse motifs painstakingly brocaded over 200+ loom hours.",
              slug: "banarasi-katan",
              image:
                "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=80",
            },
            {
              cluster: "Chanderi & Bhagalpur",
              weave: "Heritage Tussar & Tissue",
              desc: "Featherweight handspun silk-cotton drapes with subtle antique gold selvedges.",
              slug: "heritage-tussar",
              image:
                "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=80",
            },
          ].map((item) => (
            <Link
              key={item.slug}
              href={`/collections?category=${item.slug}`}
              className="group relative rounded-xl overflow-hidden border border-antique-gold/50 min-h-[320px] sm:min-h-[360px] flex items-end shadow-sm hover:border-kanjeevaram-maroon transition"
            >
              <img
                src={item.image}
                alt={item.weave}
                className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-deep-maroon/95 via-kanjeevaram-maroon/55 to-transparent" />
              <div className="relative z-10 p-6 text-ivory-silk space-y-1.5">
                <p className="text-[11px] uppercase tracking-widest text-gold-shimmer font-semibold">
                  {item.cluster}
                </p>
                <h3 className="font-serif text-2xl font-bold">{item.weave}</h3>
                <p className="text-xs text-ivory-silk/85 leading-relaxed">{item.desc}</p>
                <span className="inline-flex items-center gap-1 pt-2 text-xs font-semibold text-antique-gold group-hover:translate-x-1 transition">
                  Explore Collection <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Bespoke Commission Split Editorial Feature */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 pb-12">
        <OrnateDivider label="Bespoke Atelier" />
        <div className="bg-sandstone-card border border-antique-gold rounded-2xl overflow-hidden grid lg:grid-cols-12 items-stretch shadow-sm">
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full">
            <img
              src="https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=80"
              alt="Atelier Live Bespoke Silk Consultation"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-deep-maroon/80 via-transparent to-transparent" />
            <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded bg-ivory-silk/95 text-kanjeevaram-maroon text-[11px] font-semibold border border-antique-gold">
              <Video className="w-3.5 h-3.5" />
              Atelier Live • Video &amp; Chat
            </span>
          </div>

          <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kanjeevaram-maroon mb-2">
                <Sparkles className="w-4 h-4 text-antique-gold" />
                Custom Bridal Trousseau &amp; Archive Recreations
              </div>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon leading-tight">
                Commission a Saree Woven Exclusively for Your Story
              </h2>
              <p className="mt-3 text-sm text-charcoal-ink/80 leading-relaxed">
                Share your occasion, color palette, and design inspiration photos. Connect with our
                textile designers in Atelier Live to finalize motifs, fall/pico/kuchu, and a custom
                loom timeline.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              {[
                { step: "01", title: "Share Palette", desc: "Upload inspiration & choose silk" },
                { step: "02", title: "Live Designer Call", desc: "Finalize motifs & zari in real time" },
                { step: "03", title: "Loomed for You", desc: "Track weaving to insured delivery" },
              ].map((s) => (
                <div
                  key={s.step}
                  className="p-3 rounded-lg bg-ivory-silk border border-antique-gold/40"
                >
                  <p className="text-[10px] font-bold text-antique-gold tracking-widest">
                    STEP {s.step}
                  </p>
                  <p className="font-serif text-base font-bold text-kanjeevaram-maroon mt-0.5">
                    {s.title}
                  </p>
                  <p className="text-[11px] text-muted-bronze mt-0.5">{s.desc}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/bespoke"
                className="px-6 py-3 bg-kanjeevaram-maroon text-ivory-silk font-semibold text-xs sm:text-sm rounded hover:bg-deep-maroon transition inline-flex items-center gap-2"
              >
                Start Bespoke Wizard <ArrowRight className="w-4 h-4 text-gold-shimmer" />
              </Link>
              <Link
                href="/collections"
                className="px-5 py-3 border border-antique-gold text-kanjeevaram-maroon font-medium text-xs sm:text-sm rounded hover:bg-ivory-silk transition"
              >
                Explore Ready Editions
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
