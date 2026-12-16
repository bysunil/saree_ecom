"use client";

import { useEffect, useState } from "react";
import { apiFetch, formatINR } from "@/lib/api";

interface Weaver {
  id: string;
  code: string;
  name: string;
  cluster_region: string;
  contact_phone: string;
}

interface LedgerSummary {
  weaver: { id: string; code: string; name: string };
  total_payable: number;
  settled_payouts: number;
  pending_balance: number;
  entries: {
    id: string;
    entry_type: string;
    amount: number;
    status: string;
    utr_reference?: string;
    notes?: string;
    created_at: string;
  }[];
}

export default function AdminWeaversPage() {
  const [weavers, setWeavers] = useState<Weaver[]>([]);
  const [selectedLedger, setSelectedLedger] = useState<LedgerSummary | null>(null);
  const [settleAmt, setSettleAmt] = useState("");
  const [utr, setUtr] = useState("");

  // New weaver form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [phone, setPhone] = useState("");

  const load = () => {
    apiFetch<Weaver[]>("/admin/weavers").then(setWeavers).catch(() => setWeavers([]));
  };

  useEffect(() => {
    load();
  }, []);

  const viewLedger = async (id: string) => {
    const data = await apiFetch<LedgerSummary>(`/admin/weavers/${id}/ledger`);
    setSelectedLedger(data);
    setSettleAmt(String(Math.max(0, data.pending_balance)));
  };

  const recordSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLedger) return;
    await apiFetch(`/admin/weavers/${selectedLedger.weaver.id}/settle`, {
      method: "POST",
      body: JSON.stringify({ amount: Number(settleAmt), utr_reference: utr }),
    });
    setUtr("");
    await viewLedger(selectedLedger.weaver.id);
  };

  const createWeaver = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/admin/weavers", {
      method: "POST",
      body: JSON.stringify({ code, name, cluster_region: region, contact_phone: phone }),
    });
    setCode("");
    setName("");
    setRegion("");
    setPhone("");
    load();
  };

  return (
    <div className="grid lg:grid-cols-2 gap-8">
      <div className="space-y-6">
        <form
          onSubmit={createWeaver}
          className="bg-sandstone-card border border-antique-gold/50 rounded-sm p-5 space-y-3"
        >
          <div>
            <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Add Invite-Only Weaver (No Login)
            </h2>
            <p className="text-[11px] text-muted-bronze mt-0.5">
              Fields marked <span className="text-error font-semibold">*</span> are mandatory.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input
              required
              placeholder="Code * (WVR-PATAN-03)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
            <input
              required
              placeholder="Guild / Weaver Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
            <input
              required
              placeholder="Cluster Region *"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
            <input
              required
              placeholder="Contact Phone *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-medium"
          >
            Register Weaver
          </button>
        </form>

        <div className="space-y-3">
          {weavers.map((w) => (
            <div
              key={w.id}
              className="p-4 bg-sandstone-card border border-antique-gold/40 rounded-sm flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-serif text-lg font-bold text-kanjeevaram-maroon">{w.name}</p>
                <p className="text-charcoal-ink/70">
                  {w.code} • {w.cluster_region} • {w.contact_phone}
                </p>
              </div>
              <button
                onClick={() => viewLedger(w.id)}
                className="px-3 py-1.5 border border-antique-gold text-kanjeevaram-maroon rounded font-medium hover:bg-kanjeevaram-maroon hover:text-ivory-silk transition"
              >
                View Ledger
              </button>
            </div>
          ))}
        </div>
      </div>

      <div>
        {selectedLedger ? (
          <div className="bg-sandstone-card border border-antique-gold rounded-sm p-6 space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                {selectedLedger.weaver.name} Ledger
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 text-xs">
                <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                  <span className="block text-charcoal-ink/60">Total Payable</span>
                  <strong className="text-sm tabular-nums">
                    {formatINR(selectedLedger.total_payable)}
                  </strong>
                </div>
                <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                  <span className="block text-charcoal-ink/60">Settled</span>
                  <strong className="text-sm text-kanjeevaram-maroon tabular-nums">
                    {formatINR(selectedLedger.settled_payouts)}
                  </strong>
                </div>
                <div className="p-2.5 bg-ivory-silk rounded border border-antique-gold/30">
                  <span className="block text-charcoal-ink/60">Pending</span>
                  <strong className="text-sm text-kanjeevaram-maroon tabular-nums">
                    {formatINR(selectedLedger.pending_balance)}
                  </strong>
                </div>
              </div>
            </div>

            <form onSubmit={recordSettlement} className="flex flex-col sm:flex-row gap-2 text-xs">
              <input
                required
                type="number"
                placeholder="Amount ₹"
                value={settleAmt}
                onChange={(e) => setSettleAmt(e.target.value)}
                className="w-full sm:w-28 px-2.5 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
              />
              <input
                required
                placeholder="Bank UTR Reference"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                className="flex-1 px-2.5 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-antique-gold text-charcoal-ink rounded font-medium"
              >
                Record Payout
              </button>
            </form>

            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {selectedLedger.entries.map((e) => (
                <div
                  key={e.id}
                  className="p-2.5 bg-ivory-silk rounded border border-antique-gold/25 flex justify-between"
                >
                  <div>
                    <span className="font-semibold">{e.entry_type}</span> • {e.status}
                    {e.utr_reference && ` (UTR: ${e.utr_reference})`}
                    {e.notes && <p className="text-charcoal-ink/65">{e.notes}</p>}
                  </div>
                  <span className="font-semibold tabular-nums">{formatINR(e.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-12 bg-sandstone-card border border-antique-gold/30 rounded-sm text-center text-sm text-charcoal-ink/70">
            Select a weaver to inspect payable balances and record bank UTR settlements.
          </div>
        )}
      </div>
    </div>
  );
}
