"use client";

import { useEffect, useState } from "react";
import { Plus, X, Upload, Trash2 } from "lucide-react";
import { apiFetch, uploadMediaFile } from "@/lib/api";
import { ImageCropModal } from "@/components/ImageCropModal";
import { HeritageSelect } from "@/components/ui/HeritageSelect";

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
  bg_variant: string;
  display_order: number;
  is_active: boolean;
}

const EMPTY_FORM = {
  badge_text: "",
  headline: "",
  highlight_text: "",
  subheadline: "",
  cta_label: "Explore Collection",
  cta_href: "/collections",
  secondary_cta_label: "",
  secondary_cta_href: "",
  media_url: "",
  media_type: "IMAGE",
  callout_title: "",
  callout_subtitle: "",
  bg_variant: "DEEP_MAROON",
  display_order: 0,
  is_active: true,
};

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showSecondaryBtn, setShowSecondaryBtn] = useState(false);
  const [showCallout, setShowCallout] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [marqueeItems, setMarqueeItems] = useState<string[]>([
    "Handwoven in India",
    "Direct from Invite-Only Master Weavers",
    "Complimentary Insured Dispatch",
  ]);
  const [savingMarquee, setSavingMarquee] = useState(false);
  const [showMarqueeModal, setShowMarqueeModal] = useState(false);
  const [defaultBannerEnabled, setDefaultBannerEnabled] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    apiFetch<HeroBanner[]>("/admin/banners")
      .then(setBanners)
      .catch(() => setBanners([]));
    apiFetch<{ items: string[] }>("/banners/marquee")
      .then((res) => {
        if (res.items?.length) setMarqueeItems(res.items);
      })
      .catch(() => {});
    apiFetch<{ enabled: boolean }>("/banners/default-status")
      .then((res) => setDefaultBannerEnabled(Boolean(res.enabled)))
      .catch(() => setDefaultBannerEnabled(true));
  };

  const toggleDefaultBanner = async () => {
    const next = !defaultBannerEnabled;
    const res = await apiFetch<{ enabled: boolean }>("/admin/banners/default-status", {
      method: "PUT",
      body: JSON.stringify({ enabled: next }),
    });
    setDefaultBannerEnabled(res.enabled);
    setMsg(`Default hero banner turned ${res.enabled ? "ON" : "OFF"}.`);
  };

  const saveMarquee = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = marqueeItems.map((s) => s.trim()).filter(Boolean);
    if (clean.length === 0) return;
    setSavingMarquee(true);
    try {
      const res = await apiFetch<{ items: string[] }>("/admin/banners/marquee", {
        method: "PUT",
        body: JSON.stringify({ items: clean }),
      });
      setMarqueeItems(res.items);
      setShowMarqueeModal(false);
      setMsg("Updated scrolling hero text.");
    } finally {
      setSavingMarquee(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      badge_text: form.badge_text || null,
      highlight_text: form.highlight_text || null,
      secondary_cta_label: form.secondary_cta_label || null,
      secondary_cta_href: form.secondary_cta_href || null,
      callout_title: form.callout_title || null,
      callout_subtitle: form.callout_subtitle || null,
      display_order: Number(form.display_order),
    };

    if (editingId) {
      await apiFetch(`/admin/banners/${editingId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setMsg("Updated hero banner.");
    } else {
      await apiFetch("/admin/banners", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setMsg("Created new hero banner.");
    }
    setEditingId(null);
    setShowFormModal(false);
    setForm(EMPTY_FORM);
    load();
  };

  const openNewBanner = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowSecondaryBtn(false);
    setShowCallout(false);
    setShowFormModal(true);
  };

  const startEdit = (b: HeroBanner) => {
    setEditingId(b.id);
    setForm({
      badge_text: b.badge_text || "",
      headline: b.headline,
      highlight_text: b.highlight_text || "",
      subheadline: b.subheadline,
      cta_label: b.cta_label,
      cta_href: b.cta_href,
      secondary_cta_label: b.secondary_cta_label || "",
      secondary_cta_href: b.secondary_cta_href || "",
      media_url: b.media_url,
      media_type: b.media_type,
      callout_title: b.callout_title || "",
      callout_subtitle: b.callout_subtitle || "",
      bg_variant: b.bg_variant === "IVORY" ? "IVORY" : "DEEP_MAROON",
      display_order: b.display_order,
      is_active: b.is_active,
    });
    setShowSecondaryBtn(Boolean(b.secondary_cta_label || b.secondary_cta_href));
    setShowCallout(Boolean(b.callout_title || b.callout_subtitle));
    setShowFormModal(true);
  };

  const toggleActive = async (b: HeroBanner) => {
    await apiFetch(`/admin/banners/${b.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !b.is_active }),
    });
    load();
  };

  const deleteBanner = async (id: string) => {
    await apiFetch(`/admin/banners/${id}`, { method: "DELETE" });
    setMsg("Banner deleted.");
    load();
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-sm">
          {msg}
        </div>
      )}

      {/* Default Hero Banner Toggle Card */}
      <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-lg font-bold text-kanjeevaram-maroon">
              Default Heritage Hero Banner
            </h2>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                defaultBannerEnabled
                  ? "bg-emerald-900/10 text-emerald-800 border border-emerald-800/30"
                  : "bg-charcoal-ink/10 text-muted-bronze border border-outline-subtle"
              }`}
            >
              {defaultBannerEnabled ? "Active" : "Off"}
            </span>
          </div>
          <p className="text-[11px] text-muted-bronze">
            &ldquo;Woven Once. Cherished Forever.&rdquo; — built-in default slide shown on the homepage.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleDefaultBanner}
          className={`px-3.5 py-1.5 rounded-sm font-medium border transition ${
            defaultBannerEnabled
              ? "border-antique-gold bg-ivory-silk text-kanjeevaram-maroon hover:bg-parchment-hover"
              : "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon hover:bg-deep-maroon"
          }`}
        >
          {defaultBannerEnabled ? "Turn Off" : "Turn On"}
        </button>
      </div>

      {/* Compact Scrolling Hero Strip Preview Card at Top */}
      <div className="bg-sandstone-card/70 border border-outline-subtle rounded-lg p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Hero Scrolling Strip Text
            </h2>
            <p className="text-[11px] text-muted-bronze">
              {marqueeItems.length} phrase{marqueeItems.length === 1 ? "" : "s"} &bull; separator dots (&bull;) added automatically
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowMarqueeModal(true)}
            className="px-3 py-1.5 bg-kanjeevaram-maroon text-ivory-silk rounded-sm font-medium shrink-0 hover:bg-deep-maroon transition"
          >
            Edit
          </button>
        </div>
        <div className="rounded overflow-hidden bg-deep-maroon py-2">
          <div className="animate-heritage-marquee text-[11px] tracking-[0.18em] uppercase text-gold-shimmer font-medium">
            <span className="px-6">{marqueeItems.join(" \u2022 ")}</span>
            <span className="px-6" aria-hidden="true">
              {marqueeItems.join(" \u2022 ")}
            </span>
          </div>
        </div>
      </div>

      {/* Edit Scrolling Hero Strip Modal */}
      {showMarqueeModal && (
        <div
          style={{ marginTop: 0 }}
          className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveMarquee}
            className="bg-sandstone-card border border-outline-subtle rounded-xl max-w-lg w-full p-5 sm:p-6 space-y-3 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-2.5">
              <div>
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Edit Hero Scrolling Strip
                </h2>
                <p className="text-[11px] text-muted-bronze">
                  Edit only text phrases — dots (&bull;) are added automatically between items.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMarqueeModal(false)}
                aria-label="Close scrolling text modal"
                className="p-1.5 rounded-full hover:bg-ivory-silk"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              {marqueeItems.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-kanjeevaram-maroon font-bold text-sm px-1">&bull;</span>
                  <input
                    required
                    value={item}
                    onChange={(e) => {
                      const next = [...marqueeItems];
                      next[idx] = e.target.value;
                      setMarqueeItems(next);
                    }}
                    placeholder="Enter scrolling text phrase..."
                    className="flex-1 px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                  />
                  {marqueeItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setMarqueeItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove phrase"
                      className="p-1.5 rounded border border-error/40 text-error hover:bg-error hover:text-on-error transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMarqueeItems((prev) => [...prev, ""])}
                className="inline-flex items-center gap-1 px-3 py-2 rounded border border-antique-gold text-kanjeevaram-maroon font-medium hover:bg-parchment-hover"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Phrase
              </button>
              <button
                type="submit"
                disabled={savingMarquee}
                className="px-5 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold hover:bg-deep-maroon disabled:opacity-60"
              >
                {savingMarquee ? "Saving..." : "Save Scrolling Text"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Existing Banners List (Always Shown First) */}
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
          Hero Carousel Slides ({banners.length})
        </h2>
        {banners.length === 0 ? (
          <div className="p-10 bg-sandstone-card border border-outline-subtle rounded-lg text-center text-xs text-muted-bronze">
            No hero banners yet. Tap the + button at the bottom right to create one.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {banners.map((b) => (
              <div
                key={b.id}
                className="p-4 bg-ivory-silk border border-outline-subtle rounded-lg flex gap-4 text-xs"
              >
                <img
                  src={b.media_url}
                  alt={b.headline}
                  className="w-24 h-20 object-cover rounded-sm border border-outline-subtle shrink-0 bg-sandstone-card"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-serif text-lg font-bold text-kanjeevaram-maroon truncate">
                      #{b.display_order} {b.headline} {b.highlight_text}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold shrink-0 ${
                        b.is_active
                          ? "bg-kanjeevaram-maroon/10 text-kanjeevaram-maroon"
                          : "bg-archived-charcoal/15 text-muted-bronze"
                      }`}
                    >
                      {b.is_active ? "ACTIVE" : "HIDDEN"}
                    </span>
                  </div>
                  <p className="text-muted-bronze line-clamp-2">{b.subheadline}</p>
                  <p className="text-[11px] text-charcoal-ink/75 truncate flex items-center gap-1.5">
                    <span
                      className={`inline-block w-2.5 h-2.5 rounded-full border border-outline-subtle shrink-0 ${
                        b.bg_variant === "IVORY" ? "bg-ivory-silk" : "bg-deep-maroon"
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {b.bg_variant === "IVORY" ? "Ivory Silk" : "Deep Maroon"} &bull; CTA: {b.cta_label} ({b.cta_href})
                    </span>
                  </p>
                  <div className="flex gap-2 pt-1.5">
                    <button
                      onClick={() => startEdit(b)}
                      className="px-2.5 py-1 bg-kanjeevaram-maroon text-ivory-silk rounded-sm hover:bg-deep-maroon transition"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => toggleActive(b)}
                      className="px-2.5 py-1 border border-kanjeevaram-maroon text-kanjeevaram-maroon rounded-sm hover:bg-parchment-hover transition"
                    >
                      {b.is_active ? "Hide" : "Activate"}
                    </button>
                    <button
                      onClick={() => deleteBanner(b.id)}
                      className="px-2.5 py-1 border border-error/50 text-error rounded-sm hover:bg-error hover:text-on-error"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Floating Bottom-Right Add Banner Button */}
      <button
        type="button"
        onClick={openNewBanner}
        aria-label="Add new hero banner"
        title="Add Hero Banner"
        className="fixed bottom-20 lg:bottom-6 right-5 z-40 inline-flex items-center gap-2 p-3.5 sm:px-4 sm:py-3 rounded bg-kanjeevaram-maroon text-ivory-silk border border-outline-subtle shadow-lg hover:bg-deep-maroon transition"
      >
        <Plus className="w-5 h-5 text-gold-shimmer" />
        <span className="hidden sm:inline text-xs font-semibold">Add Banner</span>
      </button>

      {/* Add / Edit Hero Banner Modal */}
      {showFormModal && (
        <div
          style={{ marginTop: 0 }}
          className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSave}
            className="bg-sandstone-card border border-outline-subtle rounded-xl max-w-2xl w-full p-5 sm:p-6 space-y-3 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-2.5">
              <div>
                <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                  {editingId ? "Edit Hero Banner" : "Add Customizable Hero Banner"}
                </h2>
                <p className="text-[11px] text-muted-bronze">
                  Fields marked <span className="text-error font-semibold">*</span> are mandatory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowFormModal(false);
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                }}
                aria-label="Close banner form"
                className="p-1.5 rounded-full hover:bg-ivory-silk"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

          {/* All Banner Fields Directly Editable */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold">
                    Badge Text (Optional)
                  </label>
                  {form.badge_text && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, badge_text: "" })}
                      className="text-[10px] text-error hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  placeholder="e.g. Bridal Muhurtham Atelier"
                  value={form.badge_text}
                  onChange={(e) => setForm({ ...form, badge_text: e.target.value })}
                  className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1.5">
                  Background Theme
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      value: "DEEP_MAROON",
                      label: "Deep Maroon",
                      hint: "Ivory text & gold accent",
                      swatch: "bg-deep-maroon text-ivory-silk",
                    },
                    {
                      value: "IVORY",
                      label: "Ivory Silk",
                      hint: "Charcoal text & maroon accent",
                      swatch: "bg-ivory-silk text-charcoal-ink border border-outline-subtle",
                    },
                  ].map((opt) => {
                    const selected = form.bg_variant === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm({ ...form, bg_variant: opt.value })}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition ${
                          selected
                            ? "border-kanjeevaram-maroon bg-parchment-hover/70 ring-1 ring-kanjeevaram-maroon/25"
                            : "border-outline-subtle bg-ivory-silk hover:border-kanjeevaram-maroon/60"
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-md shrink-0 flex items-center justify-center text-[10px] font-serif font-bold ${opt.swatch}`}
                          aria-hidden="true"
                        >
                          Aa
                        </span>
                        <span className="min-w-0 leading-tight">
                          <span className="block text-xs font-semibold text-charcoal-ink truncate">
                            {opt.label}
                          </span>
                          <span className="block text-[10px] text-muted-bronze truncate">
                            {opt.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Main Heading <span className="text-error">*</span>
                </label>
                <input
                  required
                  placeholder="Banner Heading (e.g. Bespoke Trousseau,)"
                  value={form.headline}
                  onChange={(e) => setForm({ ...form, headline: e.target.value })}
                  className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold">
                    Gold Highlight Line (Optional)
                  </label>
                  {form.highlight_text && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, highlight_text: "" })}
                      className="text-[10px] text-error hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  placeholder="e.g. Woven to Your Story."
                  value={form.highlight_text}
                  onChange={(e) => setForm({ ...form, highlight_text: e.target.value })}
                  className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                Subheadline Description <span className="text-error">*</span>
              </label>
              <textarea
                required
                rows={2}
                placeholder="Short info / subheadline displayed on the left..."
                value={form.subheadline}
                onChange={(e) => setForm({ ...form, subheadline: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
              />
            </div>

            {/* Primary & Secondary Buttons */}
            <div className="p-3 bg-ivory-silk/70 border border-outline-subtle rounded-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-wider text-kanjeevaram-maroon font-semibold">
                  Action Buttons
                </p>
                {!showSecondaryBtn && (
                  <button
                    type="button"
                    onClick={() => setShowSecondaryBtn(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-kanjeevaram-maroon hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    Add Secondary Button
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-muted-bronze mb-1">
                    Primary Button Text <span className="text-error">*</span>
                  </label>
                  <input
                    required
                    placeholder="e.g. Start Bespoke Wizard"
                    value={form.cta_label}
                    onChange={(e) => setForm({ ...form, cta_label: e.target.value })}
                    className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-bronze mb-1">
                    Primary Button Link <span className="text-error">*</span>
                  </label>
                  <input
                    required
                    placeholder="e.g. /bespoke or /collections?weave=Korvai"
                    value={form.cta_href}
                    onChange={(e) => setForm({ ...form, cta_href: e.target.value })}
                    className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                  />
                </div>
              </div>

              {showSecondaryBtn && (
                <div className="pt-2 border-t border-outline-subtle space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold">
                      Secondary Button (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setForm({ ...form, secondary_cta_label: "", secondary_cta_href: "" });
                        setShowSecondaryBtn(false);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-error hover:underline"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete Button
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      placeholder="Secondary Button Text (e.g. View Sold Archive)"
                      value={form.secondary_cta_label}
                      onChange={(e) => setForm({ ...form, secondary_cta_label: e.target.value })}
                      className="px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                    />
                    <input
                      placeholder="Secondary Button Link (e.g. /collections?availability=sold)"
                      value={form.secondary_cta_href}
                      onChange={(e) => setForm({ ...form, secondary_cta_href: e.target.value })}
                      className="px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Callout Card (Add / Delete Section) */}
            {showCallout ? (
              <div className="p-3 bg-ivory-silk/70 border border-outline-subtle rounded-sm space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-wider text-kanjeevaram-maroon font-semibold">
                    Floating Callout Card (Optional)
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({ ...form, callout_title: "", callout_subtitle: "" });
                      setShowCallout(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-error hover:underline"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete Callout
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    placeholder="Callout Title (e.g. Custom Advance Milestones)"
                    value={form.callout_title}
                    onChange={(e) => setForm({ ...form, callout_title: e.target.value })}
                    className="px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                  />
                  <input
                    placeholder="Callout Subtitle"
                    value={form.callout_subtitle}
                    onChange={(e) => setForm({ ...form, callout_subtitle: e.target.value })}
                    className="px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCallout(true)}
                className="w-full py-2 px-3 border border-dashed border-outline-subtle bg-ivory-silk/60 text-kanjeevaram-maroon rounded-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-parchment-hover transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Floating Callout Card (Optional)
              </button>
            )}

            {/* Media & Display Order */}
            <div className="space-y-2">
              <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold">
                Banner Image / Video URL <span className="text-error">*</span>
              </label>
              <input
                required
                placeholder="Banner Image / Video URL (or upload below)"
                value={form.media_url}
                onChange={(e) => setForm({ ...form, media_url: e.target.value })}
                className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <HeritageSelect
                  value={form.media_type}
                  onChange={(val) => setForm({ ...form, media_type: val })}
                  options={[
                    { value: "IMAGE", label: "Image" },
                    { value: "VIDEO", label: "Drape Video" },
                  ]}
                />
                <input
                  type="number"
                  placeholder="Slide Order (0, 1...)"
                  value={form.display_order}
                  onChange={(e) => setForm({ ...form, display_order: Number(e.target.value) })}
                  className="px-3 py-2 rounded-sm border border-outline-subtle bg-ivory-silk"
                />
                <label className="flex items-center gap-2 px-2">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="accent-kanjeevaram-maroon"
                  />
                  Active
                </label>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-kanjeevaram-maroon/60 bg-ivory-silk text-kanjeevaram-maroon font-medium cursor-pointer hover:bg-parchment-hover transition">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? "Uploading..." : "Upload & Crop Banner Media"}</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  disabled={uploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (file.type.startsWith("video/")) {
                      setUploading(true);
                      try {
                        const url = await uploadMediaFile(file, "banners");
                        setForm((f) => ({
                          ...f,
                          media_url: url,
                          media_type: "VIDEO",
                        }));
                      } finally {
                        setUploading(false);
                      }
                    } else {
                      setCropFile(file);
                    }
                  }}
                  className="hidden"
                />
              </label>
              {uploading && <span className="text-kanjeevaram-maroon ml-2">Uploading banner media...</span>}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded-sm font-medium hover:bg-deep-maroon"
          >
            {editingId ? "Save Banner Changes" : "Publish Hero Banner"}
          </button>
        </form>
        </div>
      )}

      <ImageCropModal
        file={cropFile}
        aspectRatio={5 / 4}
        aspectLabel="5:4 (Hero Banner)"
        onCancel={() => setCropFile(null)}
        onConfirm={async (croppedFile) => {
          setUploading(true);
          try {
            const url = await uploadMediaFile(croppedFile, "banners");
            setForm((f) => ({
              ...f,
              media_url: url,
              media_type: "IMAGE",
            }));
          } finally {
            setUploading(false);
            setCropFile(null);
          }
        }}
      />
    </div>
  );
}
