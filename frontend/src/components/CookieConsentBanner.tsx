"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";

const CONSENT_KEY = "sasilks_cookie_consent_v1";

export interface CookieConsentState {
  version: string;
  essential: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

export function getStoredCookieConsent(): CookieConsentState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieConsentState;
    if (parsed && typeof parsed.analytics === "boolean") return parsed;
    return null;
  } catch {
    return null;
  }
}

export function hasAnalyticsConsent(): boolean {
  return Boolean(getStoredCookieConsent()?.analytics);
}

export function openCookiePreferences(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sasilks:open-cookie-prefs"));
  }
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const existing = getStoredCookieConsent();
    if (!existing) {
      setVisible(true);
    } else {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
    }

    const onOpen = () => {
      const current = getStoredCookieConsent();
      if (current) {
        setAnalytics(current.analytics);
        setMarketing(current.marketing);
      }
      setShowPrefs(true);
      setVisible(true);
    };
    window.addEventListener("sasilks:open-cookie-prefs", onOpen);
    return () => window.removeEventListener("sasilks:open-cookie-prefs", onOpen);
  }, []);

  useEffect(() => {
    if (!showPrefs) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowPrefs(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showPrefs]);

  const saveConsent = (nextAnalytics: boolean, nextMarketing: boolean) => {
    const payload: CookieConsentState = {
      version: "2026-12-20",
      essential: true,
      analytics: nextAnalytics,
      marketing: nextMarketing,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
    setAnalytics(nextAnalytics);
    setMarketing(nextMarketing);
    setShowPrefs(false);
    setVisible(false);
    window.dispatchEvent(new CustomEvent("sasilks:cookie-consent-updated", { detail: payload }));
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-lg z-[90] bg-ivory-silk border-2 border-antique-gold shadow-2xl rounded-xl p-5 text-charcoal-ink"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-kanjeevaram-maroon">
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <h2 className="font-serif text-lg font-bold">Your Privacy &amp; Cookie Choices</h2>
        </div>
        {getStoredCookieConsent() && (
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Close cookie preferences"
            className="p-1 rounded-full hover:bg-sandstone-card"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <p className="text-xs text-muted-bronze mt-2 leading-relaxed">
        We use strictly necessary cookies for authentication, your shopping bag, and checkout
        security. Non-essential analytics and marketing trackers stay{" "}
        <strong>blocked</strong> unless you explicitly opt in. Session replay is disabled by
        default. Read our{" "}
        <Link href="/legal/cookies" className="text-kanjeevaram-maroon underline font-medium">
          Cookie Policy
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy" className="text-kanjeevaram-maroon underline font-medium">
          Privacy Policy
        </Link>
        .
      </p>

      {showPrefs && (
        <div className="mt-4 space-y-2.5 border-t border-outline-subtle pt-3 text-xs">
          <label className="flex items-start justify-between gap-3 p-2.5 rounded bg-sandstone-card border border-outline-subtle">
            <div>
              <span className="font-semibold block">Essential Cookies</span>
              <span className="text-muted-bronze">
                Required for sign-in, your shopping bag, CSRF/session security, and checkout.
              </span>
            </div>
            <input type="checkbox" checked disabled className="mt-1 accent-kanjeevaram-maroon" />
          </label>
          <label className="flex items-start justify-between gap-3 p-2.5 rounded bg-sandstone-card border border-outline-subtle cursor-pointer">
            <div>
              <span className="font-semibold block">Analytics Cookies (Optional)</span>
              <span className="text-muted-bronze">
                Aggregate performance metrics. No third-party ad profiling.
              </span>
            </div>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="mt-1 accent-kanjeevaram-maroon"
            />
          </label>
          <label className="flex items-start justify-between gap-3 p-2.5 rounded bg-sandstone-card border border-outline-subtle cursor-pointer">
            <div>
              <span className="font-semibold block">Marketing Cookies (Optional)</span>
              <span className="text-muted-bronze">
                Used only if promotional pixels are enabled in the future.
              </span>
            </div>
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="mt-1 accent-kanjeevaram-maroon"
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => saveConsent(false, false)}
          className="px-3.5 py-2 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-semibold hover:bg-kanjeevaram-maroon/5 transition"
        >
          Reject Non-Essential
        </button>
        {showPrefs ? (
          <button
            type="button"
            onClick={() => saveConsent(analytics, marketing)}
            className="px-3.5 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition"
          >
            Save Preferences
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowPrefs(true)}
            className="px-3.5 py-2 rounded border border-antique-gold bg-sandstone-card text-charcoal-ink text-xs font-semibold hover:bg-parchment-hover hover:border-kanjeevaram-maroon hover:shadow-sm transition"
          >
            Preferences
          </button>
        )}
        <button
          type="button"
          onClick={() => saveConsent(true, true)}
          className="px-3.5 py-2 rounded bg-kanjeevaram-maroon text-ivory-silk text-xs font-semibold hover:bg-deep-maroon transition ml-auto"
        >
          Accept All
        </button>
      </div>
    </div>
  );
}
