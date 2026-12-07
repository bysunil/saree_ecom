"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, X, Upload, Search, SlidersHorizontal } from "lucide-react";
import { apiFetch, formatINR, uploadMediaFile } from "@/lib/api";
import { ImageCropModal } from "@/components/ImageCropModal";
import { HeritageSelect } from "@/components/ui/HeritageSelect";

interface Weaver {
  id: string;
  name: string;
}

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

interface MediaDraft {
  url: string;
  media_type: "IMAGE" | "WEAVE_MACRO" | "DRAPE_VIDEO";
}

export default function AdminProductsPage() {
  const [weavers, setWeavers] = useState<Weaver[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Saree basic & pricing fields
  const [sku, setSku] = useState("");
  const [title, setTitle] = useState("");
  const [weaverId, setWeaverId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [weaveType, setWeaveType] = useState("Korvai");
  const [fabric, setFabric] = useState("Pure Mulberry Silk");
  const [basePrice, setBasePrice] = useState("24000");
  const [costPrice, setCostPrice] = useState("16000");

  // Rich specifications & storytelling
  const [description, setDescription] = useState("");
  const [weaverStory, setWeaverStory] = useState("");
  const [zariGrade, setZariGrade] = useState("2G Tested Pure Silver Zari");
  const [loomHours, setLoomHours] = useState("180");
  const [colorPrimary, setColorPrimary] = useState("");
  const [borderType, setBorderType] = useState("");
  const [palluDetails, setPalluDetails] = useState("");
  const [lengthMeters, setLengthMeters] = useState("6.20");
  const [widthInches, setWidthInches] = useState("46.0");
  const [blouseDetails, setBlouseDetails] = useState("0.9m Unstitched Contrast Zari Blouse Piece");
  const [careInstructions, setCareInstructions] = useState(
    "Dry clean only. Store wrapped in unbleached muslin cloth away from direct sunlight."
  );
  const [silkMarkCertified, setSilkMarkCertified] = useState(true);

  // Up to 10 photos + optional video
  const [mediaItems, setMediaItems] = useState<MediaDraft[]>([]);
  const [manualUrl, setManualUrl] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [cropQueue, setCropQueue] = useState<File[]>([]);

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
  const [showMoreFilters, setShowMoreFilters] = useState(false);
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
      const params = new URLSearchParams();
      params.set("include_archive", "true");
      params.set("limit", String(ADMIN_PAGE_SIZE));
      params.set("offset", String(offset));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (filterAvailability !== "all") params.set("availability", filterAvailability);
      if (filterCategory) params.set("category", filterCategory);
      if (filterWeave) params.set("weave", filterWeave);
      if (filterFabric) params.set("fabric", filterFabric);
      if (filterColor) params.set("color", filterColor);
      if (filterZari) params.set("zari", filterZari);
      if (filterBorder) params.set("border", filterBorder);
      if (filterSilkMark) params.set("silk_mark", "true");
      if (filterMinPrice) params.set("min_price", filterMinPrice);
      if (filterMaxPrice) params.set("max_price", filterMaxPrice);
      if (sortBy !== "newest") params.set("sort", sortBy);

      try {
        const batch = await apiFetch<AdminProduct[]>(`/products?${params.toString()}`);
        setHasMore(batch.length === ADMIN_PAGE_SIZE);
        setProducts((prev) => {
          if (!append) return batch;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...batch.filter((p) => !seen.has(p.id))];
        });
      } catch {
        if (!append) setProducts([]);
        setHasMore(false);
      } finally {
        setLoadingList(false);
      }
    },
    [
      searchQuery,
      filterAvailability,
      filterCategory,
      filterWeave,
      filterFabric,
      filterColor,
      filterZari,
      filterBorder,
      filterSilkMark,
      filterMinPrice,
      filterMaxPrice,
      sortBy,
    ]
  );

  const load = () => {
    apiFetch<Weaver[]>("/admin/weavers").then((w) => {
      setWeavers(w);
      if (w.length > 0 && !weaverId) setWeaverId(w[0].id);
    });
    apiFetch<Category[]>("/admin/catalog/categories").then((c) => {
      setCategories(c);
      if (c.length > 0 && !categoryId) setCategoryId(c[0].id);
    });
    fetchProducts(0, false);
  };

  useEffect(() => {
    apiFetch<Weaver[]>("/admin/weavers").then((w) => {
      setWeavers(w);
      if (w.length > 0 && !weaverId) setWeaverId(w[0].id);
    });
    apiFetch<Category[]>("/admin/catalog/categories").then((c) => {
      setCategories(c);
      if (c.length > 0 && !categoryId) setCategoryId(c[0].id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchProducts(0, false);
    }, 200);
    return () => clearTimeout(t);
  }, [fetchProducts]);

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = 10 - mediaItems.length;
    if (remainingSlots <= 0) {
      setErrMsg("Maximum 10 photos/media items allowed per saree.");
      return;
    }

    const batch = files.slice(0, remainingSlots);
    const videos = batch.filter((f) => f.type.startsWith("video/"));
    const images = batch.filter((f) => !f.type.startsWith("video/"));
    e.target.value = "";

    if (videos.length > 0) {
      setUploadingMedia(true);
      setErrMsg(null);
      try {
        const uploaded: MediaDraft[] = [];
        for (const file of videos) {
          const url = await uploadMediaFile(file, "sarees");
          uploaded.push({ url, media_type: "DRAPE_VIDEO" });
        }
        setMediaItems((prev) => [...prev, ...uploaded]);
      } catch (err: unknown) {
        setErrMsg(err instanceof Error ? err.message : "Media upload failed");
      } finally {
        setUploadingMedia(false);
      }
    }

    if (images.length > 0) {
      setCropQueue((prev) => [...prev, ...images]);
    }
  };

  const handleCroppedProductUpload = async (croppedFile: File) => {
    setUploadingMedia(true);
    setErrMsg(null);
    try {
      const url = await uploadMediaFile(croppedFile, "sarees");
      setMediaItems((prev) => [...prev, { url, media_type: "IMAGE" }]);
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Media upload failed");
    } finally {
      setUploadingMedia(false);
      setCropQueue((prev) => prev.slice(1));
    }
  };

  const addManualUrl = () => {
    if (!manualUrl.trim()) return;
    if (mediaItems.length >= 10) {
      setErrMsg("Maximum 10 media items allowed per saree.");
      return;
    }
    setMediaItems((prev) => [...prev, { url: manualUrl.trim(), media_type: "IMAGE" }]);
    setManualUrl("");
  };

  const createSaree = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setMsg(null);
    try {
      await apiFetch("/admin/catalog/products", {
        method: "POST",
        body: JSON.stringify({
          sku,
          weaver_id: weaverId,
          category_id: categoryId,
          title,
          slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`,
          weave_type: weaveType,
          fabric,
          zari_grade: zariGrade || null,
          loom_hours: loomHours ? Number(loomHours) : null,
          weaver_story: weaverStory || null,
          description: description || null,
          color_primary: colorPrimary || null,
          border_type: borderType || null,
          pallu_details: palluDetails || null,
          length_meters: lengthMeters ? Number(lengthMeters) : 6.2,
          width_inches: widthInches ? Number(widthInches) : 46.0,
          blouse_included: Boolean(blouseDetails.trim()),
          blouse_details: blouseDetails || null,
          care_instructions: careInstructions || null,
          silk_mark_certified: silkMarkCertified,
          base_price: Number(basePrice),
          weaver_cost_price: Number(costPrice),
          stock_qty: 1,
          status: "ACTIVE",
          media_urls: mediaItems.map((m, idx) => ({
            url: m.url,
            media_type: m.media_type,
            display_order: idx,
          })),
        }),
      });
      setMsg(`Published 1-of-1 saree "${title}" with ${mediaItems.length} media item(s).`);
      setSku("");
      setTitle("");
      setDescription("");
      setWeaverStory("");
      setColorPrimary("");
      setBorderType("");
      setPalluDetails("");
      setMediaItems([]);
      setModalOpen(false);
      load();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to add saree");
    }
  };

  const updateProductStatus = async (id: string, newStatus: "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT") => {
    await apiFetch(`/admin/catalog/products/${id}/status?new_status=${newStatus}`, {
      method: "PATCH",
    });
    setMsg(`Updated product status to ${newStatus}.`);
    load();
  };

  const deleteProduct = async (id: string) => {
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
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 bg-kanjeevaram-maroon text-ivory-silk text-xs font-medium rounded hover:bg-deep-maroon transition"
          >
            <Plus className="w-3.5 h-3.5 text-gold-shimmer" />
            Add Saree
          </button>
        </div>

        {/* Search, Filters & Sort Toolbar */}
        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => setShowMoreFilters((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-antique-gold/60 bg-ivory-silk text-kanjeevaram-maroon font-medium hover:bg-parchment-hover"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
            </button>
            {(activeFilterCount > 0 || searchQuery.trim()) && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-3 py-2 rounded border border-error/40 text-error font-medium hover:bg-error/5"
              >
                Clear
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            <HeritageSelect
              value={filterAvailability}
              onChange={setFilterAvailability}
              options={[
                { value: "all", label: "All (Incl. Archive)" },
                { value: "active", label: "Available Now" },
                { value: "archive", label: "Sold Archive Only" },
              ]}
            />
            <HeritageSelect
              value={filterCategory}
              onChange={setFilterCategory}
              options={[
                { value: "", label: "All Collections" },
                ...categories.map((c) => ({ value: c.slug, label: c.name })),
              ]}
            />
            <HeritageSelect
              value={filterWeave}
              onChange={setFilterWeave}
              options={[
                { value: "", label: "All Weaves" },
                ...WEAVE_OPTIONS.map((w) => ({ value: w, label: w })),
              ]}
            />
            <HeritageSelect
              value={filterFabric}
              onChange={setFilterFabric}
              options={[
                { value: "", label: "All Fabrics" },
                ...FABRIC_OPTIONS.map((f) => ({ value: f, label: f })),
              ]}
            />
            <HeritageSelect
              value={sortBy}
              onChange={setSortBy}
              options={[
                { value: "newest", label: "Sort: Newest" },
                { value: "price-asc", label: "Price: Low to High" },
                { value: "price-desc", label: "Price: High to Low" },
                { value: "loom-desc", label: "Highest Loom Hours" },
              ]}
            />
          </div>

          {showMoreFilters && (
            <div className="p-3 rounded-lg bg-ivory-silk/70 border border-antique-gold/40 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 items-center">
              <HeritageSelect
                value={filterColor}
                onChange={setFilterColor}
                options={[
                  { value: "", label: "All Colors" },
                  ...COLOR_OPTIONS.map((c) => ({ value: c, label: c })),
                ]}
              />
              <HeritageSelect
                value={filterZari}
                onChange={setFilterZari}
                options={[
                  { value: "", label: "All Zari Grades" },
                  ...ZARI_OPTIONS.map((z) => ({ value: z, label: z })),
                ]}
              />
              <HeritageSelect
                value={filterBorder}
                onChange={setFilterBorder}
                options={[
                  { value: "", label: "All Borders" },
                  ...BORDER_OPTIONS.map((b) => ({ value: b, label: b })),
                ]}
              />
              <input
                type="number"
                placeholder="Min ₹"
                value={filterMinPrice}
                onChange={(e) => setFilterMinPrice(e.target.value)}
                className="px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-xs"
              />
              <input
                type="number"
                placeholder="Max ₹"
                value={filterMaxPrice}
                onChange={(e) => setFilterMaxPrice(e.target.value)}
                className="px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-xs"
              />
              <label className="flex items-center gap-2 px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterSilkMark}
                  onChange={(e) => setFilterSilkMark(e.target.checked)}
                  className="accent-kanjeevaram-maroon"
                />
                <span>Silk Mark Only</span>
              </label>
            </div>
          )}
        </div>

        {products.length === 0 ? (
          <p className="text-sm text-muted-bronze py-8 text-center">
            No products yet. Tap the + button to add your first 1-of-1 saree.
          </p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {products.map((p) => (
              <div
                key={p.id}
                className="p-3 bg-ivory-silk border border-antique-gold/35 rounded-lg flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {p.media?.[0]?.url && (
                    <img
                      src={p.media[0].url}
                      alt={p.title}
                      className="w-12 h-14 object-cover rounded border border-antique-gold/40 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-kanjeevaram-maroon truncate">
                      {p.title}{" "}
                      <span className="text-muted-bronze font-normal">({p.sku})</span>
                    </p>
                    <p className="text-muted-bronze">
                      {p.weaver?.name} &bull; {p.weave_type} &bull; {p.media?.length || 0} photos &bull;{" "}
                      <strong className="tabular-nums text-charcoal-ink">
                        {formatINR(p.base_price)}
                      </strong>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-antique-gold/20 text-kanjeevaram-maroon font-semibold">
                    {p.status}
                  </span>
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
                    className="px-2.5 py-1 border border-error/50 text-error rounded hover:bg-error hover:text-on-error transition"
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
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        aria-label="Add Product"
        title="Add 1-of-1 Saree"
        className="fixed bottom-20 lg:bottom-8 right-6 z-30 w-14 h-14 rounded-full bg-kanjeevaram-maroon text-gold-shimmer border border-antique-gold shadow-lg flex items-center justify-center hover:bg-deep-maroon transition"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Add Product Modal (Up to 10 Photos + Rich Specs) */}
      {modalOpen && (
        <div
          style={{ marginTop: 0 }}
          className="fixed inset-0 z-[70] bg-charcoal-ink/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={createSaree}
            className="bg-ivory-silk border border-antique-gold rounded-xl max-w-2xl w-full p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-antique-gold/30 pb-2">
              <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                Upload 1-of-1 Heirloom Saree
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Core Identity & Pricing */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="SKU (KLY-KAN-009)"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card"
              />
              <input
                required
                placeholder="Saree Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card"
              />
              <HeritageSelect
                value={weaverId}
                onChange={setWeaverId}
                buttonClassName="bg-sandstone-card"
                options={weavers.map((w) => ({ value: w.id, label: w.name }))}
              />
              <HeritageSelect
                value={categoryId}
                onChange={setCategoryId}
                buttonClassName="bg-sandstone-card"
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
              <input
                required
                placeholder="Retail Price ₹"
                type="number"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card"
              />
              <input
                required
                placeholder="Weaver Cost ₹"
                type="number"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card"
              />
            </div>

            {/* Editorial Description & Weaver Story */}
            <div className="space-y-2.5">
              <textarea
                rows={3}
                placeholder="Detailed Saree Description (drape feel, motifs, occasion suitability...)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card"
              />
              <textarea
                rows={2}
                placeholder="Master Weaver Story & Loom Provenance..."
                value={weaverStory}
                onChange={(e) => setWeaverStory(e.target.value)}
                className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-sandstone-card"
              />
            </div>

            {/* Detailed Specifications */}
            <div className="p-3 bg-sandstone-card/60 border border-antique-gold/30 rounded-lg space-y-2.5">
              <p className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px]">
                Detailed Saree Specifications
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  placeholder="Weave Technique (e.g. Korvai)"
                  value={weaveType}
                  onChange={(e) => setWeaveType(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  required
                  placeholder="Fabric (e.g. Pure Mulberry Silk)"
                  value={fabric}
                  onChange={(e) => setFabric(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  placeholder="Primary Color & Tone (e.g. Crimson & Gold)"
                  value={colorPrimary}
                  onChange={(e) => setColorPrimary(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  placeholder="Zari Grade (e.g. 2G Tested Pure Silver Zari)"
                  value={zariGrade}
                  onChange={(e) => setZariGrade(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  placeholder="Border Style (e.g. Temple Spire & Rudraksham)"
                  value={borderType}
                  onChange={(e) => setBorderType(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  placeholder="Pallu Details (e.g. Rich Peacock Zari Pallu)"
                  value={palluDetails}
                  onChange={(e) => setPalluDetails(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Length in Meters (e.g. 6.2)"
                  value={lengthMeters}
                  onChange={(e) => setLengthMeters(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Width in Inches (e.g. 46)"
                  value={widthInches}
                  onChange={(e) => setWidthInches(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  type="number"
                  placeholder="Loom Hours (e.g. 180)"
                  value={loomHours}
                  onChange={(e) => setLoomHours(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <input
                  placeholder="Blouse Piece Details"
                  value={blouseDetails}
                  onChange={(e) => setBlouseDetails(e.target.value)}
                  className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
                />
              </div>
              <input
                placeholder="Care Instructions"
                value={careInstructions}
                onChange={(e) => setCareInstructions(e.target.value)}
                className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
              />
              <label className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={silkMarkCertified}
                  onChange={(e) => setSilkMarkCertified(e.target.checked)}
                  className="accent-kanjeevaram-maroon"
                />
                Silk Mark Certified Handloom
              </label>
            </div>

            {/* Multi-Photo Upload (Up to 10) */}
            <div className="p-3 bg-sandstone-card/60 border border-antique-gold/30 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px]">
                  Saree Gallery ({mediaItems.length}/10 Photos &amp; Videos)
                </span>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-kanjeevaram-maroon text-ivory-silk rounded cursor-pointer hover:bg-deep-maroon">
                  <Upload className="w-3.5 h-3.5 text-gold-shimmer" />
                  <span>{uploadingMedia ? "Uploading..." : "Upload Photos (Max 10)"}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    disabled={uploadingMedia || mediaItems.length >= 10}
                    onChange={handleMultiFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  placeholder="Or paste Image / Video URL..."
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded border border-antique-gold/40 bg-ivory-silk"
                />
                <button
                  type="button"
                  onClick={addManualUrl}
                  className="px-3 py-1.5 border border-antique-gold text-kanjeevaram-maroon rounded font-medium"
                >
                  Add URL
                </button>
              </div>

              {mediaItems.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  {mediaItems.map((m, idx) => (
                    <div
                      key={`${m.url}-${idx}`}
                      className="relative border border-antique-gold/40 rounded bg-ivory-silk p-1 space-y-1"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setMediaItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-error text-on-error flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      {m.media_type === "DRAPE_VIDEO" ? (
                        <div className="h-16 bg-charcoal-ink text-ivory-silk text-[10px] flex items-center justify-center rounded">
                          Drape Video
                        </div>
                      ) : (
                        <img
                          src={m.url}
                          alt=""
                          className="w-full h-16 object-cover rounded"
                        />
                      )}
                      <select
                        value={m.media_type}
                        onChange={(e) =>
                          setMediaItems((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, media_type: e.target.value as MediaDraft["media_type"] }
                                : item
                            )
                          )
                        }
                        className="w-full text-[10px] bg-sandstone-card border border-antique-gold/30 rounded px-1 py-0.5"
                      >
                        <option value="IMAGE">Photo</option>
                        <option value="WEAVE_MACRO">Weave Macro</option>
                        <option value="DRAPE_VIDEO">Drape Video</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-1/3 py-2.5 border border-antique-gold rounded text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingMedia}
                className="w-2/3 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon disabled:opacity-60"
              >
                Publish 1-of-1 Edition
              </button>
            </div>
          </form>
        </div>
      )}

      <ImageCropModal
        file={cropQueue[0] || null}
        aspectRatio={4 / 5}
        aspectLabel="4:5 (Product Card)"
        queueInfo={cropQueue.length > 1 ? `${cropQueue.length} images remaining in queue` : undefined}
        onCancel={() => setCropQueue((prev) => prev.slice(1))}
        onConfirm={handleCroppedProductUpload}
      />
    </div>
  );
}
