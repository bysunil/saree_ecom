"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, formatINR, safeHref } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";

interface BespokeReq {
  id: string;
  request_number: string;
  occasion: string;
  preferred_fabric?: string;
  color_palette?: string;
  budget_range?: string;
  status: string;
  scheduled_call_at?: string | null;
  call_slot_label?: string | null;
  call_status?: string;
  wacrm_deal_id?: string;
  reference_images?: string[];
  customer?: { full_name: string; phone: string };
  quote?: {
    total_price: number;
    custom_advance_amount: number;
    balance_amount: number;
  };
}

interface Weaver {
  id: string;
  name: string;
  code: string;
}

const KANBAN_COLUMNS = [
  {
    key: "NEW",
    title: "NEW INQUIRY",
    statuses: ["NEW_INQUIRY", "IN_CONSULTATION"],
  },
  {
    key: "QUOTE",
    title: "QUOTE / ATELIER LIVE",
    statuses: ["QUOTE_SENT", "ADVANCE_PAID"],
  },
  {
    key: "WEAVING",
    title: "IN WEAVING & QC",
    statuses: ["IN_WEAVING", "QC_HUB", "BALANCE_PENDING"],
  },
  {
    key: "DISPATCHED",
    title: "DISPATCHED / DONE",
    statuses: ["DISPATCHED", "DELIVERED"],
  },
];

export default function AdminBespokePage() {
  const [requests, setRequests] = useState<BespokeReq[]>([]);
  const [weavers, setWeavers] = useState<Weaver[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [weaverId, setWeaverId] = useState("");
  const [specs, setSpecs] = useState("");
  const [totalPrice, setTotalPrice] = useState("35000");
  const [weaverCost, setWeaverCost] = useState("24000");
  const [advanceAmt, setAdvanceAmt] = useState("12000");
  const [notice, setNotice] = useState<string | null>(null);

  const load = () => {
    apiFetch<BespokeReq[]>("/admin/bespoke").then(setRequests).catch(() => setRequests([]));
    apiFetch<Weaver[]>("/admin/weavers").then((w) => {
      setWeavers(w);
      if (w.length > 0 && !weaverId) setWeaverId(w[0].id);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const submitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    const res = await apiFetch<{ advance_payment_url: string }>(
      `/admin/bespoke/${activeId}/quote`,
      {
        method: "POST",
        body: JSON.stringify({
          assigned_weaver_id: weaverId,
          final_specs_text: specs,
          addons_included: ["Fall & Pico", "Kuchu Tassels"],
          total_price: Number(totalPrice),
          weaver_cost_price: Number(weaverCost),
          custom_advance_amount: Number(advanceAmt),
        }),
      }
    );
    setNotice(`Quote sent via wacrm! Advance Payment Link: ${res.advance_payment_url}`);
    setActiveId(null);
    load();
  };

  const triggerBalance = async (id: string) => {
    const res = await apiFetch<{ balance_payment_url: string }>(
      `/admin/bespoke/${id}/request-balance`,
      { method: "POST" }
    );
    setNotice(`Balance Payment Link sent via wacrm: ${res.balance_payment_url}`);
    load();
  };

  const updateCallStatus = async (id: string, callStatus: "CONFIRMED" | "COMPLETED") => {
    await apiFetch(`/admin/bespoke/${id}/call`, {
      method: "PATCH",
      body: JSON.stringify({ call_status: callStatus }),
    });
    setNotice(`Call marked as ${callStatus}.`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
          BESPOKE &amp; WACRM CO-CREATION PIPELINE
        </h2>
        <span className="text-xs text-muted-bronze tabular-nums">
          {requests.length} total commission(s)
        </span>
      </div>

      {notice && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-sm">
          {notice}
        </div>
      )}

      {/* Kanban Board */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {KANBAN_COLUMNS.map((col) => {
          const items = requests.filter((r) => col.statuses.includes(r.status));
          return (
            <div
              key={col.key}
              className="bg-sandstone-card border border-outline-subtle rounded-sm p-3 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-outline-subtle pb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-kanjeevaram-maroon">
                  {col.title}
                </span>
                <span className="text-[11px] font-semibold px-1.5 py-0.5 bg-ivory-silk border border-outline-subtle rounded-sm tabular-nums">
                  {items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="text-xs text-muted-bronze py-4 text-center">No items</p>
              ) : (
                items.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 bg-ivory-silk border border-outline-subtle rounded-sm space-y-2 text-xs"
                  >
                    <div className="flex justify-between items-start gap-1">
                      <span className="font-serif text-base font-bold text-kanjeevaram-maroon">
                        {r.request_number}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-antique-gold/20 text-kanjeevaram-maroon font-semibold">
                        {r.status}
                      </span>
                    </div>
                    <p className="font-medium text-charcoal-ink">{r.occasion}</p>
                    <p className="text-muted-bronze">
                      {r.customer?.full_name} &bull; {r.budget_range || "Custom"}
                    </p>
                    {r.reference_images && r.reference_images.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {r.reference_images.map((url, idx) => (
                          <a
                            key={`${url}-${idx}`}
                            href={safeHref(url)}
                            target="_blank"
                            rel="noreferrer"
                            className="block w-10 h-10 rounded border border-outline-subtle overflow-hidden bg-sandstone-card"
                            title="View customer design reference"
                          >
                            {/\.(mp4|mov|webm)(\?.*)?$/i.test(url) ? (
                              <video src={url} className="w-full h-full object-cover" />
                            ) : (
                              <img src={url} alt="" className="w-full h-full object-cover" />
                            )}
                          </a>
                        ))}
                      </div>
                    )}
                    <Link
                      href={`/calls/${r.id}`}
                      className="inline-block px-2.5 py-1 bg-kanjeevaram-maroon text-ivory-silk rounded-sm text-[11px] font-semibold hover:bg-deep-maroon transition"
                    >
                      Open Atelier Live (Chat &amp; Video)
                    </Link>
                    {r.wacrm_deal_id && (
                      <p className="text-[11px] text-kanjeevaram-maroon">
                        wacrm Deal: {r.wacrm_deal_id}
                      </p>
                    )}
                    {r.scheduled_call_at && (
                      <div className="p-2 bg-sandstone-card rounded-sm border border-outline-subtle space-y-1">
                        <p className="font-semibold text-kanjeevaram-maroon">
                          Call ({r.call_status || "REQUESTED"}):{" "}
                          {new Date(r.scheduled_call_at).toLocaleDateString("en-IN")}
                        </p>
                        {r.call_slot_label && (
                          <p className="text-[11px] text-muted-bronze">{r.call_slot_label}</p>
                        )}
                        <div className="flex gap-1.5 pt-1">
                          {r.call_status !== "CONFIRMED" && r.call_status !== "COMPLETED" && (
                            <button
                              type="button"
                              onClick={() => updateCallStatus(r.id, "CONFIRMED")}
                              className="px-2 py-0.5 border border-antique-gold text-kanjeevaram-maroon rounded-sm text-[10px] font-semibold"
                            >
                              Confirm Call
                            </button>
                          )}
                          {r.call_status !== "COMPLETED" && (
                            <button
                              type="button"
                              onClick={() => updateCallStatus(r.id, "COMPLETED")}
                              className="px-2 py-0.5 bg-antique-gold text-charcoal-ink rounded-sm text-[10px] font-semibold"
                            >
                              Mark Completed
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {r.quote && (
                      <div className="p-2 bg-sandstone-card rounded-sm border border-outline-subtle space-y-0.5 tabular-nums">
                        <div className="flex justify-between">
                          <span>Total:</span>
                          <strong>{formatINR(r.quote.total_price)}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Adv / Bal:</span>
                          <span>
                            {formatINR(r.quote.custom_advance_amount)} /{" "}
                            {formatINR(r.quote.balance_amount)}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5 pt-1">
                      <button
                        onClick={() => setActiveId(r.id)}
                        className="w-full py-1.5 bg-kanjeevaram-maroon text-ivory-silk rounded-sm font-medium hover:bg-maroon-deep"
                      >
                        {r.quote ? "Update Quote" : "Send Adv Link"}
                      </button>
                      {r.quote && (
                        <button
                          onClick={() => triggerBalance(r.id)}
                          className="w-full py-1.5 bg-antique-gold text-charcoal-ink rounded-sm font-medium"
                        >
                          Trigger Balance Link
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      {activeId && (
        <div className="fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={submitQuote}
            className="bg-ivory-silk border border-antique-gold rounded-sm max-w-md w-full p-6 space-y-3"
          >
            <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Bespoke Quote &amp; Custom Advance
            </h2>
            <p className="text-[11px] text-muted-bronze">
              Fields marked <span className="text-error font-semibold">*</span> are mandatory.
            </p>
            <div className="space-y-1">
              <label className="block text-xs font-medium">
                Master Weaver Guild <span className="text-error">*</span>
              </label>
              <HeritageSelect
                required
                value={weaverId}
                onChange={setWeaverId}
                buttonClassName="bg-sandstone-card"
                options={weavers.map((w) => ({
                  value: w.id,
                  label: `${w.name} (${w.code})`,
                }))}
              />
            </div>
            <textarea
              required
              placeholder="Final specs, motifs, fall/pico/kuchu details... *"
              value={specs}
              onChange={(e) => setSpecs(e.target.value)}
              className="w-full px-3 py-2 rounded-sm border border-outline-subtle bg-sandstone-card text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block mb-1">Total (₹)</label>
                <input
                  type="number"
                  value={totalPrice}
                  onChange={(e) => setTotalPrice(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-sm border border-outline-subtle"
                />
              </div>
              <div>
                <label className="block mb-1">Weaver Cost (₹)</label>
                <input
                  type="number"
                  value={weaverCost}
                  onChange={(e) => setWeaverCost(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-sm border border-outline-subtle"
                />
              </div>
              <div>
                <label className="block mb-1">Advance (₹)</label>
                <input
                  type="number"
                  value={advanceAmt}
                  onChange={(e) => setAdvanceAmt(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-sm border border-outline-subtle"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="w-1/3 py-2 border border-antique-gold rounded-sm text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="w-2/3 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded-sm text-xs font-medium"
              >
                Generate Razorpay Link &amp; Send
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
