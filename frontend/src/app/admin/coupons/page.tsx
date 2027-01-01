"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { HeritageDatePicker } from "@/components/ui/HeritageDatePicker";

interface Coupon {
  id: string;
  code: string;
  discount_type: "FLAT" | "PERCENT";
  discount_value: number;
  max_discount_cap?: number | null;
  is_threshold_coupon: boolean;
  min_order_value: number;
  usage_limit?: number | null;
  used_count?: number;
  exclude_discounted_items?: boolean;
  custom_note?: string | null;
  valid_from?: string;
  valid_until?: string;
  is_active: boolean;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const nextYearStr = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [cCode, setCCode] = useState("");
  const [cType, setCType] = useState<"FLAT" | "PERCENT">("FLAT");
  const [cVal, setCVal] = useState("2000");
  const [cCap, setCCap] = useState("");
  const [cMin, setCMin] = useState("18000");
  const [cLimit, setCLimit] = useState("");
  const [cValidFrom, setCValidFrom] = useState(todayStr);
  const [cValidUntil, setCValidUntil] = useState(nextYearStr);
  const [cThreshold, setCThreshold] = useState(true);
  const [cExcludeSale, setCExcludeSale] = useState(false);
  const [cNote, setCNote] = useState("");

  const load = () => {
    apiFetch<Coupon[]>("/admin/catalog/coupons")
      .then(setCoupons)
      .catch(() => setCoupons([]));
  };

  useEffect(() => {
    load();
  }, []);

  const openNew = () => {
    setEditingId(null);
    setCCode("");
    setCType("FLAT");
    setCVal("2000");
    setCCap("");
    setCMin("18000");
    setCLimit("");
    setCValidFrom(todayStr);
    setCValidUntil(nextYearStr);
    setCThreshold(true);
    setCExcludeSale(false);
    setCNote("");
    setShowCreateModal(true);
  };

  const openEdit = (c: Coupon) => {
    setEditingId(c.id);
    setCCode(c.code);
    setCType(c.discount_type);
    setCVal(String(c.discount_value));
    setCCap(c.max_discount_cap != null ? String(c.max_discount_cap) : "");
    setCMin(String(c.min_order_value));
    setCLimit(c.usage_limit != null ? String(c.usage_limit) : "");
    setCValidFrom(c.valid_from ? c.valid_from.slice(0, 10) : todayStr);
    setCValidUntil(c.valid_until ? c.valid_until.slice(0, 10) : nextYearStr);
    setCThreshold(c.is_threshold_coupon);
    setCExcludeSale(Boolean(c.exclude_discounted_items));
    setCNote(c.custom_note || "");
    setShowCreateModal(true);
  };

  const saveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cCode.trim() || !cVal || Number(cVal) <= 0 || !cValidFrom || !cValidUntil) {
      setMsg("Please fill in all mandatory coupon fields marked *.");
      return;
    }
    if (cValidUntil < cValidFrom) {
      setMsg("Valid Until date must be on or after Valid From date.");
      return;
    }
    const payload = {
      code: cCode.trim().toUpperCase(),
      discount_type: cType,
      discount_value: Number(cVal),
      max_discount_cap: cType === "PERCENT" && cCap ? Number(cCap) : null,
      is_threshold_coupon: cThreshold,
      min_order_value: Number(cMin || 0),
      usage_limit: cLimit ? Number(cLimit) : null,
      exclude_discounted_items: cExcludeSale,
      custom_note: cNote.trim() || null,
      valid_from: new Date(`${cValidFrom}T00:00:00Z`).toISOString(),
      valid_until: new Date(`${cValidUntil}T23:59:59Z`).toISOString(),
    };
    if (editingId) {
      await apiFetch(`/admin/catalog/coupons/${editingId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setMsg(`Updated coupon ${payload.code}.`);
    } else {
      await apiFetch("/admin/catalog/coupons", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setMsg(`Created coupon ${payload.code}.`);
    }
    setShowCreateModal(false);
    setEditingId(null);
    load();
  };

  const toggleCoupon = async (id: string) => {
    await apiFetch(`/admin/catalog/coupons/${id}/toggle`, { method: "PATCH" });
    load();
  };

  const deleteCoupon = async (id: string) => {
    const res = await apiFetch<{ status: string; detail?: string }>(
      `/admin/catalog/coupons/${id}`,
      { method: "DELETE" }
    );
    setMsg(res.detail || "Coupon deleted.");
    load();
  };

  return (
    <div className="space-y-4">
      {msg && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded">
          {msg}
        </div>
      )}

      {/* Existing Coupons List (Always Shown First) */}
      <div className="space-y-3 text-xs">
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
          Active &amp; Paused Coupons ({coupons.length})
        </h2>
        {coupons.length === 0 ? (
          <div className="p-10 bg-sandstone-card border border-outline-subtle rounded-lg text-center text-muted-bronze">
            No coupons yet. Tap the + button at the bottom right to create one.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="p-4 bg-sandstone-card border border-outline-subtle rounded-lg flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm text-kanjeevaram-maroon">{c.code}</strong>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        c.is_active
                          ? "bg-antique-gold/25 text-kanjeevaram-maroon"
                          : "bg-charcoal-ink/10 text-muted-bronze"
                      }`}
                    >
                      {c.is_active ? "Active" : "Paused"}
                    </span>
                  </div>
                  <p className="text-charcoal-ink/85">
                    {c.discount_type === "PERCENT"
                      ? `${c.discount_value}% off${c.max_discount_cap ? ` (up to ${formatINR(c.max_discount_cap)})` : ""}`
                      : `${formatINR(c.discount_value)} off`}
                    {c.min_order_value > 0 && ` • Min order ${formatINR(c.min_order_value)}`}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-muted-bronze">
                    {c.is_threshold_coupon && (
                      <span className="px-1.5 py-0.5 rounded bg-ivory-silk border border-outline-subtle">
                        Threshold Clawback
                      </span>
                    )}
                    {c.exclude_discounted_items && (
                      <span className="px-1.5 py-0.5 rounded bg-ivory-silk border border-outline-subtle">
                        Non-sale items only
                      </span>
                    )}
                    <span>
                      Used: {c.used_count ?? 0}
                      {c.usage_limit ? ` / ${c.usage_limit}` : " (Unlimited)"}
                    </span>
                  </div>
                  {c.custom_note && (
                    <p className="text-[11px] text-muted-bronze italic">{c.custom_note}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-outline-subtle">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="px-2.5 py-1 bg-kanjeevaram-maroon text-ivory-silk rounded"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCoupon(c.id)}
                    className="px-2.5 py-1 border border-antique-gold text-kanjeevaram-maroon rounded"
                  >
                    {c.is_active ? "Pause" : "Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCoupon(c.id)}
                    className="px-2.5 py-1 border border-error/50 text-error rounded hover:bg-error hover:text-on-error transition ml-auto"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Floating Bottom-Right Add Coupon Button */}
      <button
        type="button"
        onClick={openNew}
        aria-label="Add new coupon"
        title="Add Coupon"
        className="fixed bottom-20 lg:bottom-6 right-5 z-40 inline-flex items-center gap-2 p-3.5 sm:px-4 sm:py-3 rounded bg-kanjeevaram-maroon text-ivory-silk border border-outline-subtle shadow-lg hover:bg-deep-maroon transition"
      >
        <Plus className="w-5 h-5 text-gold-shimmer" />
        <span className="hidden sm:inline text-xs font-semibold">Add Coupon</span>
      </button>

      {/* Create / Edit Coupon Modal */}
      {showCreateModal && (
        <div
          style={{ marginTop: 0 }}
          className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveCoupon}
            className="bg-sandstone-card border border-outline-subtle rounded-xl max-w-lg w-full p-6 space-y-3.5 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-outline-subtle pb-2.5">
              <div>
                <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                  {editingId ? "Edit Coupon" : "Create Customizable Coupon"}
                </h2>
                <p className="text-[11px] text-muted-bronze">
                  Fields marked <span className="text-error font-semibold">*</span> are mandatory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close coupon form"
                className="p-1.5 rounded-full hover:bg-ivory-silk"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">
                  Coupon Code <span className="text-error">*</span>
                </label>
                <input
                  required
                  placeholder="FESTIVE2000"
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Discount Type</label>
                <HeritageSelect
                  value={cType}
                  onChange={(val) => setCType(val as "FLAT" | "PERCENT")}
                  options={[
                    { value: "FLAT", label: "Flat Amount (₹ Off)" },
                    { value: "PERCENT", label: "Percentage (% Off)" },
                  ]}
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  {cType === "PERCENT" ? "Discount (%)" : "Discount (₹)"}{" "}
                  <span className="text-error">*</span>
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={cVal}
                  onChange={(e) => setCVal(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                />
              </div>
              {cType === "PERCENT" ? (
                <div>
                  <label className="block font-medium mb-1">Max Discount Cap (₹)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Optional cap"
                    value={cCap}
                    onChange={(e) => setCCap(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-medium mb-1">
                    Minimum Order Value (₹) <span className="text-error">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={cMin}
                    onChange={(e) => setCMin(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                  />
                </div>
              )}
              {cType === "PERCENT" && (
                <div>
                  <label className="block font-medium mb-1">
                    Minimum Order Value (₹) <span className="text-error">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={cMin}
                    onChange={(e) => setCMin(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">Usage Limit (Optional)</label>
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={cLimit}
                  onChange={(e) => setCLimit(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Valid From <span className="text-error">*</span>
                </label>
                <HeritageDatePicker
                  required
                  value={cValidFrom}
                  onChange={setCValidFrom}
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Valid Until <span className="text-error">*</span>
                </label>
                <HeritageDatePicker
                  required
                  value={cValidUntil}
                  onChange={setCValidUntil}
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">Eligibility Note (Shown to Customers)</label>
              <input
                placeholder="e.g. Valid on non-discounted bridal weaves"
                value={cNote}
                onChange={(e) => setCNote(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-subtle bg-ivory-silk"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cExcludeSale}
                  onChange={(e) => setCExcludeSale(e.target.checked)}
                  className="accent-kanjeevaram-maroon"
                />
                <span>Only applicable on non-discounted items (items not on sale)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cThreshold}
                  onChange={(e) => setCThreshold(e.target.checked)}
                  className="accent-kanjeevaram-maroon"
                />
                <span>Enforce Threshold Clawback on Partial Cancellation</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded font-semibold hover:bg-deep-maroon transition"
            >
              {editingId ? "Save Coupon Changes" : "Create Coupon"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
