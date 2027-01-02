"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, formatINR, API_BASE } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { HeritageImage } from "@/components/HeritageImage";
import { PincodeChecker } from "@/components/PincodeChecker";
import {
  ShieldCheck,
  Flame,
  MessageCircle,
  Sparkles,
  Clock,
  Truck,
  RefreshCw,
  Star,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
  Heart,
  Share2,
  Check,
  ShoppingBag,
} from "lucide-react";

interface ProductDetail {
  id: string;
  sku: string;
  title: string;
  slug: string;
  weave_type: string;
  fabric: string;
  zari_grade?: string;
  loom_hours?: number;
  color_primary?: string;
  border_type?: string;
  pallu_details?: string;
  length_meters?: number;
  width_inches?: number;
  blouse_included?: boolean;
  blouse_details?: string;
  care_instructions?: string;
  silk_mark_certified?: boolean;
  description?: string;
  weaver_story?: string;
  base_price: number;
  stock_qty: number;
  in_cart_count?: number;
  status: "ACTIVE" | "SOLD_ARCHIVE" | "DRAFT";
  weaver: { name: string; cluster_region: string };
  category: { name: string; hsn_code: string; gst_rate: number };
  media: { id: string; url: string; media_type: string }[];
  resolved_policy: {
    allow_cod: boolean;
    courier_partner: string;
    return_type: string;
    return_window_days: number;
    unboxing_video_mandatory: boolean;
  };
  lock_status: {
    is_reserved: boolean;
    reserved_by_current_user: boolean;
    available_units: number;
    expires_at: number | null;
  };
}

interface ReviewItem {
  id: string;
  rating: number;
  title?: string | null;
  comment?: string | null;
  reviewer_name: string;
  created_at: string;
}

interface ReviewsPayload {
  average_rating: number;
  review_count: number;
  can_review: boolean;
  reviews: ReviewItem[];
}

export default function ProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, cart, setDrawerOpen, reserveAndAddToCart, wishlistIds, toggleWishlist, deliveryLocation } = useStore();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState(false);
  const [inCartCount, setInCartCount] = useState(0);
  const [defaultPincode, setDefaultPincode] = useState("");
  const [defaultCity, setDefaultCity] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setDefaultPincode("");
      setDefaultCity("");
      return;
    }
    let active = true;
    apiFetch<{ city: string; pincode: string; is_default?: boolean }[]>("/addresses")
      .then((list) => {
        if (!active || !list || list.length === 0) return;
        const preferred = list.find((a) => a.is_default) || list[0];
        if (preferred?.pincode) {
          setDefaultPincode(preferred.pincode);
          setDefaultCity(preferred.city || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [selectedMediaIdx, setSelectedMediaIdx] = useState(0);
  const [mediaDir, setMediaDir] = useState<1 | -1>(1);
  const [zoomed, setZoomed] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const thumbStripRef = useRef<HTMLDivElement | null>(null);
  const swipeTouchRef = useRef<{ x: number; y: number; swiped: boolean } | null>(null);

  // Fullscreen pinch/drag/wheel zoom lightbox
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lbScale, setLbScale] = useState(1);
  const [lbOffset, setLbOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; ox: number; oy: number }>({
    active: false,
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
  });
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);

  const resetLightboxZoom = () => {
    setLbScale(1);
    setLbOffset({ x: 0, y: 0 });
  };

  const openLightbox = () => {
    resetLightboxZoom();
    setLightboxOpen(true);
  };

  // Reviews state
  const [reviewsData, setReviewsData] = useState<ReviewsPayload>({
    average_rating: 0,
    review_count: 0,
    can_review: false,
    reviews: [],
  });
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadReviews = () => {
    apiFetch<ReviewsPayload>(`/products/${params.slug}/reviews`)
      .then(setReviewsData)
      .catch(() => {});
  };

  useEffect(() => {
    apiFetch<ProductDetail>(`/products/${params.slug}`)
      .then(setProduct)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    loadReviews();
  }, [params.slug, user]);

  // Listen to SSE real-time inventory stream
  useEffect(() => {
    if (!product) return;
    const es = new EventSource(`${API_BASE}/events/inventory-stream`);
    es.addEventListener("inventory", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data);
        if (data.product_id === product.id) {
          if (data.event === "CART_DEMAND" && typeof data.in_cart_count === "number") {
            setInCartCount(data.in_cart_count);
          } else {
            setLiveStatus(data.event);
          }
        }
      } catch {
        // ignore
      }
    });
    return () => es.close();
  }, [product]);

  const handleReserve = async () => {
    if (!user) {
      router.push(`/login?next=/products/${params.slug}`);
      return;
    }
    if (!product) return;
    setReserving(true);
    setError(null);
    try {
      await reserveAndAddToCart({
        productId: product.id,
        slug: product.slug,
        title: product.title,
        weaveType: product.weave_type,
        weaverName: product.weaver.name,
        price: product.base_price,
        imageUrl:
          product.media?.[0]?.url ||
          "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80",
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not reserve saree");
    } finally {
      setReserving(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push(`/login?next=/products/${params.slug}`);
      return;
    }
    setSubmittingReview(true);
    try {
      await apiFetch(`/products/${params.slug}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          rating: reviewRating,
          title: reviewTitle || null,
          comment: reviewComment || null,
        }),
      });
      setReviewTitle("");
      setReviewComment("");
      loadReviews();
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return <div className="max-w-6xl mx-auto p-8 text-center">Loading heirloom details...</div>;
  }
  if (!product) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center">
        <h1 className="font-serif text-3xl text-kanjeevaram-maroon">Saree Not Found</h1>
        <Link href="/collections" className="mt-4 inline-block underline text-sm">
          Return to Collections
        </Link>
      </div>
    );
  }

  const isArchived = product.status === "SOLD_ARCHIVE" || product.stock_qty === 0 || liveStatus === "SOLD";
  const isInCart = cart.some((item) => item.productId === product.id);
  const displayInCartCount = inCartCount > 0 ? inCartCount : product.in_cart_count || 0;

  const mediaList =
    product.media && product.media.length > 0
      ? product.media
      : [
          {
            id: "default",
            url: "",
            media_type: "IMAGE",
          },
        ];
  const activeMedia = mediaList[selectedMediaIdx] || mediaList[0];
  const hasRealMedia = Boolean(activeMedia?.url);

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: product.title,
          text: `${product.title} — Sasilks`,
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2000);
      }
    } catch {
      // user cancelled native share sheet
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-6 pb-24 sm:py-10 sm:pb-10 space-y-12 sm:space-y-14 overflow-x-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-[580px_1fr] gap-8 lg:gap-10 items-stretch">
      {/* Multi-Media Zoom Gallery & Drape Video (Thumbnails Left Top-to-Bottom on sm+) */}
      <div className="flex flex-col-reverse sm:flex-row gap-3 items-start sm:items-stretch min-w-0 w-full sm:max-w-[580px] sm:mx-auto lg:mx-0">
        {mediaList.length > 1 && (
          <div className="relative w-full sm:w-20 shrink-0">
            <div className="sm:absolute sm:inset-0 flex sm:flex-col items-center gap-1.5">
              <button
                type="button"
                aria-label="Scroll thumbnails previous"
                onClick={() =>
                  thumbStripRef.current?.scrollBy({
                    top: -160,
                    left: -160,
                    behavior: "smooth",
                  })
                }
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-ivory-silk/95 border border-outline-subtle text-kanjeevaram-maroon flex items-center justify-center hover:bg-ivory-silk transition shadow-sm shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5 sm:hidden" />
                <ChevronUp className="w-4 h-4 hidden sm:block" />
              </button>

              <div
                ref={thumbStripRef}
                className="flex sm:flex-col gap-2 sm:gap-2.5 overflow-x-auto sm:overflow-y-auto sm:overflow-x-hidden flex-1 min-w-0 sm:min-h-0 w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {mediaList.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMediaIdx(idx);
                      setZoomed(false);
                    }}
                    className={`w-12 h-16 sm:w-20 sm:h-24 rounded border overflow-hidden shrink-0 ${
                      idx === selectedMediaIdx
                        ? "border-kanjeevaram-maroon ring-1 ring-kanjeevaram-maroon"
                        : "border-outline-subtle"
                    }`}
                  >
                    {m.media_type === "DRAPE_VIDEO" ? (
                      <div className="w-full h-full bg-charcoal-ink text-ivory-silk text-[9px] sm:text-[10px] flex items-center justify-center">
                        Drape Video
                      </div>
                    ) : (
                      <img src={m.url} alt="" className="w-full h-full object-cover" />
                    )}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Scroll thumbnails next"
                onClick={() =>
                  thumbStripRef.current?.scrollBy({
                    top: 160,
                    left: 160,
                    behavior: "smooth",
                  })
                }
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-ivory-silk/95 border border-outline-subtle text-kanjeevaram-maroon flex items-center justify-center hover:bg-ivory-silk transition shadow-sm shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5 sm:hidden" />
                <ChevronDown className="w-4 h-4 hidden sm:block" />
              </button>
            </div>
          </div>
        )}
        <div
          onTouchStart={(e) => {
            if (e.touches.length !== 1) return;
            swipeTouchRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              swiped: false,
            };
          }}
          onTouchEnd={(e) => {
            const start = swipeTouchRef.current;
            if (!start || mediaList.length <= 1 || e.changedTouches.length === 0) return;
            const dx = e.changedTouches[0].clientX - start.x;
            const dy = e.changedTouches[0].clientY - start.y;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
              start.swiped = true;
              setZoomed(false);
              if (dx < 0) {
                setSelectedMediaIdx((idx) => (idx + 1) % mediaList.length);
              } else {
                setSelectedMediaIdx((idx) => (idx - 1 + mediaList.length) % mediaList.length);
              }
            }
          }}
          onMouseMove={(e) => {
            if (!zoomed) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
            setZoomOrigin({ x, y });
          }}
          onMouseLeave={() => setZoomed(false)}
          onClick={() => {
            if (swipeTouchRef.current?.swiped) {
              swipeTouchRef.current = null;
              return;
            }
            if (!hasRealMedia || activeMedia.media_type === "DRAPE_VIDEO") return;
            if (typeof window !== "undefined" && window.innerWidth < 640) {
              openLightbox();
            } else {
              setZoomed((z) => !z);
            }
          }}
          className={`flex-1 w-full relative aspect-[4/5] rounded-xl overflow-hidden border border-outline-subtle bg-sandstone-card ${
            !hasRealMedia || activeMedia.media_type === "DRAPE_VIDEO"
              ? ""
              : zoomed
                ? "cursor-zoom-out"
                : "cursor-zoom-in"
          }`}
        >
          {activeMedia.media_type === "DRAPE_VIDEO" && hasRealMedia ? (
            <video src={activeMedia.url} controls autoPlay muted loop className="w-full h-full object-cover" />
          ) : !hasRealMedia ? (
            <HeritageImage
              src={null}
              alt={product.title}
              label={product.weave_type}
              className="w-full h-full"
            />
          ) : (
            <div
              key={`pdp-media-${selectedMediaIdx}`}
              style={{ transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%` }}
              className={`${mediaDir === 1 ? "t-slide-from-right" : "t-slide-from-left"} w-full h-full transition-transform duration-200 ${
                zoomed ? "scale-[2.2]" : "scale-100"
              }`}
            >
              <HeritageImage
                src={activeMedia.url}
                alt={product.title}
                label={product.weave_type}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {/* Top-right overlay on image: Magnifier, Wishlist, Share */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            {hasRealMedia && activeMedia.media_type !== "DRAPE_VIDEO" && (
              <button
                type="button"
                aria-label="Open fullscreen zoom"
                onClick={(e) => {
                  e.stopPropagation();
                  openLightbox();
                }}
                className="p-2 sm:px-2.5 sm:py-1.5 rounded bg-ivory-silk/90 border border-outline-subtle text-kanjeevaram-maroon flex items-center gap-1 text-[11px] font-medium hover:bg-ivory-silk transition shadow-sm"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Inspect</span>
              </button>
            )}
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                const ok = await toggleWishlist(product.id);
                if (!ok) router.push(`/login?next=/products/${params.slug}`);
              }}
              aria-label={wishlistIds.includes(product.id) ? "Remove from wishlist" : "Save to wishlist"}
              title={wishlistIds.includes(product.id) ? "Saved in Wishlist" : "Save to Wishlist"}
              className="p-2 rounded-full bg-ivory-silk/90 border border-outline-subtle text-kanjeevaram-maroon flex items-center justify-center hover:bg-ivory-silk transition shadow-sm"
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  wishlistIds.includes(product.id) ? "fill-kanjeevaram-maroon" : ""
                }`}
              />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleShare();
              }}
              aria-label="Share saree"
              title="Share saree"
              className="p-2 rounded-full bg-ivory-silk/90 border border-outline-subtle text-kanjeevaram-maroon flex items-center justify-center hover:bg-ivory-silk transition shadow-sm"
            >
              {copiedShare ? (
                <Check className="w-3.5 h-3.5 text-success" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {mediaList.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomed(false);
                  setMediaDir(-1);
                  setSelectedMediaIdx((idx) => (idx - 1 + mediaList.length) % mediaList.length);
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-ivory-silk/90 border border-outline-subtle text-kanjeevaram-maroon flex items-center justify-center hover:bg-ivory-silk transition"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomed(false);
                  setMediaDir(1);
                  setSelectedMediaIdx((idx) => (idx + 1) % mediaList.length);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-ivory-silk/90 border border-outline-subtle text-kanjeevaram-maroon flex items-center justify-center hover:bg-ivory-silk transition"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <span className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded bg-charcoal-ink/75 text-ivory-silk text-[11px] font-medium tabular-nums">
                {selectedMediaIdx + 1} / {mediaList.length}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Details */}
      <div className="flex flex-col gap-5 min-w-0">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kanjeevaram-maroon">
            <span>{product.category.name}</span>
            <span>•</span>
            <span>Edition {product.sku}</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-charcoal-ink mt-2">
            {product.title}
          </h1>
          <p className="text-2xl font-semibold text-kanjeevaram-maroon tabular-nums mt-3">
            {formatINR(product.base_price)}{" "}
            <span className="text-xs font-normal text-muted-bronze">
              (+ {product.category.gst_rate}% Handloom GST, HSN {product.category.hsn_code})
            </span>
          </p>

          {!isArchived && (product.stock_qty < 10 || displayInCartCount > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {product.stock_qty < 10 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-kanjeevaram-maroon/10 border border-kanjeevaram-maroon/30 text-kanjeevaram-maroon font-semibold">
                  {product.stock_qty === 1 ? "Only 1 left" : `${product.stock_qty} left`}
                </span>
              )}
              {displayInCartCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-warning/10 border border-warning/35 text-warning font-semibold">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  In {displayInCartCount} {displayInCartCount === 1 ? "bag" : "bags"} • Going fast
                </span>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded bg-error/10 border border-error text-error text-sm">
            {error}
          </div>
        )}

        {/* Primary CTAs (Desktop / Tablet inline near top: Customize left, Add to Cart right) */}
        <div className="hidden sm:block">
          <div className="grid grid-cols-2 gap-3">
            <Link
              href={`/bespoke?source=${product.id}&occasion=Add-on+Consultation`}
              className="px-3 py-2.5 border border-antique-gold text-kanjeevaram-maroon rounded flex flex-col items-center justify-center hover:bg-parchment-hover transition text-center"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-sm">
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Customize</span>
              </span>
              <span className="text-[10px] font-normal text-muted-bronze leading-tight mt-0.5">
                Fall &amp; Pico, Kuchu Tassels, or Custom Blouse Stitching
              </span>
            </Link>

            {isArchived ? (
              <Link
                href={`/bespoke?source=${product.id}`}
                className="py-3.5 px-4 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold text-sm flex items-center justify-center gap-2 hover:bg-kanjeevaram-maroon/90 transition"
              >
                <Sparkles className="w-4 h-4 text-antique-gold" />
                Request Weave
              </Link>
            ) : isInCart ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="py-3.5 px-4 bg-antique-gold text-charcoal-ink rounded font-semibold text-sm flex items-center justify-center gap-2 hover:bg-antique-gold/90 transition"
              >
                <ShoppingBag className="w-4 h-4" />
                Go to Cart
              </button>
            ) : (
              <button
                onClick={handleReserve}
                disabled={reserving}
                className="py-3.5 px-4 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold text-sm flex items-center justify-center gap-2 hover:bg-kanjeevaram-maroon/90 transition disabled:opacity-60"
              >
                <ShoppingBag className="w-4 h-4 text-antique-gold" />
                {reserving ? "Adding..." : "Add to Cart"}
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Resolved Policy Rule Pills */}
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-sandstone-card border border-outline-subtle">
            <ShieldCheck className="w-3.5 h-3.5 text-kanjeevaram-maroon" />
            {product.resolved_policy.allow_cod ? "Cash on Delivery Available" : "Online Payment Only"}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-sandstone-card border border-outline-subtle">
            <Truck className="w-3.5 h-3.5 text-kanjeevaram-maroon" />
            Insured via {product.resolved_policy.courier_partner}
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-sandstone-card border border-outline-subtle">
            <RefreshCw className="w-3.5 h-3.5 text-kanjeevaram-maroon" />
            {product.resolved_policy.return_type.replace("_", " ")} ({product.resolved_policy.return_window_days}d)
          </span>
        </div>

        {/* Pincode Serviceability Checker */}
        <PincodeChecker
          allowAddressPicker
          initialPincode={deliveryLocation?.pincode || defaultPincode}
          autoCheck={Boolean(deliveryLocation?.pincode || defaultPincode)}
          label={
            (deliveryLocation?.pincode || defaultPincode)
              ? `Delivery to ${(deliveryLocation?.city || defaultCity) ? `${deliveryLocation?.city || defaultCity} ` : ""}(${deliveryLocation?.pincode || defaultPincode})`
              : "Check Delivery to Your Pincode"
          }
        />

        {/* Specs (above description, stretches to match image pane bottom) */}
        <div className="flex-1 p-4 bg-sandstone-card border border-outline-subtle rounded-lg flex flex-col justify-between text-sm">
          <div>
            <p className="text-xs tracking-wide text-kanjeevaram-maroon font-semibold mb-2.5">
              Weave &amp; Craft Details
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 [&>div]:min-w-0 [&>div]:break-words">
            <div>
              <span className="text-xs text-muted-bronze block">Weave Technique</span>
              <span className="font-medium">{product.weave_type}</span>
            </div>
            <div>
              <span className="text-xs text-muted-bronze block">Fabric</span>
              <span className="font-medium">{product.fabric}</span>
            </div>
            {product.color_primary && (
              <div>
                <span className="text-xs text-muted-bronze block">Color &amp; Tone</span>
                <span className="font-medium">{product.color_primary}</span>
              </div>
            )}
            {product.zari_grade && (
              <div>
                <span className="text-xs text-muted-bronze block">Zari Grade</span>
                <span className="font-medium">{product.zari_grade}</span>
              </div>
            )}
            {product.border_type && (
              <div>
                <span className="text-xs text-muted-bronze block">Border Style</span>
                <span className="font-medium">{product.border_type}</span>
              </div>
            )}
            {product.pallu_details && (
              <div>
                <span className="text-xs text-muted-bronze block">Pallu Craft</span>
                <span className="font-medium">{product.pallu_details}</span>
              </div>
            )}
            {(product.length_meters || product.width_inches) && (
              <div>
                <span className="text-xs text-muted-bronze block">Dimensions</span>
                <span className="font-medium tabular-nums">
                  {product.length_meters || 6.2}m &times; {product.width_inches || 46}&quot;
                </span>
              </div>
            )}
            {product.loom_hours && (
              <div>
                <span className="text-xs text-muted-bronze block">Loom Hours</span>
                <span className="font-medium tabular-nums">{product.loom_hours} hrs</span>
              </div>
            )}
            {product.blouse_details && (
              <div className="col-span-2">
                <span className="text-xs text-muted-bronze block">Blouse Piece</span>
                <span className="font-medium">{product.blouse_details}</span>
              </div>
            )}
            {product.care_instructions && (
              <div className="col-span-2 pt-2 border-t border-outline-subtle">
                <span className="text-xs text-muted-bronze block">Care Instructions</span>
                <span className="text-xs text-muted-bronze">{product.care_instructions}</span>
              </div>
            )}
          </div>
          </div>
        </div>
      </div>
      </div>

      {/* Editorial Description & Weaver Story Below Image/Details Row */}
      <div className="space-y-4">
        {product.description && (
          <div className="p-4 bg-sandstone-card border border-outline-subtle rounded-lg space-y-1">
            <p className="text-xs tracking-wide text-kanjeevaram-maroon font-semibold">
              Editorial Description
            </p>
            <p className="text-sm text-charcoal-ink leading-relaxed">
              {product.description}
            </p>
          </div>
        )}

        <div className="p-4 border-l-2 border-antique-gold bg-sandstone-card">
          <p className="text-xs uppercase tracking-wider text-kanjeevaram-maroon font-semibold">
            Master Weaver Provenance • {product.weaver.name} ({product.weaver.cluster_region})
          </p>
          <p className="text-sm text-charcoal-ink mt-1 leading-relaxed">
            {product.weaver_story ||
              "Handcrafted on a traditional pit loom by our invite-only master weaver guild."}
          </p>
        </div>
      </div>

      {/* Customer Reviews Below Product */}
      <section className="border-t border-outline-subtle pt-10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
            Customer Reviews ({reviewsData.review_count})
          </h2>
          {reviewsData.review_count > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-sandstone-card border border-outline-subtle rounded text-xs font-semibold text-kanjeevaram-maroon tabular-nums">
              <Star className="w-4 h-4 fill-antique-gold text-antique-gold" />
              <span>{reviewsData.average_rating} / 5</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 items-start">
          <div className="space-y-4 min-w-0">

          {reviewsData.reviews.length === 0 ? (
            <div className="p-8 bg-sandstone-card border border-outline-subtle rounded-lg text-sm text-muted-bronze">
              No reviews yet. Be the first patron to share your impression of this weave.
            </div>
          ) : (
            <div className="space-y-3">
              {reviewsData.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 bg-sandstone-card border border-outline-subtle rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= rev.rating
                              ? "fill-antique-gold text-antique-gold"
                              : "text-outline-subtle"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-muted-bronze">
                      {new Date(rev.created_at).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  {rev.title && (
                    <p className="font-serif text-lg font-bold text-charcoal-ink">{rev.title}</p>
                  )}
                  {rev.comment && (
                    <p className="text-sm text-charcoal-ink leading-relaxed">{rev.comment}</p>
                  )}
                  <p className="text-[11px] font-medium text-kanjeevaram-maroon pt-1">
                    &mdash; {rev.reviewer_name}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Write a Review Form (Verified Purchasers Only) */}
        {reviewsData.can_review ? (
          <form
            onSubmit={handleReviewSubmit}
            className="bg-sandstone-card border border-outline-subtle rounded-xl p-6 space-y-4 text-xs"
          >
            <h3 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Write a Review
            </h3>
            <div>
              <label className="block font-medium mb-1.5">Your Rating</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    className="p-1"
                    aria-label={`Rate ${n} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        n <= reviewRating
                          ? "fill-antique-gold text-antique-gold"
                          : "text-outline-subtle"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Headline (Optional)</label>
              <input
                placeholder="e.g. Exquisite zari & drape"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">
                Your Review <span className="text-error">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder="Share your thoughts on the silk texture, border, or craftsmanship..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk"
              />
            </div>
            <button
              type="submit"
              disabled={submittingReview}
              className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon disabled:opacity-60 transition"
            >
              {submittingReview ? "Submitting..." : "Submit Verified Review"}
            </button>
          </form>
        ) : (
          <div className="bg-sandstone-card border border-outline-subtle rounded-xl p-6 space-y-3 text-xs">
            <h3 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Verified Patron Reviews
            </h3>
            <p className="text-muted-bronze leading-relaxed">
              Only customers who have purchased this saree can share a review.
            </p>
            {!user && (
              <Link
                href={`/login?next=/products/${params.slug}`}
                className="inline-block px-4 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon transition"
              >
                Sign In to Verify Purchase
              </Link>
            )}
          </div>
        )}
        </div>
      </section>

      {/* Sticky Mobile Bottom Action Bar: Customize (left) & Add to Cart / Reserve (right) */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-ivory-silk/95 backdrop-blur border-t border-outline-subtle px-3 py-2.5 flex items-center gap-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        <Link
          href={`/bespoke?source=${product.id}&occasion=Add-on+Consultation`}
          className="flex-1 py-3 px-3 border border-antique-gold bg-sandstone-card text-kanjeevaram-maroon rounded font-semibold text-xs flex items-center justify-center gap-1.5"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Customize</span>
        </Link>

        {isArchived ? (
          <Link
            href={`/bespoke?source=${product.id}`}
            className="flex-1 py-3 px-3 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold text-xs flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-antique-gold shrink-0" />
            <span>Request Weave</span>
          </Link>
        ) : isInCart ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex-1 py-3 px-3 bg-antique-gold text-charcoal-ink rounded font-semibold text-xs flex items-center justify-center gap-1.5"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>Go to Cart</span>
          </button>
        ) : (
          <button
            onClick={handleReserve}
            disabled={reserving}
            className="flex-1 py-3 px-3 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <ShoppingBag className="w-4 h-4 text-antique-gold shrink-0" />
            <span>{reserving ? "Adding..." : "Add to Cart"}</span>
          </button>
        )}
      </div>

      {/* Fullscreen Pinch, Pan & Wheel Zoom Lightbox */}
      {lightboxOpen && activeMedia.media_type !== "DRAPE_VIDEO" && (
        <div className="fixed inset-0 z-[80] bg-charcoal-ink/95 flex flex-col select-none">
          {/* Top Lightbox Controls */}
          <div className="px-4 py-3 flex items-center justify-between text-ivory-silk border-b border-ivory-silk/15 shrink-0">
            <span className="text-xs font-medium truncate max-w-[55%]">
              {product.title} ({Math.round(lbScale * 100)}%)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => {
                  const next = Math.max(1, +(lbScale - 0.5).toFixed(2));
                  setLbScale(next);
                  if (next === 1) setLbOffset({ x: 0, y: 0 });
                }}
                className="p-2 rounded-full bg-ivory-silk/10 hover:bg-ivory-silk/20"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setLbScale((s) => Math.min(4, +(s + 0.5).toFixed(2)))}
                className="p-2 rounded-full bg-ivory-silk/10 hover:bg-ivory-silk/20"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom"
                onClick={resetLightboxZoom}
                className="p-2 rounded-full bg-ivory-silk/10 hover:bg-ivory-silk/20"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Close zoom"
                onClick={() => setLightboxOpen(false)}
                className="p-2 rounded-full bg-kanjeevaram-maroon text-ivory-silk hover:bg-deep-maroon"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Zoom Canvas */}
          <div
            className="flex-1 relative overflow-hidden flex items-center justify-center touch-none"
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.25 : -0.25;
              const next = Math.max(1, Math.min(4, +(lbScale + delta).toFixed(2)));
              setLbScale(next);
              if (next === 1) setLbOffset({ x: 0, y: 0 });
            }}
            onDoubleClick={() => {
              if (lbScale > 1) {
                resetLightboxZoom();
              } else {
                setLbScale(2.5);
              }
            }}
            onMouseDown={(e) => {
              if (lbScale <= 1) return;
              dragRef.current = {
                active: true,
                x: e.clientX,
                y: e.clientY,
                ox: lbOffset.x,
                oy: lbOffset.y,
              };
            }}
            onMouseMove={(e) => {
              if (!dragRef.current.active) return;
              setLbOffset({
                x: dragRef.current.ox + (e.clientX - dragRef.current.x),
                y: dragRef.current.oy + (e.clientY - dragRef.current.y),
              });
            }}
            onMouseUp={() => {
              dragRef.current.active = false;
            }}
            onMouseLeave={() => {
              dragRef.current.active = false;
            }}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                pinchRef.current = { dist: Math.hypot(dx, dy), scale: lbScale };
              } else if (e.touches.length === 1 && lbScale > 1) {
                dragRef.current = {
                  active: true,
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                  ox: lbOffset.x,
                  oy: lbOffset.y,
                };
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && pinchRef.current) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                const next = Math.max(
                  1,
                  Math.min(4, +(pinchRef.current.scale * (dist / pinchRef.current.dist)).toFixed(2))
                );
                setLbScale(next);
                if (next === 1) setLbOffset({ x: 0, y: 0 });
              } else if (e.touches.length === 1 && dragRef.current.active) {
                setLbOffset({
                  x: dragRef.current.ox + (e.touches[0].clientX - dragRef.current.x),
                  y: dragRef.current.oy + (e.touches[0].clientY - dragRef.current.y),
                });
              }
            }}
            onTouchEnd={() => {
              pinchRef.current = null;
              dragRef.current.active = false;
            }}
          >
            <img
              src={activeMedia.url}
              alt={product.title}
              draggable={false}
              style={{
                transform: `translate(${lbOffset.x}px, ${lbOffset.y}px) scale(${lbScale})`,
              }}
              className="max-h-[85vh] max-w-[95vw] object-contain transition-transform duration-75"
            />

            {mediaList.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() => {
                    resetLightboxZoom();
                    setSelectedMediaIdx((idx) => (idx - 1 + mediaList.length) % mediaList.length);
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-ivory-silk/90 text-kanjeevaram-maroon flex items-center justify-center shadow"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => {
                    resetLightboxZoom();
                    setSelectedMediaIdx((idx) => (idx + 1) % mediaList.length);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-ivory-silk/90 text-kanjeevaram-maroon flex items-center justify-center shadow"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          <p className="py-2 text-center text-[11px] text-ivory-silk/80 shrink-0">
            Pinch, scroll, or double-tap to zoom • Drag to pan weave details
          </p>
        </div>
      )}
    </div>
  );
}
