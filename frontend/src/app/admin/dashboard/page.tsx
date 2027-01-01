"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  IndianRupee,
  PackageCheck,
  TrendingUp,
  RotateCcw,
  Sparkles,
  Store,
  AlertCircle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { HeritageDatePicker } from "@/components/ui/HeritageDatePicker";

interface InsightsResponse {
  kpis: {
    total_orders: number;
    total_sub_orders: number;
    units_sold: number;
    gross_revenue: number;
    net_revenue: number;
    aov: number;
    tax_total: number;
    discount_total: number;
    cancelled_sub_orders: number;
    cancellation_rate: number;
    active_products: number;
    sold_out_products: number;
    total_bespoke: number;
    active_bespoke: number;
  };
  status_breakdown: { status: string; count: number; amount: number }[];
  payment_mode_breakdown: { mode: string; orders: number; amount: number }[];
  payment_status_breakdown: { status: string; orders: number; amount: number }[];
  daily_trend: {
    date: string;
    gross_revenue: number;
    net_revenue: number;
    orders: number;
    sub_orders: number;
  }[];
  top_weavers: {
    weaver_id: string;
    weaver_name: string;
    sub_orders: number;
    delivered: number;
    cancelled: number;
    units: number;
    net_sales: number;
  }[];
  top_products: {
    product_id: string;
    title: string;
    weave_type: string;
    units: number;
    revenue: number;
  }[];
  weavers: { id: string; name: string }[];
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<InsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [paymentMode, setPaymentMode] = useState("ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [subStatus, setSubStatus] = useState("ALL");
  const [weaverId, setWeaverId] = useState("ALL");
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);

  const activeFilterCount =
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0) +
    (paymentMode !== "ALL" ? 1 : 0) +
    (paymentStatus !== "ALL" ? 1 : 0) +
    (subStatus !== "ALL" ? 1 : 0) +
    (weaverId !== "ALL" ? 1 : 0);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      if (paymentMode !== "ALL") params.set("payment_mode", paymentMode);
      if (paymentStatus !== "ALL") params.set("payment_status", paymentStatus);
      if (subStatus !== "ALL") params.set("sub_status", subStatus);
      if (weaverId !== "ALL") params.set("weaver_id", weaverId);
      const qs = params.toString();
      const res = await apiFetch<InsightsResponse>(
        `/admin/dashboard/insights${qs ? `?${qs}` : ""}`
      );
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, paymentMode, paymentStatus, subStatus, weaverId]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const applyPreset = (days: number | null) => {
    if (days === null) {
      setDateFrom("");
      setDateTo("");
    } else {
      setDateFrom(isoDateDaysAgo(days));
      setDateTo(isoDateDaysAgo(0));
    }
  };

  const resetAll = () => {
    setDateFrom("");
    setDateTo("");
    setPaymentMode("ALL");
    setPaymentStatus("ALL");
    setSubStatus("ALL");
    setWeaverId("ALL");
  };

  const kpis = data?.kpis;
  const maxDailyRev = Math.max(
    1,
    ...(data?.daily_trend.map((d) => d.gross_revenue) || [1])
  );
  const maxStatusCount = Math.max(
    1,
    ...(data?.status_breakdown.map((s) => s.count) || [1])
  );

  return (
    <div className="space-y-4 sm:space-y-6 pb-4">
      {/* Header + Quick Presets */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-kanjeevaram-maroon flex items-center gap-2">
            <BarChart3 className="w-6 h-6 sm:w-7 sm:h-7 text-antique-gold shrink-0" />
            Business Insights
          </h1>
          <p className="text-xs text-muted-bronze mt-0.5 sm:mt-1">
            Monitor revenue, fulfillment pipeline, weaver guilds, and cancellations at a glance.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { label: "All Time", days: null },
            { label: "Today", days: 0 },
            { label: "7D", days: 7 },
            { label: "30D", days: 30 },
            { label: "90D", days: 90 },
          ].map((preset) => {
            const isActive =
              preset.days === null
                ? !dateFrom && !dateTo
                : dateFrom === isoDateDaysAgo(preset.days) &&
                  dateTo === isoDateDaysAgo(0);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.days)}
                className={`shrink-0 px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium border transition ${
                  isActive
                    ? "bg-kanjeevaram-maroon text-ivory-silk border-kanjeevaram-maroon"
                    : "bg-sandstone-card text-charcoal-ink border-outline-subtle hover:border-kanjeevaram-maroon/60"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setFiltersModalOpen(true)}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-outline-subtle bg-sandstone-card text-kanjeevaram-maroon hover:bg-parchment-hover hover:border-kanjeevaram-maroon/60 hover:shadow-sm transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetAll}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium border border-outline-subtle text-kanjeevaram-maroon hover:bg-antique-gold/15 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Frosted-Glass Filters Modal */}
      {filtersModalOpen && (
        <div
          style={{ marginTop: 0 }}
          className="t-backdrop-in fixed inset-0 z-[70] bg-charcoal-ink/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="t-sheet-up bg-ivory-silk border border-antique-gold rounded-2xl max-w-2xl w-full p-6 space-y-5 text-xs max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-outline-subtle pb-3">
              <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
                Filter Business Insights
              </h2>
              <button
                type="button"
                onClick={() => setFiltersModalOpen(false)}
                className="text-muted-bronze hover:text-kanjeevaram-maroon"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  From Date
                </label>
                <HeritageDatePicker
                  value={dateFrom}
                  onChange={setDateFrom}
                  placeholder="Start date"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  To Date
                </label>
                <HeritageDatePicker
                  value={dateTo}
                  onChange={setDateTo}
                  placeholder="End date"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Payment Mode
                </label>
                <HeritageSelect
                  value={paymentMode}
                  onChange={setPaymentMode}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Modes" },
                    { value: "PREPAID", label: "Prepaid (Online)" },
                    { value: "COD", label: "Cash on Delivery" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Payment Status
                </label>
                <HeritageSelect
                  value={paymentStatus}
                  onChange={setPaymentStatus}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Statuses" },
                    { value: "PAID", label: "PAID" },
                    { value: "PENDING", label: "PENDING" },
                    { value: "PARTIALLY_REFUNDED", label: "PARTIALLY_REFUNDED" },
                    { value: "REFUNDED", label: "REFUNDED" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Fulfillment Stage
                </label>
                <HeritageSelect
                  value={subStatus}
                  onChange={setSubStatus}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Stages" },
                    { value: "PENDING_PROCUREMENT", label: "PENDING_PROCUREMENT" },
                    { value: "QC_AT_HUB", label: "QC_AT_HUB" },
                    { value: "PACKED", label: "PACKED" },
                    { value: "READY_FOR_PICKUP", label: "READY_FOR_PICKUP" },
                    { value: "SHIPPED", label: "SHIPPED" },
                    { value: "DELIVERED", label: "DELIVERED" },
                    { value: "CANCELLED", label: "CANCELLED" },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-muted-bronze font-semibold mb-1">
                  Weaver Guild
                </label>
                <HeritageSelect
                  value={weaverId}
                  onChange={setWeaverId}
                  buttonClassName="bg-sandstone-card text-xs"
                  options={[
                    { value: "ALL", label: "All Weavers" },
                    ...(data?.weavers || []).map((w) => ({
                      value: w.id,
                      label: w.name,
                    })),
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-outline-subtle">
              <button
                type="button"
                onClick={() => {
                  resetAll();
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

      {loading || !kpis ? (
        <div className="p-12 bg-sandstone-card rounded-lg text-center text-sm text-muted-bronze">
          {loading ? "Loading business insights..." : "Could not load dashboard insights."}
        </div>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-4">
            <div className="bg-sandstone-card rounded-lg p-3 sm:p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold flex items-center justify-between gap-1">
                <span className="truncate">Net Revenue</span>
                <IndianRupee className="w-3.5 h-3.5 text-antique-gold shrink-0" />
              </p>
              <p className="font-serif text-xl sm:text-2xl font-bold text-kanjeevaram-maroon tabular-nums mt-1">
                {formatINR(kpis.net_revenue)}
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-bronze mt-0.5 truncate">
                Gross: {formatINR(kpis.gross_revenue)}
              </p>
            </div>

            <div className="bg-sandstone-card rounded-lg p-3 sm:p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold flex items-center justify-between gap-1">
                <span className="truncate">Orders &amp; AOV</span>
                <TrendingUp className="w-3.5 h-3.5 text-antique-gold shrink-0" />
              </p>
              <p className="font-serif text-xl sm:text-2xl font-bold text-charcoal-ink tabular-nums mt-1">
                {kpis.total_orders}
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-bronze mt-0.5 truncate">
                AOV: {formatINR(kpis.aov)} • {kpis.units_sold}u
              </p>
            </div>

            <div className="bg-sandstone-card rounded-lg p-3 sm:p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold flex items-center justify-between gap-1">
                <span className="truncate">Sub-Orders</span>
                <PackageCheck className="w-3.5 h-3.5 text-antique-gold shrink-0" />
              </p>
              <p className="font-serif text-xl sm:text-2xl font-bold text-charcoal-ink tabular-nums mt-1">
                {kpis.total_sub_orders}
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-bronze mt-0.5">
                <Link href="/admin/orders" className="text-kanjeevaram-maroon hover:underline">
                  Manage Orders →
                </Link>
              </p>
            </div>

            <div className="bg-sandstone-card rounded-lg p-3 sm:p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold flex items-center justify-between gap-1">
                <span className="truncate">Cancellations</span>
                <AlertCircle className="w-3.5 h-3.5 text-antique-gold shrink-0" />
              </p>
              <p className="font-serif text-xl sm:text-2xl font-bold text-kanjeevaram-maroon tabular-nums mt-1">
                {kpis.cancellation_rate}%
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-bronze mt-0.5 truncate">
                {kpis.cancelled_sub_orders} cancelled
              </p>
            </div>

            <div className="bg-sandstone-card rounded-lg p-3 sm:p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold truncate">
                GST &amp; Coupons
              </p>
              <p className="font-serif text-xl sm:text-2xl font-bold text-charcoal-ink tabular-nums mt-1">
                {formatINR(kpis.tax_total)}
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-bronze mt-0.5 truncate">
                Disc: {formatINR(kpis.discount_total)}
              </p>
            </div>

            <div className="bg-sandstone-card rounded-lg p-3 sm:p-4">
              <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold flex items-center justify-between gap-1">
                <span className="truncate">Store &amp; Bespoke</span>
                <Store className="w-3.5 h-3.5 text-antique-gold shrink-0" />
              </p>
              <p className="font-serif text-xl sm:text-2xl font-bold text-charcoal-ink tabular-nums mt-1">
                {kpis.active_products} Active
              </p>
              <p className="text-[10px] sm:text-[11px] text-muted-bronze mt-0.5 truncate">
                {kpis.sold_out_products} sold • {kpis.active_bespoke} bespoke
              </p>
            </div>
          </div>

          {/* Trend + Fulfillment Pipeline */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-sandstone-card border border-outline-subtle rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Daily Revenue Trend
                </h2>
                <span className="text-[11px] text-muted-bronze">
                  {data.daily_trend.length} active days
                </span>
              </div>
              {data.daily_trend.length === 0 ? (
                <p className="text-xs text-muted-bronze py-12 text-center">
                  No order activity in the selected filter range.
                </p>
              ) : (
                <div className="flex items-end gap-2 h-48 pt-4 overflow-x-auto">
                  {data.daily_trend.map((d) => {
                    const grossPct = Math.max(8, Math.round((d.gross_revenue / maxDailyRev) * 100));
                    const netPct = Math.round((d.net_revenue / maxDailyRev) * 100);
                    return (
                      <div
                        key={d.date}
                        className="flex-1 min-w-[36px] flex flex-col items-center gap-1.5 group relative"
                        title={`${d.date}: Net ${formatINR(d.net_revenue)} / Gross ${formatINR(d.gross_revenue)} (${d.orders} orders)`}
                      >
                        <span className="text-[9px] text-muted-bronze opacity-0 group-hover:opacity-100 transition tabular-nums">
                          {formatINR(d.net_revenue)}
                        </span>
                        <div className="w-full max-w-[36px] h-32 bg-ivory-silk rounded-t border border-outline-subtle flex items-end overflow-hidden relative">
                          <div
                            style={{ height: `${grossPct}%` }}
                            className="w-full bg-outline-strong/45 transition-all"
                          />
                          <div
                            style={{ height: `${netPct}%` }}
                            className="w-full bg-kanjeevaram-maroon absolute bottom-0 left-0 transition-all"
                          />
                        </div>
                        <span className="text-[10px] text-muted-bronze tabular-nums">
                          {d.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="flex items-center gap-4 text-[11px] text-muted-bronze pt-1 border-t border-outline-subtle">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-kanjeevaram-maroon" /> Net Active Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-outline-strong/45" /> Gross (incl. Cancelled)
                </span>
              </div>
            </div>

            {/* Fulfillment & Payment Mix */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-5 space-y-3">
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Fulfillment Pipeline
                </h2>
                {data.status_breakdown.length === 0 ? (
                  <p className="text-xs text-muted-bronze">No sub-orders match the filters.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.status_breakdown.map((s) => {
                      const pct = Math.round((s.count / maxStatusCount) * 100);
                      const barColor =
                        s.status === "CANCELLED"
                          ? "bg-error"
                          : s.status === "DELIVERED"
                            ? "bg-success"
                            : s.status === "SHIPPED" || s.status === "READY_FOR_PICKUP"
                              ? "bg-info"
                              : "bg-kanjeevaram-maroon";
                      return (
                        <div key={s.status} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-medium text-charcoal-ink">
                              {s.status.replaceAll("_", " ")}
                            </span>
                            <span className="text-muted-bronze tabular-nums">
                              {s.count} ({formatINR(s.amount)})
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-ivory-silk overflow-hidden border border-outline-subtle">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full ${barColor} rounded-full`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-5 space-y-3">
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Payment Mix
                </h2>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {data.payment_mode_breakdown.map((pm) => (
                    <div
                      key={pm.mode}
                      className="p-3 rounded bg-ivory-silk border border-outline-subtle"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-muted-bronze font-semibold">
                        {pm.mode}
                      </p>
                      <p className="font-serif text-lg font-bold text-kanjeevaram-maroon mt-0.5 tabular-nums">
                        {formatINR(pm.amount)}
                      </p>
                      <p className="text-[11px] text-muted-bronze">{pm.orders} orders</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {data.payment_status_breakdown.map((ps) => (
                    <span
                      key={ps.status}
                      className="px-2.5 py-1 rounded text-[10px] font-semibold bg-ivory-silk border border-outline-subtle text-charcoal-ink"
                    >
                      {ps.status}: {ps.orders} ({formatINR(ps.amount)})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Top Weaver Guilds & Top Sarees */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                  Weaver Guild Performance
                </h2>
                <Link href="/admin/weavers" className="text-xs text-kanjeevaram-maroon hover:underline">
                  Weaver Ledger →
                </Link>
              </div>
              {data.top_weavers.length === 0 ? (
                <p className="text-xs text-muted-bronze">No weaver activity for this filter.</p>
              ) : (
                <div className="overflow-x-auto bg-ivory-silk border border-outline-subtle rounded-lg px-3">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-outline-subtle text-left text-[10px] uppercase tracking-wider text-muted-bronze">
                        <th className="py-2">Guild</th>
                        <th className="py-2 text-right">Units</th>
                        <th className="py-2 text-right">Delivered</th>
                        <th className="py-2 text-right">Net Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-subtle">
                      {data.top_weavers.map((w) => (
                        <tr key={w.weaver_id}>
                          <td className="py-2.5 font-medium text-charcoal-ink">{w.weaver_name}</td>
                          <td className="py-2.5 text-right tabular-nums">{w.units}</td>
                          <td className="py-2.5 text-right tabular-nums">
                            {w.delivered}/{w.sub_orders}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-kanjeevaram-maroon tabular-nums">
                            {formatINR(w.net_sales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-sandstone-card border border-outline-subtle rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-antique-gold" />
                  Top Performing Sarees
                </h2>
                <Link href="/admin/catalog" className="text-xs text-kanjeevaram-maroon hover:underline">
                  Catalog →
                </Link>
              </div>
              {data.top_products.length === 0 ? (
                <p className="text-xs text-muted-bronze">No product sales for this filter.</p>
              ) : (
                <div className="overflow-x-auto bg-ivory-silk border border-outline-subtle rounded-lg px-3">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-outline-subtle text-left text-[10px] uppercase tracking-wider text-muted-bronze">
                        <th className="py-2">Saree</th>
                        <th className="py-2">Weave</th>
                        <th className="py-2 text-right">Units</th>
                        <th className="py-2 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-subtle">
                      {data.top_products.map((p) => (
                        <tr key={p.product_id}>
                          <td className="py-2.5 font-medium text-charcoal-ink">{p.title}</td>
                          <td className="py-2.5 text-muted-bronze">{p.weave_type}</td>
                          <td className="py-2.5 text-right tabular-nums">{p.units}</td>
                          <td className="py-2.5 text-right font-semibold text-kanjeevaram-maroon tabular-nums">
                            {formatINR(p.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
