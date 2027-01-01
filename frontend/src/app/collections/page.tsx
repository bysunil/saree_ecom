"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { apiFetch, formatINR } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { HeritageImage } from "@/components/HeritageImage";
import { SlidersHorizontal, Sparkles, X, ArrowUpDown, Search, Copy, Check, Heart, Clock } from "lucide-react";

interface ProductCard {
  id: string;
  sku: string;
  title: string;
  slug: string;
  weave_type: string;
  fabric: string;
  zari_grade?: string;
  color_primary?: string;
  border_type?: string;
  description?: string;
  silk_mark_certified?: boolean;
  loom_hours?: number;
  base_price: number;
  stock_qty: number;
  status: "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT";
  weaver: { name: string; cluster_region: string };
  category: { name: string; slug: string };
  media: { url: string; media_type: string }[];
}

const CATEGORIES = [
  { label: "Kanchipuram Silk", slug: "kanchipuram-silk" },
  { label: "Banarasi Katan", slug: "banarasi-katan" },
  { label: "Heritage Tussar", slug: "heritage-tussar" },
];

const WEAVE_OPTIONS = ["Korvai", "Kadwa", "Petni", "Jangla", "Tissue"];
const FABRIC_OPTIONS = ["Mulberry Silk", "Katan Silk", "Tussar Silk", "Silk Cotton"];
const COLOR_OPTIONS = ["Crimson", "Maroon", "Emerald", "Ivory", "Gold", "Black"];
const ZARI_OPTIONS = ["2G", "Silver", "Gold-Dipped", "Tested Zari"];
const BORDER_OPTIONS = ["Temple", "Korvai", "Rudraksham", "Zari", "Meenakari"];
const PRICE_RANGES = [
  { id: "under-20k", label: "Under ₹20,000", min: 0, max: 19999 },
  { id: "20k-35k", label: "₹20,000 – ₹35,000", min: 20000, max: 35000 },
  { id: "above-35k", label: "₹35,000 & Above", min: 35001, max: 9999999 },
];

function _splitParam(val: string | null): string[] {
  if (!val) return [];
  return val
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function CollectionsInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { wishlistIds, toggleWishlist } = useStore();
  const { user } = useStore();
  const isAdmin = Boolean(user && ["DESIGNER", "OPS_ADMIN", "SUPER_ADMIN"].includes(user.role));
  const [copiedQuery, setCopiedQuery] = useState(false);
  const urlQuery = searchParams.get("q") || "";
  const initialCat = searchParams.get("category") || "";

  const PAGE_SIZE = 12;
  const [products, setProducts] = useState<ProductCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);
  const [activeFilterTab, setActiveFilterTab] = useState<
    "availability" | "collection" | "weave" | "fabric" | "color" | "zari" | "border" | "price"
  >("availability");

  // Filter states (hydrated from URL query params so hero banners / sale links pre-apply filters)
  const [searchInput, setSearchInput] = useState(urlQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [selectedWeaves, setSelectedWeaves] = useState<string[]>(() => _splitParam(searchParams.get("weave")));
  const [selectedFabrics, setSelectedFabrics] = useState<string[]>(() => _splitParam(searchParams.get("fabric")));
  const [selectedColors, setSelectedColors] = useState<string[]>(() => _splitParam(searchParams.get("color")));
  const [selectedZari, setSelectedZari] = useState<string[]>(() => _splitParam(searchParams.get("zari")));
  const [selectedBorders, setSelectedBorders] = useState<string[]>(() => _splitParam(searchParams.get("border")));
  const [silkMarkOnly, setSilkMarkOnly] = useState(() => searchParams.get("silk_mark") === "true");
  const [selectedPriceRange, setSelectedPriceRange] = useState<string>("");
  const [customMin, setCustomMin] = useState<string>(() => searchParams.get("min_price") || "");
  const [customMax, setCustomMax] = useState<string>(() => searchParams.get("max_price") || "");
  const [availability, setAvailability] = useState<"all" | "active" | "archive">(() => {
    const av = searchParams.get("availability");
    return av === "active" || av === "archive" ? av : "all";
  });
  const [sortBy, setSortBy] = useState<"newest" | "price-asc" | "price-desc" | "loom-desc">(() => {
    const s = searchParams.get("sort");
    return s === "price-asc" || s === "price-desc" || s === "loom-desc" ? s : "newest";
  });

  useEffect(() => {
    setSearchInput(urlQuery);
    setSelectedCategory(searchParams.get("category") || "");
    setSelectedWeaves(_splitParam(searchParams.get("weave")));
    setSelectedFabrics(_splitParam(searchParams.get("fabric")));
    setSelectedColors(_splitParam(searchParams.get("color")));
    setSelectedZari(_splitParam(searchParams.get("zari")));
    setSelectedBorders(_splitParam(searchParams.get("border")));
    setSilkMarkOnly(searchParams.get("silk_mark") === "true");
    setCustomMin(searchParams.get("min_price") || "");
    setCustomMax(searchParams.get("max_price") || "");
    const av = searchParams.get("availability");
    setAvailability(av === "active" || av === "archive" ? av : "all");
    const s = searchParams.get("sort");
    setSortBy(s === "price-asc" || s === "price-desc" || s === "loom-desc" ? s : "newest");
  }, [urlQuery, searchParams]);

  const buildApiParams = useCallback(
    (offset: number) => {
      const params = new URLSearchParams();
      params.set("availability", availability);
      params.set("sort", sortBy);
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));
      if (selectedCategory) params.set("category", selectedCategory);
      if (searchInput.trim()) params.set("q", searchInput.trim());
      if (selectedWeaves.length > 0) params.set("weave_type", selectedWeaves.join(","));
      if (selectedFabrics.length > 0) params.set("fabric", selectedFabrics.join(","));
      if (selectedColors.length > 0) params.set("color", selectedColors.join(","));
      if (selectedZari.length > 0) params.set("zari", selectedZari.join(","));
      if (selectedBorders.length > 0) params.set("border", selectedBorders.join(","));
      if (silkMarkOnly) params.set("silk_mark", "true");

      const rangeObj = PRICE_RANGES.find((r) => r.id === selectedPriceRange);
      const minPrice = customMin ? Number(customMin) : rangeObj?.min;
      const maxPrice = customMax ? Number(customMax) : rangeObj?.max;
      if (minPrice !== undefined && minPrice > 0) params.set("price_min", String(minPrice));
      if (maxPrice !== undefined) params.set("price_max", String(maxPrice));
      return params;
    },
    [
      availability,
      sortBy,
      selectedCategory,
      searchInput,
      selectedWeaves,
      selectedFabrics,
      selectedColors,
      selectedZari,
      selectedBorders,
      silkMarkOnly,
      selectedPriceRange,
      customMin,
      customMax,
    ]
  );

  // Initial / filter-change DB fetch
  useEffect(() => {
    setLoading(true);
    const params = buildApiParams(0);
    apiFetch<ProductCard[]>(`/products?${params.toString()}`)
      .then((list) => {
        setProducts(list);
        setHasMore(list.length === PAGE_SIZE);
      })
      .catch(() => {
        setProducts([]);
        setHasMore(false);
      })
      .finally(() => setLoading(false));
  }, [buildApiParams]);

  // Lazy load next page from DB
  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    const params = buildApiParams(products.length);
    apiFetch<ProductCard[]>(`/products?${params.toString()}`)
      .then((nextBatch) => {
        setProducts((prev) => [...prev, ...nextBatch]);
        setHasMore(nextBatch.length === PAGE_SIZE);
      })
      .catch(() => setHasMore(false))
      .finally(() => setLoadingMore(false));
  }, [loading, loadingMore, hasMore, buildApiParams, products.length]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const toggleItem = (list: string[], setList: (v: string[]) => void, value: string) => {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const handleTopSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    router.push(q ? `/collections?q=${encodeURIComponent(q)}` : "/collections");
  };

  const clearAllFilters = () => {
    setSearchInput("");
    setSelectedCategory("");
    setSelectedWeaves([]);
    setSelectedFabrics([]);
    setSelectedColors([]);
    setSelectedZari([]);
    setSelectedBorders([]);
    setSilkMarkOnly(false);
    setSelectedPriceRange("");
    setCustomMin("");
    setCustomMax("");
    setAvailability("all");
    setSortBy("newest");
    if (urlQuery) router.push("/collections");
  };

  const buildShareableQuery = () => {
    const p = new URLSearchParams();
    if (searchInput.trim()) p.set("q", searchInput.trim());
    if (selectedCategory) p.set("category", selectedCategory);
    if (selectedWeaves.length > 0) p.set("weave", selectedWeaves.join(","));
    if (selectedFabrics.length > 0) p.set("fabric", selectedFabrics.join(","));
    if (selectedColors.length > 0) p.set("color", selectedColors.join(","));
    if (selectedZari.length > 0) p.set("zari", selectedZari.join(","));
    if (selectedBorders.length > 0) p.set("border", selectedBorders.join(","));
    if (silkMarkOnly) p.set("silk_mark", "true");
    const rangeObj = PRICE_RANGES.find((r) => r.id === selectedPriceRange);
    const minPrice = customMin ? Number(customMin) : rangeObj?.min;
    const maxPrice = customMax ? Number(customMax) : rangeObj?.max;
    if (minPrice !== undefined && minPrice > 0) p.set("min_price", String(minPrice));
    if (maxPrice !== undefined) p.set("max_price", String(maxPrice));
    if (availability !== "all") p.set("availability", availability);
    if (sortBy !== "newest") p.set("sort", sortBy);
    return p.toString();
  };

  const handleCopyBannerQuery = async () => {
    const q = buildShareableQuery();
    await navigator.clipboard.writeText(q);
    setCopiedQuery(true);
    setTimeout(() => setCopiedQuery(false), 2500);
  };

  const filteredProducts = products;

  const activeFilterCount =
    (selectedCategory ? 1 : 0) +
    selectedWeaves.length +
    selectedFabrics.length +
    selectedColors.length +
    selectedZari.length +
    selectedBorders.length +
    (silkMarkOnly ? 1 : 0) +
    (selectedPriceRange || customMin || customMax ? 1 : 0) +
    (availability !== "all" ? 1 : 0) +
    (searchInput.trim() ? 1 : 0);

  const FilterPanel = (
    <div className="pr-2 space-y-5 text-xs">
      <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
        <span className="font-serif text-xl font-bold text-kanjeevaram-maroon">Filters</span>
        <button
          onClick={clearAllFilters}
          disabled={activeFilterCount === 0}
          className="text-xs text-kanjeevaram-maroon underline hover:text-maroon-deep disabled:opacity-40 disabled:no-underline"
        >
          Clear All {activeFilterCount > 0 && `(${activeFilterCount})`}
        </button>
      </div>

      {/* Availability */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Availability</span>
          {(availability !== "all" || silkMarkOnly) && (
            <span className="text-kanjeevaram-maroon tabular-nums">
              ({(availability !== "all" ? 1 : 0) + (silkMarkOnly ? 1 : 0)})
            </span>
          )}
        </p>
        <div className="space-y-1.5">
          {[
            { id: "all", label: "All Editions (Incl. Archive)" },
            { id: "active", label: "Available Now (1-of-1)" },
            { id: "archive", label: "Sold Archive Only" },
          ].map((opt) => (
            <label key={opt.id} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="availability"
                checked={availability === opt.id}
                onChange={() => setAvailability(opt.id as typeof availability)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Collection */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Collection</span>
          {selectedCategory && (
            <span className="text-kanjeevaram-maroon tabular-nums">(1)</span>
          )}
        </p>
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="category"
              checked={selectedCategory === ""}
              onChange={() => setSelectedCategory("")}
              className="accent-kanjeevaram-maroon"
            />
            <span>All Collections</span>
          </label>
          {CATEGORIES.map((cat) => (
            <label key={cat.slug} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="category"
                checked={selectedCategory === cat.slug}
                onChange={() => setSelectedCategory(cat.slug)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{cat.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Weave Technique */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Weave Technique</span>
          {selectedWeaves.length > 0 && (
            <span className="text-kanjeevaram-maroon tabular-nums">({selectedWeaves.length})</span>
          )}
        </p>
        <div className="space-y-1.5">
          {WEAVE_OPTIONS.map((w) => (
            <label key={w} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedWeaves.includes(w)}
                onChange={() => toggleItem(selectedWeaves, setSelectedWeaves, w)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{w}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Fabric */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Pure Fabric</span>
          {selectedFabrics.length > 0 && (
            <span className="text-kanjeevaram-maroon tabular-nums">({selectedFabrics.length})</span>
          )}
        </p>
        <div className="space-y-1.5">
          {FABRIC_OPTIONS.map((f) => (
            <label key={f} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedFabrics.includes(f)}
                onChange={() => toggleItem(selectedFabrics, setSelectedFabrics, f)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{f}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Color & Tone */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Color &amp; Tone</span>
          {selectedColors.length > 0 && (
            <span className="text-kanjeevaram-maroon tabular-nums">({selectedColors.length})</span>
          )}
        </p>
        <div className="space-y-1.5">
          {COLOR_OPTIONS.map((c) => (
            <label key={c} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedColors.includes(c)}
                onChange={() => toggleItem(selectedColors, setSelectedColors, c)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{c}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Zari Grade */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Zari Grade</span>
          {selectedZari.length > 0 && (
            <span className="text-kanjeevaram-maroon tabular-nums">({selectedZari.length})</span>
          )}
        </p>
        <div className="space-y-1.5">
          {ZARI_OPTIONS.map((z) => (
            <label key={z} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedZari.includes(z)}
                onChange={() => toggleItem(selectedZari, setSelectedZari, z)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{z}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Border Style */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Border Style</span>
          {selectedBorders.length > 0 && (
            <span className="text-kanjeevaram-maroon tabular-nums">({selectedBorders.length})</span>
          )}
        </p>
        <div className="space-y-1.5">
          {BORDER_OPTIONS.map((b) => (
            <label key={b} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedBorders.includes(b)}
                onChange={() => toggleItem(selectedBorders, setSelectedBorders, b)}
                className="accent-kanjeevaram-maroon"
              />
              <span>{b}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Silk Mark */}
      <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-outline-subtle">
        <input
          type="checkbox"
          checked={silkMarkOnly}
          onChange={(e) => setSilkMarkOnly(e.target.checked)}
          className="accent-kanjeevaram-maroon"
        />
        <span className="font-medium">Silk Mark Certified Only</span>
      </label>

      {/* Price Range */}
      <div>
        <p className="font-semibold uppercase tracking-wider text-muted-bronze mb-2 flex items-center justify-between">
          <span>Price Range (₹)</span>
          {(selectedPriceRange || customMin || customMax) && (
            <span className="text-kanjeevaram-maroon tabular-nums">(1)</span>
          )}
        </p>
        <div className="space-y-1.5 mb-2.5">
          {PRICE_RANGES.map((r) => (
            <label key={r.id} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="priceRange"
                checked={selectedPriceRange === r.id}
                onChange={() => {
                  setSelectedPriceRange(r.id);
                  setCustomMin("");
                  setCustomMax("");
                }}
                className="accent-kanjeevaram-maroon"
              />
              <span>{r.label}</span>
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            placeholder="Min ₹"
            value={customMin}
            onChange={(e) => {
              setCustomMin(e.target.value);
              setSelectedPriceRange("");
            }}
            className="px-2 py-1.5 rounded border border-outline-subtle bg-ivory-silk text-xs tabular-nums"
          />
          <input
            type="number"
            placeholder="Max ₹"
            value={customMax}
            onChange={(e) => {
              setCustomMax(e.target.value);
              setSelectedPriceRange("");
            }}
            className="px-2 py-1.5 rounded border border-outline-subtle bg-ivory-silk text-xs tabular-nums"
          />
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 pt-6 pb-24 lg:py-10">
        {/* Top Search Bar on Collections Page */}
        <form
          onSubmit={handleTopSearch}
          className="mb-6 flex items-center gap-2 bg-ivory-silk border border-outline-subtle rounded-lg px-3.5 py-2.5 focus-within:border-kanjeevaram-maroon focus-within:ring-2 focus-within:ring-kanjeevaram-maroon/20 transition"
        >
          <Search className="w-4 h-4 text-kanjeevaram-maroon shrink-0" />
          <input
            id="collections-search"
            name="q"
            type="text"
            aria-label="Search sarees"
            placeholder="Search sarees, silk, or color..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full bg-transparent outline-none text-xs sm:text-sm text-charcoal-ink placeholder:text-muted-bronze"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                if (urlQuery) router.push("/collections");
              }}
              className="text-muted-bronze hover:text-kanjeevaram-maroon"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            className="px-4 py-1.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-medium shrink-0"
          >
            Search
          </button>
        </form>

        {/* Header & Desktop Sort Bar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-outline-subtle pb-5 mb-6">
          <div>
            <p className="text-xs uppercase tracking-widest text-kanjeevaram-maroon font-semibold">
              Handloom Collection
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon mt-1">
              All Sarees
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-bronze tabular-nums">
              Showing {filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"}
            </span>

            <HeritageSelect
              value={sortBy}
              onChange={(val) => setSortBy(val as typeof sortBy)}
              className="hidden lg:block w-56"
              buttonClassName="bg-sandstone-card border-outline-subtle font-medium"
              options={[
                { value: "newest", label: "Sort: Featured & Newest" },
                { value: "price-asc", label: "Price: Low to High" },
                { value: "price-desc", label: "Price: High to Low" },
                { value: "loom-desc", label: "Most Detailed Craftsmanship" },
              ]}
            />
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {searchInput.trim() && (
              <button
                onClick={() => {
                  setSearchInput("");
                  if (urlQuery) router.push("/collections");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Search: &ldquo;{searchInput}&rdquo;
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedCategory && (
              <button
                onClick={() => setSelectedCategory("")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                {CATEGORIES.find((c) => c.slug === selectedCategory)?.label}
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedWeaves.map((w) => (
              <button
                key={w}
                onClick={() => toggleItem(selectedWeaves, setSelectedWeaves, w)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Weave: {w}
                <X className="w-3 h-3" />
              </button>
            ))}
            {selectedFabrics.map((f) => (
              <button
                key={f}
                onClick={() => toggleItem(selectedFabrics, setSelectedFabrics, f)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Fabric: {f}
                <X className="w-3 h-3" />
              </button>
            ))}
            {selectedColors.map((c) => (
              <button
                key={c}
                onClick={() => toggleItem(selectedColors, setSelectedColors, c)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Color: {c}
                <X className="w-3 h-3" />
              </button>
            ))}
            {selectedZari.map((z) => (
              <button
                key={z}
                onClick={() => toggleItem(selectedZari, setSelectedZari, z)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Zari: {z}
                <X className="w-3 h-3" />
              </button>
            ))}
            {selectedBorders.map((b) => (
              <button
                key={b}
                onClick={() => toggleItem(selectedBorders, setSelectedBorders, b)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Border: {b}
                <X className="w-3 h-3" />
              </button>
            ))}
            {silkMarkOnly && (
              <button
                onClick={() => setSilkMarkOnly(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                Silk Mark
                <X className="w-3 h-3" />
              </button>
            )}
            {(selectedPriceRange || customMin || customMax) && (
              <button
                onClick={() => {
                  setSelectedPriceRange("");
                  setCustomMin("");
                  setCustomMax("");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                {PRICE_RANGES.find((r) => r.id === selectedPriceRange)?.label ||
                  `₹${customMin || 0} – ₹${customMax || "∞"}`}
                <X className="w-3 h-3" />
              </button>
            )}
            {availability !== "all" && (
              <button
                onClick={() => setAvailability("all")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sandstone-card border border-outline-subtle text-xs"
              >
                {availability === "active" ? "Available Now" : "Sold Archive Only"}
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={clearAllFilters}
              className="text-xs font-semibold text-kanjeevaram-maroon underline ml-1"
            >
              Clear All
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={handleCopyBannerQuery}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium hover:bg-deep-maroon transition"
              >
                {copiedQuery ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-gold-shimmer" />
                    Copied Query for Banner!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-gold-shimmer" />
                    Copy Banner Query
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Main Grid: Sticky Desktop Filter Sidebar + Product Grid */}
        <div className="grid lg:grid-cols-[240px_1fr] gap-6 items-start">
          <aside className="hidden lg:block lg:sticky lg:top-[68px] lg:self-start bg-ivory-silk border border-outline-subtle rounded-lg p-4 max-h-[calc(100vh-84px)] overflow-y-auto">
            {FilterPanel}
          </aside>

          <div>
            {loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <div
                    key={n}
                    className="h-64 sm:h-80 bg-sandstone-card animate-pulse rounded-lg"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="text-center py-20 bg-sandstone-card rounded-lg px-4">
                <p className="font-serif text-2xl text-kanjeevaram-maroon">
                  No sarees match your current filters
                </p>
                <p className="text-sm text-muted-bronze mt-2">
                  Try clearing some filters or commissioning a bespoke weave.
                </p>
                <button
                  onClick={clearAllFilters}
                  className="mt-5 px-5 py-2 bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium rounded"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-5">
                {filteredProducts.map((p, idx) => {
                  const img =
                    p.media?.[0]?.url ||
                    "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80";
                  const isArchived = p.status === "SOLD_ARCHIVE" || p.stock_qty === 0;
                  return (
                    <Link
                      key={p.id}
                      href={`/products/${p.slug}`}
                      style={{ "--stagger-index": Math.min(idx, 10) } as React.CSSProperties}
                      className="t-card-in t-press group bg-ivory-silk border border-outline-subtle rounded-lg overflow-hidden hover:border-kanjeevaram-maroon flex flex-col"
                    >
                      <div className="relative aspect-[4/5] overflow-hidden bg-sandstone-card">
                        <HeritageImage
                          src={p.media?.[0]?.url || null}
                          alt={p.title}
                          label={p.weave_type}
                          className={`w-full h-full object-cover group-hover:scale-105 transition duration-500 ${isArchived ? "opacity-80 grayscale-[20%]" : ""
                            }`}
                        />
                        {(isArchived || p.stock_qty < 10) && (
                          <span
                            className={`absolute top-2 left-2 sm:top-3 sm:left-3 px-1.5 sm:px-2.5 py-0.5 sm:py-1 text-[9px] sm:text-[11px] font-semibold tracking-wider rounded border ${isArchived
                              ? "bg-charcoal-ink/90 text-antique-gold border-antique-gold"
                              : "bg-ivory-silk/95 text-kanjeevaram-maroon border-antique-gold"
                              }`}
                          >
                            {isArchived ? "Archived" : `${p.stock_qty} left`}
                          </span>
                        )}
                        {p.loom_hours ? (
                          <span className="inline-flex items-center gap-1 absolute bottom-2 left-2 sm:bottom-3 sm:left-3 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium rounded bg-charcoal-ink/75 text-ivory-silk backdrop-blur-sm tabular-nums">
                            <Clock className="w-3 h-3 text-gold-shimmer shrink-0" />
                            {p.loom_hours}h
                          </span>
                        ) : null}
                        <button
                          type="button"
                          aria-label={wishlistIds.includes(p.id) ? "Remove from wishlist" : "Add to wishlist"}
                          onClick={async (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const ok = await toggleWishlist(p.id);
                            if (!ok) router.push("/login?next=/collections");
                          }}
                          className="absolute top-2 right-2 sm:top-3 sm:right-3 w-8 h-8 rounded-full bg-ivory-silk/90 border border-outline-subtle flex items-center justify-center text-kanjeevaram-maroon hover:bg-ivory-silk transition shadow-sm"
                        >
                          <Heart
                            className={`ico-heart w-4 h-4 ${wishlistIds.includes(p.id) ? "fill-kanjeevaram-maroon" : ""
                              }`}
                          />
                        </button>
                      </div>

                      <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-[10px] sm:text-xs text-kanjeevaram-maroon font-medium truncate">
                            {p.weaver.cluster_region} &bull; {p.weave_type}
                          </p>
                          <h2 className="font-serif text-sm sm:text-xl font-bold text-charcoal-ink mt-0.5 sm:mt-1 group-hover:text-kanjeevaram-maroon line-clamp-2">
                            {p.title}
                          </h2>
                        </div>

                        <div className="mt-2 sm:mt-4 pt-2 sm:pt-3 border-t border-outline-subtle flex items-center justify-between gap-1">
                          <span className="font-semibold text-xs sm:text-base text-kanjeevaram-maroon tabular-nums">
                            {formatINR(p.base_price)}
                          </span>
                          {isArchived ? (
                            <span className="hidden sm:flex text-xs font-medium text-kanjeevaram-maroon items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5" />
                              Request Similar
                            </span>
                          ) : (
                            <span className="hidden sm:inline text-xs text-muted-bronze truncate max-w-[50%]">
                              {p.fabric}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {/* Lazy Loading Sentinel & Load More Button */}
            {hasMore && (
              <div ref={loadMoreRef} className="mt-8 text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="px-6 py-2.5 border border-antique-gold bg-sandstone-card text-kanjeevaram-maroon rounded text-xs font-semibold hover:bg-parchment-hover hover:border-kanjeevaram-maroon hover:shadow-sm transition disabled:opacity-60"
                >
                  {loadingMore ? "Loading more weaves..." : "Load More Weaves"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Bottom Sort Sheet */}
      {mobileSortOpen && (
        <div
          className="t-backdrop-in lg:hidden fixed inset-0 z-[60] bg-charcoal-ink/50 flex items-end"
          onClick={() => setMobileSortOpen(false)}
        >
          <div
            className="t-sheet-up w-full bg-ivory-silk border-t border-antique-gold rounded-t-xl p-5 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-2 mb-2">
              <span className="font-serif text-xl font-bold text-kanjeevaram-maroon">Sort By</span>
              <button onClick={() => setMobileSortOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {[
              { id: "newest", label: "Featured & Newest" },
              { id: "price-asc", label: "Price: Low to High" },
              { id: "price-desc", label: "Price: High to Low" },
              { id: "loom-desc", label: "Most Detailed Craftsmanship" },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setSortBy(opt.id as typeof sortBy);
                  setMobileSortOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded text-xs font-medium ${sortBy === opt.id
                  ? "bg-kanjeevaram-maroon text-gold-shimmer"
                  : "bg-sandstone-card text-charcoal-ink"
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Split-Pane Filter Sheet (Left: Types | Right: Options) */}
      {mobileFiltersOpen && (
        <div className="t-sheet-up lg:hidden fixed inset-0 z-[60] bg-ivory-silk flex flex-col">
          {/* Top Bar: Filters Title & Close */}
          <div className="px-4 py-3.5 border-b border-outline-subtle bg-sandstone-card flex items-center justify-between shrink-0">
            <span className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Filters
            </span>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              aria-label="Close filters"
              className="p-1 text-charcoal-ink"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 2-Column Split: Filter Types Left | Options Right */}
          <div className="flex-1 grid grid-cols-[138px_1fr] overflow-hidden">
            <div className="bg-sandstone-card border-r border-outline-subtle overflow-y-auto">
              {[
                {
                  id: "availability",
                  label: "Availability",
                  count: (availability !== "all" ? 1 : 0) + (silkMarkOnly ? 1 : 0),
                },
                {
                  id: "collection",
                  label: "Collection",
                  count: selectedCategory ? 1 : 0,
                },
                { id: "weave", label: "Weave", count: selectedWeaves.length },
                { id: "fabric", label: "Fabric", count: selectedFabrics.length },
                { id: "color", label: "Color & Tone", count: selectedColors.length },
                { id: "zari", label: "Zari Grade", count: selectedZari.length },
                { id: "border", label: "Border Style", count: selectedBorders.length },
                {
                  id: "price",
                  label: "Price (₹)",
                  count: selectedPriceRange || customMin || customMax ? 1 : 0,
                },
              ].map((tab) => {
                const isSelected = activeFilterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilterTab(tab.id as typeof activeFilterTab)}
                    className={`w-full text-left px-3 py-4 text-xs font-medium border-b border-outline-subtle transition flex items-center justify-between gap-1 ${isSelected
                      ? "bg-ivory-silk text-kanjeevaram-maroon font-semibold border-l-2 border-l-kanjeevaram-maroon"
                      : "text-muted-bronze"
                      }`}
                  >
                    <span className="truncate">{tab.label}</span>
                    {tab.count > 0 && (
                      <span className="text-[11px] font-semibold text-kanjeevaram-maroon tabular-nums shrink-0">
                        ({tab.count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs bg-ivory-silk">
              {activeFilterTab === "availability" && (
                <div className="space-y-3">
                  {[
                    { id: "all", label: "All Editions (Incl. Archive)" },
                    { id: "active", label: "Available Now (1-of-1)" },
                    { id: "archive", label: "Sold Archive Only" },
                  ].map((opt) => (
                    <label key={opt.id} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="radio"
                        name="m_availability"
                        checked={availability === opt.id}
                        onChange={() => setAvailability(opt.id as typeof availability)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                  <label className="flex items-center gap-2.5 pt-3 border-t border-outline-subtle cursor-pointer">
                    <input
                      type="checkbox"
                      checked={silkMarkOnly}
                      onChange={(e) => setSilkMarkOnly(e.target.checked)}
                      className="accent-kanjeevaram-maroon"
                    />
                    <span className="font-medium">Silk Mark Certified Only</span>
                  </label>
                </div>
              )}

              {activeFilterTab === "collection" && (
                <div className="space-y-3">
                  <label className="flex items-center gap-2.5 py-1 cursor-pointer">
                    <input
                      type="radio"
                      name="m_category"
                      checked={selectedCategory === ""}
                      onChange={() => setSelectedCategory("")}
                      className="accent-kanjeevaram-maroon"
                    />
                    <span>All Collections</span>
                  </label>
                  {CATEGORIES.map((cat) => (
                    <label key={cat.slug} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="radio"
                        name="m_category"
                        checked={selectedCategory === cat.slug}
                        onChange={() => setSelectedCategory(cat.slug)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{cat.label}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterTab === "weave" && (
                <div className="space-y-3">
                  {WEAVE_OPTIONS.map((w) => (
                    <label key={w} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedWeaves.includes(w)}
                        onChange={() => toggleItem(selectedWeaves, setSelectedWeaves, w)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{w}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterTab === "fabric" && (
                <div className="space-y-3">
                  {FABRIC_OPTIONS.map((f) => (
                    <label key={f} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedFabrics.includes(f)}
                        onChange={() => toggleItem(selectedFabrics, setSelectedFabrics, f)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{f}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterTab === "color" && (
                <div className="space-y-3">
                  {COLOR_OPTIONS.map((c) => (
                    <label key={c} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedColors.includes(c)}
                        onChange={() => toggleItem(selectedColors, setSelectedColors, c)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterTab === "zari" && (
                <div className="space-y-3">
                  {ZARI_OPTIONS.map((z) => (
                    <label key={z} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedZari.includes(z)}
                        onChange={() => toggleItem(selectedZari, setSelectedZari, z)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{z}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterTab === "border" && (
                <div className="space-y-3">
                  {BORDER_OPTIONS.map((b) => (
                    <label key={b} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedBorders.includes(b)}
                        onChange={() => toggleItem(selectedBorders, setSelectedBorders, b)}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{b}</span>
                    </label>
                  ))}
                </div>
              )}

              {activeFilterTab === "price" && (
                <div className="space-y-3">
                  {PRICE_RANGES.map((r) => (
                    <label key={r.id} className="flex items-center gap-2.5 py-1 cursor-pointer">
                      <input
                        type="radio"
                        name="m_priceRange"
                        checked={selectedPriceRange === r.id}
                        onChange={() => {
                          setSelectedPriceRange(r.id);
                          setCustomMin("");
                          setCustomMax("");
                        }}
                        className="accent-kanjeevaram-maroon"
                      />
                      <span>{r.label}</span>
                    </label>
                  ))}
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <input
                      type="number"
                      placeholder="Min ₹"
                      value={customMin}
                      onChange={(e) => {
                        setCustomMin(e.target.value);
                        setSelectedPriceRange("");
                      }}
                      className="px-2.5 py-2 rounded border border-outline-subtle bg-sandstone-card text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      placeholder="Max ₹"
                      value={customMax}
                      onChange={(e) => {
                        setCustomMax(e.target.value);
                        setSelectedPriceRange("");
                      }}
                      className="px-2.5 py-2 rounded border border-outline-subtle bg-sandstone-card text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Floating Small Results Count Above Clear & Apply */}
          <div className="relative shrink-0">
            <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-charcoal-ink/85 text-ivory-silk text-[11px] font-medium shadow-md backdrop-blur-sm tabular-nums whitespace-nowrap">
              {filteredProducts.length} {filteredProducts.length === 1 ? "result" : "results"}
            </div>

            {/* Bottom Bar: Clear All on Left, Apply on Right */}
            <div className="px-4 py-3 border-t border-outline-subtle bg-sandstone-card flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-4 py-2.5 border border-kanjeevaram-maroon/50 text-kanjeevaram-maroon rounded text-xs font-semibold"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 max-w-[200px] py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold tabular-nums"
              >
                Apply{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Sort & Filter Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-ivory-silk border-t border-outline-subtle grid grid-cols-2 divide-x divide-outline-subtle">
        <button
          type="button"
          onClick={() => {
            setMobileFiltersOpen(false);
            setMobileSortOpen(true);
          }}
          className="py-3 flex items-center justify-center gap-2 text-xs font-semibold text-kanjeevaram-maroon hover:bg-sandstone-card"
        >
          <ArrowUpDown className="w-4 h-4" />
          Sort
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileSortOpen(false);
            setMobileFiltersOpen(true);
          }}
          className="py-3 flex items-center justify-center gap-2 text-xs font-semibold text-kanjeevaram-maroon hover:bg-sandstone-card"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Filter {activeFilterCount > 0 && `(${activeFilterCount})`}
        </button>
      </div>
    </>
  );
}

export default function CollectionsPage() {
  return (
    <Suspense fallback={<div className="max-w-[1440px] mx-auto p-10 text-sm">Loading collections...</div>}>
      <CollectionsInner />
    </Suspense>
  );
}
