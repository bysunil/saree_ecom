"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";

interface PolicyRow {
  id: string;
  scope_type: "GLOBAL" | "WEAVER" | "CATEGORY" | "PRODUCT";
  scope_id: string | null;
  allow_cod: boolean | null;
  cod_max_amount: number | null;
  courier_partner: string | null;
  return_type: string | null;
  return_window_days: number | null;
  unboxing_video_mandatory: boolean | null;
  refund_delivery_fee_on_cancel: boolean | null;
  delivery_fee_amount: number | null;
}

export default function AdminPoliciesPage() {
  const [rules, setRules] = useState<PolicyRow[]>([]);
  const [scopeType, setScopeType] = useState<"GLOBAL" | "WEAVER" | "CATEGORY" | "PRODUCT">("GLOBAL");
  const [scopeId, setScopeId] = useState("");
  const [allowCod, setAllowCod] = useState<string>("inherit");
  const [courier, setCourier] = useState<string>("BLUEDART");
  const [returnType, setReturnType] = useState<string>("EXCHANGE_ONLY");
  const [returnDays, setReturnDays] = useState<string>("7");
  const [unboxing, setUnboxing] = useState<string>("true");
  const [refundDeliveryFee, setRefundDeliveryFee] = useState<string>("true");
  const [deliveryFeeAmount, setDeliveryFeeAmount] = useState<string>("0");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = () => {
    apiFetch<PolicyRow[]>("/admin/policies").then(setRules).catch(() => setRules([]));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/admin/policies", {
      method: "PUT",
      body: JSON.stringify({
        scope_type: scopeType,
        scope_id: scopeType === "GLOBAL" ? null : scopeId || null,
        allow_cod: allowCod === "inherit" ? null : allowCod === "true",
        courier_partner: courier || null,
        return_type: returnType || null,
        return_window_days: returnDays ? Number(returnDays) : null,
        unboxing_video_mandatory: unboxing === "inherit" ? null : unboxing === "true",
        refund_delivery_fee_on_cancel:
          refundDeliveryFee === "inherit" ? null : refundDeliveryFee === "true",
        delivery_fee_amount: deliveryFeeAmount !== "" ? Number(deliveryFeeAmount) : null,
      }),
    });
    setSavedMsg(`Saved ${scopeType} policy rule.`);
    load();
  };

  return (
    <div className="grid lg:grid-cols-2 gap-8">
      <form
        onSubmit={handleSave}
        className="bg-sandstone-card border border-antique-gold/50 rounded-sm p-6 space-y-4 h-fit"
      >
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
          4-Tier Policy Rule Matrix Editor
        </h2>
        <p className="text-xs text-charcoal-ink/75">
          Precedence: <strong>Product &triangleright; Category &triangleright; Weaver &triangleright; Global</strong>. Fields marked <span className="text-error font-semibold">*</span> are mandatory.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block mb-1 font-medium">
              Scope Tier <span className="text-error">*</span>
            </label>
            <HeritageSelect
              value={scopeType}
              onChange={(val) => setScopeType(val as PolicyRow["scope_type"])}
              options={[
                { value: "GLOBAL", label: "GLOBAL" },
                { value: "WEAVER", label: "WEAVER" },
                { value: "CATEGORY", label: "CATEGORY" },
                { value: "PRODUCT", label: "PRODUCT" },
              ]}
            />
          </div>
          {scopeType !== "GLOBAL" && (
            <div>
              <label className="block mb-1 font-medium">
                Target UUID <span className="text-error">*</span>
              </label>
              <input
                required
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                placeholder="Weaver / Category / Product UUID"
                className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block mb-1 font-medium">Allow COD</label>
            <HeritageSelect
              value={allowCod}
              onChange={setAllowCod}
              options={[
                { value: "inherit", label: "Inherit (Null)" },
                { value: "true", label: "Yes" },
                { value: "false", label: "No (Prepaid Only)" },
              ]}
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Courier Partner</label>
            <HeritageSelect
              value={courier}
              onChange={setCourier}
              options={[
                { value: "", label: "Inherit" },
                { value: "BLUEDART", label: "BLUEDART" },
                { value: "DELHIVERY", label: "DELHIVERY" },
                { value: "DTDC", label: "DTDC" },
                { value: "MANUAL", label: "MANUAL" },
              ]}
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Return Policy</label>
            <HeritageSelect
              value={returnType}
              onChange={setReturnType}
              options={[
                { value: "", label: "Inherit" },
                { value: "NO_RETURN", label: "NO_RETURN" },
                { value: "EXCHANGE_ONLY", label: "EXCHANGE_ONLY" },
                { value: "REFUND_ALLOWED", label: "REFUND_ALLOWED" },
              ]}
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Return Window (Days)</label>
            <input
              type="number"
              value={returnDays}
              onChange={(e) => setReturnDays(e.target.value)}
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Unboxing Video Mandatory</label>
            <HeritageSelect
              value={unboxing}
              onChange={setUnboxing}
              options={[
                { value: "inherit", label: "Inherit" },
                { value: "true", label: "Yes" },
                { value: "false", label: "No" },
              ]}
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Refund Delivery Fee on Cancel</label>
            <HeritageSelect
              value={refundDeliveryFee}
              onChange={setRefundDeliveryFee}
              options={[
                { value: "inherit", label: "Inherit" },
                { value: "true", label: "Yes (Refund Delivery Fee)" },
                { value: "false", label: "No (Non-Refundable)" },
              ]}
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Delivery Fee Amount (₹)</label>
            <input
              type="number"
              min={0}
              step="1"
              value={deliveryFeeAmount}
              onChange={(e) => setDeliveryFeeAmount(e.target.value)}
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>
        </div>

        {savedMsg && <p className="text-xs text-kanjeevaram-maroon font-medium">{savedMsg}</p>}

        <button
          type="submit"
          className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-medium"
        >
          Save Policy Override
        </button>
      </form>

      <div className="space-y-3">
        <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">Active Rules</h2>
        {rules.map((r) => (
          <div
            key={r.id}
            className="p-4 bg-sandstone-card border border-antique-gold/40 rounded-sm text-xs space-y-1"
          >
            <p className="font-semibold text-kanjeevaram-maroon">
              {r.scope_type} {r.scope_id ? `• ${r.scope_id}` : ""}
            </p>
            <p className="text-charcoal-ink/80">
              COD: {r.allow_cod === null ? "Inherit" : r.allow_cod ? "Yes" : "No"} • Courier:{" "}
              {r.courier_partner || "Inherit"} • Returns: {r.return_type || "Inherit"} (
              {r.return_window_days ?? "Inherit"}d)
            </p>
            <p className="text-charcoal-ink/75">
              Cancel Delivery Fee:{" "}
              {r.refund_delivery_fee_on_cancel === null
                ? "Inherit"
                : r.refund_delivery_fee_on_cancel
                  ? "Refundable"
                  : `Non-Refundable (₹${r.delivery_fee_amount ?? 0})`}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
