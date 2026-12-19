"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, X, Search, SlidersHorizontal, Pencil } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";

interface Category {
  id: string;
  name: string;
  slug: string;
}

const ADMIN_PAGE_SIZE = 15;
const WEAVE_OPTIONS = ["Korvai", "Kadhua", "Jamdani", "Brocade", "Tissue", "Banarasi", "Patola"];
const FABRIC_OPTIONS = ["Pure Mulberry Silk", "Katan Silk", "Tussar Silk", "Organza Silk", "Georgette Silk"];
const COLOR_OPTIONS = ["Crimson", "Gold", "Maroon", "Emerald", "Ivory", "Peacock Blue", "Magenta", "Mustard"];
const ZARI_OPTIONS = ["Pure Gold Zari", "2G Tested Pure Silver Zari", "Tested Silver Zari", "Resham & Zari"];
const BORDER_OPTIONS = ["Temple Border", "Zari Korvai", "Meenakari", "Paithani Muniya", "Minimalist"];

interface AdminProduct {
  id: string;
  sku: string;
  title: string;
  slug: string;
  weave_type: string;
  base_price: number;
  stock_qty: number;
  status: "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT";
  weaver: { name: string };
  media: { url: string; media_type: string }[];
}

export default function AdminProductsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAvailability, setFilterAvailability] = useState("all");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterWeave, setFilterWeave] = useState("");
  const [filterFabric, setFilterFabric] = useState("");
  const [filterColor, setFilterColor] = useState("");
  const [filterZari, setFilterZari] = useState("");
  const [filterBorder, setFilterBorder] = useState("");
  const [filterSilkMark, setFilterSilkMark] = useState(false);
  const [filterMinPrice, setFilterMinPrice] = useState("");
  const [filterMaxPrice, setFilterMaxPrice] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingList, setLoadingList] = useState(false);

  const activeFilterCount =
    (filterAvailability !== "all" ? 1 : 0) +
    (filterCategory ? 1 : 0) +
    (filterWeave ? 1 : 0) +
    (filterFabric ? 1 : 0) +
    (filterColor ? 1 : 0) +
    (filterZari ? 1 : 0) +
    (filterBorder ? 1 : 0) +
    (filterSilkMark ? 1 : 0) +
    (filterMinPrice || filterMaxPrice ? 1 : 0);

  const clearFilters = () => {
    setSearchQuery("");
    setFilterAvailability("all");
    setFilterCategory("");
    setFilterWeave("");
    setFilterFabric("");
    setFilterColor("");
    setFilterZari("");
    setFilterBorder("");
    setFilterSilkMark(false);
    setFilterMinPrice("");
    setFilterMaxPrice("");
    setSortBy("newest");
  };

  const fetchProducts = useCallback(
    async (offset: number, append: boolean) => {
      setLoadingList(true);
      try {
        const params = new URLSearchParams();
        params.set("limit", String(ADMIN_PAGE_SIZE));
        params.set("offset", String(offset));
        params.set("availability", filterAvailability);
        params.set("sort", sortBy);
        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        if (filterCategory) params.set("category", filterCategory);
        if (filterWeave) params.set("weave_type", filterWeave);
        if (filterFabric) params.set("fabric", filterFabric);
        if (filterColor) params.set("color", filterColor);
        if (filterZari) params.set("zari_grade", filterZari);
        if (filterBorder) params.set("border_type", filterBorder);
        if (filterSilkMark) params.set("silk_mark", "true");
        if (filterMinPrice.trim()) params.set("min_price", filterMinPrice.trim());
        if (filterMaxPrice.trim()) params.set("max_price", filterMaxPrice.trim());

        const data = await apiFetch<AdminProduct[]>(`/products?${params.toString()}`);
        setHasMore(data.length === ADMIN_PAGE_SIZE);
        setProducts((prev) => {
          if (!append) return data;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...data.filter((p) => !seen.has(p.id))];
        });
      } catch {
        if (!append) setProducts([]);
        setHasMore(false);
      } finally {
        setLoadingList(false);
      }
    },
    [
      filterAvailability,
      sortBy,
      searchQuery,
      filterCategory,
      filterWeave,
      filterFabric,
      filterColor,
      filterZari,
      filterBorder,
      filterSilkMark,
      filterMinPrice,
      filterMaxPrice,
    ]
  );

  const load = useCallback(() => {
    fetchProducts(0, false);
  }, [fetchProducts]);

  useEffect(() => {
    apiFetch<Category[]>("/admin/catalog/categories").then(setCategories);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchProducts(0, false);
    }, 200);
    return () => clearTimeout(t);
  }, [fetchProducts]);

  const updateProductStatus = async (id: string, newStatus: "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT") => {
    setErrMsg(null);
    await apiFetch(`/admin/catalog/products/${id}/status?new_status=${newStatus}`, {
      method: "PATCH",
    });
    setMsg(`Updated product status to ${newStatus}.`);
    load();
  };

  const deleteProduct = async (id: string) => {
    setErrMsg(null);
    const res = await apiFetch<{ status: string; detail?: string }>(
      `/admin/catalog/products/${id}`,
      { method: "DELETE" }
    );
    setMsg(res.detail || "Product deleted.");
    load();
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-lg">
          {msg}
        </div>
      )}
      {errMsg && (
        <div className="p-3 bg-error/10 border border-error text-error text-xs rounded-lg">
          {errMsg}
        </div>
      )}

      {/* Products & Archive List */}
      <div className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-antique-gold/30 pb-3">
          <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
            Published Sarees &amp; Archive ({products.length})
          </h2>
          <Link
            href="/admin/catalog/new"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium rounded hover:bg-deep-maroon transition"
          >
            <Plus className="w-3.5 h-3.5 text-gold-shimmer" />
            Add Saree
          </Link>
        </div>

        {/* Search, Filters Modal Trigger & Sort Toolbar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex-1 min-w-[200px] relative">
            <Search className="w-3.5 h-3.5 text-muted-bronze absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, SKU, weaver, weave, or color..."
              className="w-full pl-8 pr-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => setFiltersModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-antique-gold/60 bg-ivory-silk text-kanjeevaram-maroon font-medium hover:bg-parchment-hover"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>
          {(activeFilterCount > 0 || searchQuery.trim()) && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded text-error border border-error/30 bg-error/5 hover:bg-error/10"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          )}
          <div className="w-44">
            <HeritageSelect
              value={sortBy}
              onChange={setSortBy}
              buttonClassName="bg-ivory-silk text-xs"
              options={[
                { value: "newest", label: "Newest First" },
                { value: "price_asc", label: "Price: Low to High" },
                { value: "price_desc", label: "Price: High to Low" },
                { value: "loom_hours_desc", label: "Loom Hours" },
              ]}
            />
          </div>
        </div>

        {loadingList && products.length === 0 ? (
          <p className="text-xs text-muted-bronze py-6 text-center">Loading sarees...</p>
        ) : products.length === 0 ? (
          <p className="text-xs text-muted-bronze py-6 text-center">
            No sarees match your current search or filters.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 text-xs">
            {products.map((p) => (
              <div
                key={p.id}
                className="p-3.5 bg-ivory-silk border border-antique-gold/35 rounded-lg flex flex-col justify-between gap-3 hover:border-kanjeevaram-maroon/60 transition"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {p.media?.[0]?.url && (
                    <img
                      src={p.media[0].url}
                      alt={p.title}
                      className="w-14 h-16 object-cover rounded border border-antique-gold/40 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-kanjeevaram-maroon line-clamp-2 leading-snug">
                        {p.title}
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-antique-gold/20 text-kanjeevaram-maroon text-[10px] font-semibold shrink-0">
                        {p.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-bronze truncate">
                      {p.sku} &bull; {p.weaver?.name}
                    </p>
                    <p className="text-[11px] text-muted-bronze">
                      {p.weave_type} &bull; {p.media?.length || 0} photos &bull;{" "}
                      <strong className="tabular-nums text-charcoal-ink">
                        {formatINR(p.base_price)}
                      </strong>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-antique-gold/20">
                  <Link
                    href={`/admin/catalog/${p.id}/edit`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-antique-gold/70 text-kanjeevaram-maroon rounded hover:bg-antique-gold/15 transition font-medium"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </Link>
                  {p.status !== "SOLD_ARCHIVE" ? (
                    <button
                      type="button"
                      onClick={() => updateProductStatus(p.id, "SOLD_ARCHIVE")}
                      className="px-2.5 py-1 border border-outline-subtle text-muted-bronze rounded hover:border-kanjeevaram-maroon hover:text-kanjeevaram-maroon"
                    >
                      Move to Archive
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateProductStatus(p.id, "ACTIVE")}
                      className="px-2.5 py-1 bg-kanjeevaram-maroon text-ivory-silk rounded"
                    >
                      Restore Active
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteProduct(p.id)}
                    className="ml-auto px-2.5 py-1 border border-error/50 text-error rounded hover:bg-error hover:text-on-error transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {hasMore && (
          <div className="pt-2 text-center">
            <button
              type="button"
              disabled={loadingList}
              onClick={() => fetchProducts(products.length, true)}
              className="px-5 py-2 rounded border border-antique-gold/60 bg-ivory-silk text-xs font-medium text-kanjeevaram-maroon hover:bg-parchment-hover disabled:opacity-50"
            >
              {loadingList ? "Loading..." : "Load More Sarees"}
            </button>
          </div>
        )}
      </div>

      {/* Floating Add (+) Button */}
      <Link
        href="/admin/catalog/new"
        aria-label="Add Product"
        title="Add 1-of-1 Saree"
        className="fixed bottom-20 lg:bottom-6 right-5 z-40 inline-flex items-center gap-2 p-3.5 sm:px-4 sm:py-3 rounded-full bg-kanjeevaram-maroon text-ivory-silk border border-antique-gold/60 shadow-lg hover:bg-deep-maroon transition"
      >
        <Plus className="w-5 h-5 text-gold-shimmer" />
        <span className="hidden sm:inline text-xs font-semibold">Add Saree</span>
      </Link>

      {/* Frosted-Glass Filters Modal */}
      {filtersModalOpen && (
        <div
          style={{ marginTop: 0 }}
          className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-ivory-silk border border-antique-gold rounded-2xl max-w-2xl w-full p-6 space-y-5 text-xs max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-antique-gold/30 pb-3">
              <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                Filter Catalog
              </h2>
              <button
                type="button"
                onClick={() => setFiltersModalOpen(false)}
                className="text-charcoal-ink/70 hover:text-kanjeevaram-maroon"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Availability
                </label>
                <HeritageSelect
                  value={filterAvailability}
                  onChange={setFilterAvailability}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "all", label: "All Statuses" },
                    { value: "active", label: "Active Only" },
                    { value: "sold", label: "Sold Archive" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Category
                </label>
                <HeritageSelect
                  value={filterCategory}
                  onChange={setFilterCategory}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "", label: "All Categories" },
                    ...categories.map((c) => ({ value: c.slug, label: c.name })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Weave
                </label>
                <HeritageSelect
                  value={filterWeave}
                  onChange={setFilterWeave}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "", label: "All Weaves" },
                    ...WEAVE_OPTIONS.map((w) => ({ value: w, label: w })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Fabric
                </label>
                <HeritageSelect
                  value={filterFabric}
                  onChange={setFilterFabric}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "", label: "All Fabrics" },
                    ...FABRIC_OPTIONS.map((f) => ({ value: f, label: f })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Primary Color
                </label>
                <HeritageSelect
                  value={filterColor}
                  onChange={setFilterColor}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "", label: "All Colors" },
                    ...COLOR_OPTIONS.map((c) => ({ value: c, label: c })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Zari Grade
                </label>
                <HeritageSelect
                  value={filterZari}
                  onChange={setFilterZari}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "", label: "All Zari Grades" },
                    ...ZARI_OPTIONS.map((z) => ({ value: z, label: z })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Border Style
                </label>
                <HeritageSelect
                  value={filterBorder}
                  onChange={setFilterBorder}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "", label: "All Borders" },
                    ...BORDER_OPTIONS.map((b) => ({ value: b, label: b })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Price Range (₹)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Min ₹"
                    value={filterMinPrice}
                    onChange={(e) => setFilterMinPrice(e.target.value)}
                    className="w-1/2 px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Max ₹"
                    value={filterMaxPrice}
                    onChange={(e) => setFilterMaxPrice(e.target.value)}
                    className="w-1/2 px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card text-xs"
                  />
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-charcoal-ink cursor-pointer">
              <input
                type="checkbox"
                checked={filterSilkMark}
                onChange={(e) => setFilterSilkMark(e.target.checked)}
                className="accent-kanjeevaram-maroon"
              />
              Silk Mark Certified Only
            </label>

            <div className="flex items-center gap-3 pt-2 border-t border-antique-gold/25">
              <button
                type="button"
                onClick={() => {
                  clearFilters();
                  setFiltersModalOpen(false);
                }}
                className="w-1/3 py-2.5 border border-antique-gold rounded text-xs font-medium text-charcoal-ink hover:bg-sandstone-card transition"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setFiltersModalOpen(false)}
                className="w-2/3 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
