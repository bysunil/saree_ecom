"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload, X } from "lucide-react";
import { apiFetch, uploadMediaFile } from "@/lib/api";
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

interface MediaDraft {
  url: string;
  media_type: "IMAGE" | "WEAVE_MACRO" | "DRAPE_VIDEO";
}

interface ProductDetailResponse {
  id: string;
  sku: string;
  weaver_id: string;
  category_id: string;
  title: string;
  slug: string;
  weave_type: string;
  fabric: string;
  zari_grade?: string | null;
  loom_hours?: number | null;
  weaver_story?: string | null;
  description?: string | null;
  color_primary?: string | null;
  border_type?: string | null;
  pallu_details?: string | null;
  length_meters?: number | null;
  width_inches?: number | null;
  blouse_included: boolean;
  blouse_details?: string | null;
  care_instructions?: string | null;
  silk_mark_certified: boolean;
  base_price: number;
  weaver_cost_price: number;
  stock_qty: number;
  status: "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT";
  media: { url: string; media_type: "IMAGE" | "WEAVE_MACRO" | "DRAPE_VIDEO" }[];
}

export function AdminProductForm({ productId }: { productId?: string }) {
  const router = useRouter();
  const isEdit = Boolean(productId);

  const [weavers, setWeavers] = useState<Weaver[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingProduct, setLoadingProduct] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [sku, setSku] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [weaverId, setWeaverId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [weaveType, setWeaveType] = useState("Korvai");
  const [fabric, setFabric] = useState("Pure Mulberry Silk");
  const [basePrice, setBasePrice] = useState("24000");
  const [costPrice, setCostPrice] = useState("16000");
  const [stockQty, setStockQty] = useState("1");
  const [status, setStatus] = useState<"ACTIVE" | "SOLD_ARCHIVE" | "DRAFT">("ACTIVE");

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

  const [mediaItems, setMediaItems] = useState<MediaDraft[]>([]);
  const [manualUrl, setManualUrl] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [cropQueue, setCropQueue] = useState<File[]>([]);

  useEffect(() => {
    apiFetch<Weaver[]>("/admin/weavers").then((w) => {
      setWeavers(w);
      if (w.length > 0) setWeaverId((curr) => curr || w[0].id);
    });
    apiFetch<Category[]>("/admin/catalog/categories").then((c) => {
      setCategories(c);
      if (c.length > 0) setCategoryId((curr) => curr || c[0].id);
    });
  }, []);

  useEffect(() => {
    if (!productId) return;
    setLoadingProduct(true);
    apiFetch<ProductDetailResponse>(`/admin/catalog/products/${productId}`)
      .then((p) => {
        setSku(p.sku);
        setTitle(p.title);
        setSlug(p.slug);
        setWeaverId(p.weaver_id);
        setCategoryId(p.category_id);
        setWeaveType(p.weave_type);
        setFabric(p.fabric);
        setBasePrice(String(p.base_price));
        setCostPrice(String(p.weaver_cost_price));
        setStockQty(String(p.stock_qty));
        setStatus(p.status);
        setDescription(p.description || "");
        setWeaverStory(p.weaver_story || "");
        setZariGrade(p.zari_grade || "");
        setLoomHours(p.loom_hours ? String(p.loom_hours) : "");
        setColorPrimary(p.color_primary || "");
        setBorderType(p.border_type || "");
        setPalluDetails(p.pallu_details || "");
        setLengthMeters(p.length_meters ? String(p.length_meters) : "6.20");
        setWidthInches(p.width_inches ? String(p.width_inches) : "46.0");
        setBlouseDetails(p.blouse_details || "");
        setCareInstructions(p.care_instructions || "");
        setSilkMarkCertified(p.silk_mark_certified);
        setMediaItems(
          (p.media || []).map((m) => ({
            url: m.url,
            media_type: m.media_type || "IMAGE",
          }))
        );
      })
      .catch((err: unknown) => {
        setErrMsg(err instanceof Error ? err.message : "Failed to load product details");
      })
      .finally(() => setLoadingProduct(false));
  }, [productId]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    if (
      !sku.trim() ||
      !title.trim() ||
      !weaverId ||
      !categoryId ||
      !weaveType.trim() ||
      !fabric.trim() ||
      !basePrice ||
      Number(basePrice) <= 0 ||
      !costPrice ||
      Number(costPrice) <= 0
    ) {
      setErrMsg("Please fill in all mandatory fields marked * before saving.");
      return;
    }
    setSaving(true);
    try {
      const generatedSlug =
        slug.trim() ||
        `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`;
      const payload = {
        sku,
        weaver_id: weaverId,
        category_id: categoryId,
        title,
        slug: generatedSlug,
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
        stock_qty: Number(stockQty || 0),
        status,
        media_urls: mediaItems.map((m, idx) => ({
          url: m.url,
          media_type: m.media_type,
          display_order: idx,
        })),
      };

      if (isEdit && productId) {
        await apiFetch(`/admin/catalog/products/${productId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/admin/catalog/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      router.push("/admin/catalog");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to save saree");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-8">
      {errMsg && (
        <div className="p-3 bg-error/10 border border-error text-error text-xs rounded-lg">
          {errMsg}
        </div>
      )}

      {loadingProduct ? (
        <div className="p-12 bg-sandstone-card border border-outline-subtle rounded-xl text-center text-sm text-muted-bronze">
          Loading saree details...
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-sandstone-card border border-outline-subtle rounded-2xl p-5 sm:p-7 space-y-5 text-xs"
        >
          <div className="border-b border-outline-subtle pb-3">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-kanjeevaram-maroon">
              {isEdit ? "Edit Heirloom Saree" : "Add 1-of-1 Heirloom Saree"}
            </h1>
            <p className="text-muted-bronze mt-0.5">
              {isEdit
                ? "Update pricing, stock, weave specifications, storytelling, and gallery photos."
                : "Publish a new 1-of-1 handloom saree to the storefront catalog."}{" "}
              Fields marked <span className="text-error font-semibold">*</span> are mandatory.
            </p>
          </div>

          {/* Core Identity & Pricing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                SKU <span className="text-error">*</span>
              </label>
              <input
                required
                placeholder="SKU (KLY-KAN-009)"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Saree Title <span className="text-error">*</span>
              </label>
              <input
                required
                placeholder="Saree Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Master Weaver Guild <span className="text-error">*</span>
              </label>
              <HeritageSelect
                required
                value={weaverId}
                onChange={setWeaverId}
                buttonClassName="bg-ivory-silk"
                options={weavers.map((w) => ({ value: w.id, label: w.name }))}
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Category <span className="text-error">*</span>
              </label>
              <HeritageSelect
                required
                value={categoryId}
                onChange={setCategoryId}
                buttonClassName="bg-ivory-silk"
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Retail Price (₹) <span className="text-error">*</span>
              </label>
              <input
                required
                placeholder="Retail Price ₹"
                type="number"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Weaver Cost (₹) <span className="text-error">*</span>
              </label>
              <input
                required
                placeholder="Weaver Cost ₹"
                type="number"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Stock Quantity <span className="text-error">*</span>
              </label>
              <input
                required
                type="number"
                min="0"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Listing Status
              </label>
              <HeritageSelect
                value={status}
                onChange={(val) => setStatus(val as "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT")}
                buttonClassName="bg-ivory-silk"
                options={[
                  { value: "ACTIVE", label: "Active (Available)" },
                  { value: "SOLD_ARCHIVE", label: "Sold Out / Archived" },
                  { value: "DRAFT", label: "Draft (Hidden)" },
                ]}
              />
            </div>
          </div>

          {/* Editorial Description & Weaver Story */}
          <div className="space-y-2.5">
            <textarea
              rows={3}
              placeholder="Detailed Saree Description (drape feel, motifs, occasion suitability...)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
            />
            <textarea
              rows={2}
              placeholder="Master Weaver Story & Loom Provenance..."
              value={weaverStory}
              onChange={(e) => setWeaverStory(e.target.value)}
              className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
            />
          </div>

          {/* Detailed Specifications */}
          <div className="p-4 bg-ivory-silk/70 border border-outline-subtle rounded-xl space-y-3">
            <p className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px]">
              Detailed Saree Specifications
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Weave Technique * (e.g. Korvai)"
                value={weaveType}
                onChange={(e) => setWeaveType(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                required
                placeholder="Fabric * (e.g. Pure Mulberry Silk)"
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                placeholder="Primary Color & Tone (e.g. Crimson & Gold)"
                value={colorPrimary}
                onChange={(e) => setColorPrimary(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                placeholder="Zari Grade (e.g. 2G Tested Pure Silver Zari)"
                value={zariGrade}
                onChange={(e) => setZariGrade(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                placeholder="Border Style (e.g. Temple Spire & Rudraksham)"
                value={borderType}
                onChange={(e) => setBorderType(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                placeholder="Pallu Details (e.g. Rich Peacock Zari Pallu)"
                value={palluDetails}
                onChange={(e) => setPalluDetails(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                type="number"
                step="0.1"
                placeholder="Length in Meters (e.g. 6.2)"
                value={lengthMeters}
                onChange={(e) => setLengthMeters(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                type="number"
                step="0.5"
                placeholder="Width in Inches (e.g. 46)"
                value={widthInches}
                onChange={(e) => setWidthInches(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                type="number"
                placeholder="Loom Hours (e.g. 180)"
                value={loomHours}
                onChange={(e) => setLoomHours(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
              <input
                placeholder="Blouse Piece Details"
                value={blouseDetails}
                onChange={(e) => setBlouseDetails(e.target.value)}
                className="px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>
            <input
              placeholder="Care Instructions"
              value={careInstructions}
              onChange={(e) => setCareInstructions(e.target.value)}
              className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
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
          <div className="p-4 bg-ivory-silk/70 border border-outline-subtle rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-kanjeevaram-maroon uppercase tracking-wider text-[11px]">
                Saree Gallery ({mediaItems.length}/10 Photos &amp; Videos)
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-kanjeevaram-maroon text-ivory-silk rounded cursor-pointer hover:bg-deep-maroon transition">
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
                className="flex-1 px-3 py-1.5 rounded border border-outline-subtle bg-ivory-silk"
              />
              <button
                type="button"
                onClick={addManualUrl}
                className="px-3 py-1.5 border border-antique-gold text-kanjeevaram-maroon rounded font-medium hover:bg-antique-gold/15 transition"
              >
                Add URL
              </button>
            </div>

            {mediaItems.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                {mediaItems.map((m, idx) => (
                  <div
                    key={`${m.url}-${idx}`}
                    className="relative border border-outline-subtle rounded bg-ivory-silk p-1.5 space-y-1.5"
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
                    <HeritageSelect
                      value={m.media_type}
                      onChange={(val) =>
                        setMediaItems((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, media_type: val as MediaDraft["media_type"] }
                              : item
                          )
                        )
                      }
                      buttonClassName="text-[10px] py-1 px-2 bg-sandstone-card"
                      options={[
                        { value: "IMAGE", label: "Photo" },
                        { value: "WEAVE_MACRO", label: "Weave Macro" },
                        { value: "DRAPE_VIDEO", label: "Drape Video" },
                      ]}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Link
              href="/admin/catalog"
              className="w-1/3 py-2.5 border border-antique-gold rounded text-xs text-center font-medium text-charcoal-ink hover:bg-ivory-silk transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={uploadingMedia || saving}
              className="w-2/3 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold hover:bg-deep-maroon disabled:opacity-60 transition"
            >
              {saving
                ? "Saving..."
                : isEdit
                ? "Save Saree Changes"
                : "Publish 1-of-1 Edition"}
            </button>
          </div>
        </form>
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
