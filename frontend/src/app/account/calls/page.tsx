"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PhoneCall, CalendarClock } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { apiFetch } from "@/lib/api";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { HeritageDatePicker } from "@/components/ui/HeritageDatePicker";

interface BespokeLog {
  id: string;
  request_number: string;
  occasion: string;
  preferred_fabric?: string;
  color_palette?: string;
  status: string;
  scheduled_call_at?: string | null;
  call_slot_label?: string | null;
  call_status: string;
  created_at: string;
  notes?: string;
}

const CALL_SLOTS = [
  "10:00 AM – 11:30 AM IST",
  "12:00 PM – 02:00 PM IST",
  "03:00 PM – 05:00 PM IST",
  "05:30 PM – 07:30 PM IST",
];

export default function AccountCallsPage() {
  const router = useRouter();
  const { user, loadingUser } = useStore();
  const [logs, setLogs] = useState<BespokeLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [newDate, setNewDate] = useState("");
  const [newSlot, setNewSlot] = useState(CALL_SLOTS[0]);
  const [saving, setSaving] = useState(false);

  const loadLogs = () => {
    setLoading(true);
    apiFetch<BespokeLog[]>("/bespoke/requests")
      .then(setLogs)
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!loadingUser && !user) {
      router.push("/login?next=/account/calls");
      return;
    }
    if (user) {
      loadLogs();
    }
  }, [user, loadingUser, router]);

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleId || !newDate) return;
    setSaving(true);
    try {
      await apiFetch(`/bespoke/requests/${rescheduleId}/reschedule`, {
        method: "PATCH",
        body: JSON.stringify({
          scheduled_call_at: `${newDate}T10:00:00+05:30`,
          call_slot_label: newSlot,
        }),
      });
      setRescheduleId(null);
      setNewDate("");
      loadLogs();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-antique-gold/30 pb-4">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-kanjeevaram-maroon">
          Atelier Live &amp; Scheduled Calls
        </h1>
      </div>

      {loading ? (
        <p className="text-sm text-muted-bronze">Loading scheduled calls...</p>
      ) : logs.length === 0 ? (
        <div className="p-12 bg-sandstone-card border border-antique-gold/40 rounded-xl text-center space-y-3">
          <PhoneCall className="w-8 h-8 text-kanjeevaram-maroon mx-auto" />
          <p className="font-serif text-2xl text-kanjeevaram-maroon">
            No scheduled calls yet
          </p>
          <p className="text-xs text-muted-bronze">
            Book an Atelier Live chat &amp; video consultation to see your schedule here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {logs.map((log) => (
            <div
              key={log.id}
              className="p-5 bg-sandstone-card border border-antique-gold/50 rounded-xl space-y-3 text-xs"
            >
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="font-serif text-xl font-bold text-kanjeevaram-maroon">
                    {log.request_number}
                  </span>
                  <span className="ml-2 text-charcoal-ink font-medium">&bull; {log.occasion}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-antique-gold/20 text-kanjeevaram-maroon font-semibold">
                    Call: {log.call_status}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-ivory-silk border border-antique-gold/40 text-muted-bronze font-semibold">
                    {log.status}
                  </span>
                </div>
              </div>

              {/* Scheduled Call Date & Time Slot */}
              <div className="p-3 bg-ivory-silk border border-antique-gold/40 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-charcoal-ink">
                  <CalendarClock className="w-4 h-4 text-kanjeevaram-maroon shrink-0" />
                  {log.scheduled_call_at ? (
                    <span>
                      Scheduled for{" "}
                      <strong>
                        {new Date(log.scheduled_call_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </strong>
                      {log.call_slot_label && ` • ${log.call_slot_label}`}
                    </span>
                  ) : (
                    <span className="text-muted-bronze">No call slot selected yet</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/calls/${log.id}`}
                    className="px-3 py-1 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon transition"
                  >
                    Open Atelier Live
                  </Link>
                  {log.call_status !== "COMPLETED" && (
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleId(log.id);
                        setNewDate(
                          log.scheduled_call_at ? log.scheduled_call_at.slice(0, 10) : ""
                        );
                        setNewSlot(log.call_slot_label || CALL_SLOTS[0]);
                      }}
                      className="px-3 py-1 border border-antique-gold text-kanjeevaram-maroon rounded font-medium hover:bg-parchment-hover"
                    >
                      {log.scheduled_call_at ? "Reschedule" : "Pick Call Slot"}
                    </button>
                  )}
                </div>
              </div>

              {rescheduleId === log.id && (
                <form
                  onSubmit={handleReschedule}
                  className="p-3 bg-ivory-silk border border-kanjeevaram-maroon/40 rounded-lg grid grid-cols-1 sm:grid-cols-3 gap-2 items-end"
                >
                  <div>
                    <label className="block text-[11px] text-muted-bronze mb-1">
                      New Date <span className="text-error">*</span>
                    </label>
                    <HeritageDatePicker
                      required
                      value={newDate}
                      onChange={setNewDate}
                      placeholder="Select date *"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted-bronze mb-1">Time Slot</label>
                    <HeritageSelect
                      value={newSlot}
                      onChange={setNewSlot}
                      options={CALL_SLOTS.map((s) => ({ value: s, label: s }))}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 py-1.5 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium"
                    >
                      {saving ? "Saving..." : "Save Slot"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduleId(null)}
                      className="px-3 py-1.5 border border-outline-subtle rounded text-muted-bronze"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {(log.preferred_fabric || log.color_palette) && (
                <p className="text-muted-bronze">
                  {log.preferred_fabric} {log.color_palette ? `• ${log.color_palette}` : ""}
                </p>
              )}
              {log.notes && (
                <p className="p-3 bg-ivory-silk border border-antique-gold/30 rounded text-charcoal-ink/85 whitespace-pre-line">
                  {log.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
