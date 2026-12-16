"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { apiFetch, uploadMediaFile } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { Sparkles, CheckCircle2, MessageCircle, Upload } from "lucide-react";
import { HeritageSelect } from "@/components/ui/HeritageSelect";
import { HeritageDatePicker } from "@/components/ui/HeritageDatePicker";

const CALL_SLOTS = [
  "10:00 AM – 11:30 AM IST",
  "12:00 PM – 02:00 PM IST",
  "03:00 PM – 05:00 PM IST",
  "05:30 PM – 07:30 PM IST",
];

function BespokeWizardInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useStore();
  const sourceProductId = searchParams.get("source");

  const [step, setStep] = useState(1);
  const [occasion, setOccasion] = useState(searchParams.get("occasion") || "Bridal Muhurtham");
  const [fabric, setFabric] = useState("Pure Mulberry Kanchipuram Silk");
  const [palette, setPalette] = useState("Crimson & Antique Gold");
  const [budget, setBudget] = useState("₹25,000 – ₹45,000");
  const [targetDate, setTargetDate] = useState("");
  const [callDate, setCallDate] = useState("");
  const [callSlot, setCallSlot] = useState(CALL_SLOTS[0]);
  const [notes, setNotes] = useState("");
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdReq, setCreatedReq] = useState<{ id: string; request_number: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleReferenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRef(true);
    try {
      const url = await uploadMediaFile(file, "bespoke");
      setReferenceImages((prev) => [...prev, url]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Reference upload failed");
    } finally {
      setUploadingRef(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push("/login?next=/bespoke");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ id: string; request_number: string }>("/bespoke/requests", {
        method: "POST",
        body: JSON.stringify({
          source_product_id: sourceProductId || null,
          occasion,
          preferred_fabric: fabric,
          color_palette: palette,
          budget_range: budget,
          target_date: targetDate || null,
          scheduled_call_at: callDate ? `${callDate}T10:00:00+05:30` : null,
          call_slot_label: callDate ? callSlot : null,
          notes,
          reference_images: referenceImages,
        }),
      });
      setCreatedReq(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit bespoke request");
    } finally {
      setSubmitting(false);
    }
  };

  if (createdReq) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-sandstone-card border border-antique-gold rounded-sm p-8 space-y-4">
          <CheckCircle2 className="w-12 h-12 text-kanjeevaram-maroon mx-auto" />
          <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon">
            Commission Logged: {createdReq.request_number}
          </h1>
          <p className="text-sm text-charcoal-ink/80">
            Your request is now live in Atelier Live. Chat with our textile designer or join
            your scheduled video consultation to finalize motifs, add-ons (Fall/Pico, Kuchu,
            Custom Blouse), and your custom advance quote.
          </p>
          <div className="pt-2 flex flex-col items-center gap-3">
            <Link
              href={`/calls/${createdReq.id}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-xs font-semibold hover:bg-deep-maroon transition"
            >
              <MessageCircle className="w-4 h-4" />
              Enter Atelier Live (Chat &amp; Video)
            </Link>
            <Link
              href="/account/calls"
              className="text-xs text-kanjeevaram-maroon underline"
            >
              View All Scheduled Calls
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <div className="text-center mb-8">
        <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-kanjeevaram-maroon font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-antique-gold" />
          3-Step Bespoke Atelier
        </span>
        <h1 className="font-serif text-4xl font-bold text-kanjeevaram-maroon mt-1">
          Commission a Custom Handloom Saree
        </h1>
      </div>

      {/* Stepper */}
      <div className="flex items-center justify-between mb-8 text-xs font-medium">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={`flex-1 text-center py-2 border-b-2 ${
              step >= s
                ? "border-kanjeevaram-maroon text-kanjeevaram-maroon"
                : "border-antique-gold/30 text-charcoal-ink/50"
            }`}
          >
            Step {s}: {s === 1 ? "Occasion & Budget" : s === 2 ? "Weave & Palette" : "Timeline & Notes"}
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-sandstone-card border border-antique-gold/50 rounded-sm p-6 sm:p-8 space-y-5"
      >
        <p className="text-[11px] text-muted-bronze">
          Fields marked <span className="text-error font-semibold">*</span> are mandatory.
        </p>
        {step === 1 && (
          <>
            <div>
              <label className="block text-xs font-medium mb-1">
                Occasion <span className="text-error">*</span>
              </label>
              <input
                required
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Indicative Budget Range</label>
              <HeritageSelect
                value={budget}
                onChange={setBudget}
                options={[
                  { value: "₹15,000 – ₹25,000", label: "₹15,000 – ₹25,000" },
                  { value: "₹25,000 – ₹45,000", label: "₹25,000 – ₹45,000" },
                  { value: "₹45,000 – ₹80,000", label: "₹45,000 – ₹80,000" },
                  { value: "₹80,000+ (Bridal Heirloom)", label: "₹80,000+ (Bridal Heirloom)" },
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-sm font-medium"
            >
              Continue to Weave &amp; Palette
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <label className="block text-xs font-medium mb-1">Preferred Fabric &amp; Weave</label>
              <input
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Color Palette &amp; Zari Tone</label>
              <input
                value={palette}
                onChange={(e) => setPalette(e.target.value)}
                className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="w-1/3 py-2.5 border border-antique-gold rounded text-sm"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="w-2/3 py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-sm font-medium"
              >
                Continue to Timeline
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div>
              <label className="block text-xs font-medium mb-1">Target Delivery Date</label>
              <HeritageDatePicker
                value={targetDate}
                onChange={setTargetDate}
                placeholder="Select target delivery date"
              />
            </div>
            <div className="p-3 bg-ivory-silk border border-antique-gold/40 rounded space-y-2.5">
              <p className="text-xs font-semibold text-kanjeevaram-maroon">
                Schedule Atelier Consultation Call
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-muted-bronze mb-1">
                    Call Date <span className="text-error">*</span>
                  </label>
                  <HeritageDatePicker
                    required
                    value={callDate}
                    onChange={setCallDate}
                    placeholder="Select call date *"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted-bronze mb-1">
                    Preferred Time Slot
                  </label>
                  <HeritageSelect
                    value={callSlot}
                    onChange={setCallSlot}
                    options={CALL_SLOTS.map((slot) => ({ value: slot, label: slot }))}
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Motifs, Add-ons (Fall/Pico, Kuchu, Custom Blouse) &amp; Notes
              </label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mention border width, pallu preference, or blouse measurements..."
                className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">
                Reference Inspiration Image (Optional)
              </label>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded border border-antique-gold/70 bg-ivory-silk text-kanjeevaram-maroon text-xs font-medium cursor-pointer hover:bg-parchment-hover transition">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingRef ? "Uploading..." : "Choose Reference Image"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReferenceUpload}
                  disabled={uploadingRef}
                  className="hidden"
                />
              </label>
              {referenceImages.length > 0 && (
                <p className="text-xs text-kanjeevaram-maroon mt-1">
                  {referenceImages.length} reference image(s) attached
                </p>
              )}
            </div>

            {error && <p className="text-xs text-kanjeevaram-maroon font-medium">{error}</p>}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-1/3 py-2.5 border border-antique-gold rounded text-sm"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="w-2/3 py-2.5 bg-antique-gold text-charcoal-ink rounded text-sm font-medium disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Submit & Enter Atelier Live"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

export default function BespokePage() {
  return (
    <Suspense fallback={<div className="p-12 text-center">Loading Bespoke Atelier...</div>}>
      <BespokeWizardInner />
    </Suspense>
  );
}
