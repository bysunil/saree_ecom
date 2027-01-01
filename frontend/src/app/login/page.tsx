"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, setToken } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";

interface ReverseOtpChallenge {
  challenge_id: string;
  verify_code: string;
  whatsapp_url: string;
  business_number: string;
  expires_in_seconds: number;
}

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useStore();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">("password");
  const [verifyMode, setVerifyMode] = useState<"reverse" | "classic">("reverse");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [reverseChallenge, setReverseChallenge] = useState<ReverseOtpChallenge | null>(null);
  const [reverseVerified, setReverseVerified] = useState(false);
  const [reverseBusy, setReverseBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const completeAuthRedirect = async (accessToken: string) => {
    setToken(accessToken);
    await refreshUser();
    const me = await apiFetch<{ role: string }>("/auth/me").catch(() => null);
    const rawNext =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("next")
        : null;
    const safeNext =
      rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/login")
        ? rawNext
        : null;

    if (me?.role === "OPS_ADMIN" || me?.role === "SUPER_ADMIN") {
      router.push(safeNext?.startsWith("/admin") || safeNext?.startsWith("/calls") ? safeNext : "/admin/dashboard");
    } else if (me?.role === "DESIGNER") {
      router.push(safeNext?.startsWith("/admin/bespoke") || safeNext?.startsWith("/calls") ? safeNext : "/admin/bespoke");
    } else {
      router.push(safeNext || "/");
    }
  };

  useEffect(() => {
    if (!reverseChallenge || reverseVerified || verifyMode !== "reverse") return;
    let active = true;
    const interval = setInterval(async () => {
      try {
        const res = await apiFetch<{ verified: boolean; phone?: string | null }>(
          `/auth/reverse-otp/status?challenge_id=${encodeURIComponent(reverseChallenge.challenge_id)}`
        );
        if (!active) return;
        if (res.verified) {
          if (res.phone) setPhone(res.phone);
          setReverseVerified(true);
          clearInterval(interval);
          if (mode === "login") {
            setSubmitting(true);
            try {
              const authRes = await apiFetch<{ access_token: string }>("/auth/login-reverse-otp", {
                method: "POST",
                body: JSON.stringify({
                  challenge_id: reverseChallenge.challenge_id,
                }),
              });
              await completeAuthRedirect(authRes.access_token);
            } catch (err: unknown) {
              setError(err instanceof Error ? err.message : "WhatsApp login failed");
              setSubmitting(false);
            }
          }
        }
      } catch {
        if (active) {
          setReverseChallenge(null);
          setError("WhatsApp verification session expired. Please try again.");
        }
      }
    }, 2000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [reverseChallenge, reverseVerified, verifyMode, mode, phone]);

  const handleStartReverseOtp = async () => {
    setError(null);
    setReverseVerified(false);
    setReverseBusy(true);
    try {
      const res = await apiFetch<ReverseOtpChallenge>("/auth/reverse-otp/init", {
        method: "POST",
        body: JSON.stringify({
          purpose: mode === "login" ? "login" : "signup",
        }),
      });
      setReverseChallenge(res);
      if (typeof window !== "undefined") {
        window.open(res.whatsapp_url, "_blank", "noopener,noreferrer");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not start WhatsApp verification");
    } finally {
      setReverseBusy(false);
    }
  };

  const handleDevSimulateWhatsapp = async () => {
    if (!reverseChallenge) return;
    setError(null);
    try {
      await apiFetch(
        `/auth/reverse-otp/dev-verify?challenge_id=${encodeURIComponent(reverseChallenge.challenge_id)}`,
        { method: "POST" }
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not simulate WhatsApp verification");
    }
  };

  const handleSendOtp = async () => {
    if (!phone.trim()) {
      setError("Please enter your WhatsApp / Mobile number first");
      return;
    }
    setError(null);
    setOtpMessage(null);
    setOtpBusy(true);
    try {
      const res = await apiFetch<{ message: string }>("/auth/send-otp", {
        method: "POST",
        body: JSON.stringify({
          phone: phone.trim(),
          purpose: mode === "login" ? "login" : "signup",
        }),
      });
      setOtpSent(true);
      setOtpMessage(res.message || "OTP sent to WhatsApp");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send WhatsApp OTP");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "register") {
      if (!ageConfirmed) {
        setError("Please confirm that you are at least 13 years old to create an account.");
        return;
      }
      if (!termsAccepted) {
        setError("Please accept the Privacy Policy and Terms of Service to register.");
        return;
      }
    }

    if (verifyMode === "reverse" && (mode === "register" || loginMethod === "otp")) {
      if (!reverseChallenge || !reverseVerified) {
        setError("Please complete WhatsApp verification first.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint =
        mode === "login"
          ? loginMethod === "otp"
            ? verifyMode === "reverse"
              ? "/auth/login-reverse-otp"
              : "/auth/login-otp"
            : "/auth/login"
          : "/auth/register";
      const body =
        mode === "login"
          ? loginMethod === "otp"
            ? verifyMode === "reverse"
              ? { challenge_id: reverseChallenge?.challenge_id }
              : { phone: phone.trim(), otp: otp.trim() }
            : { email, password }
          : verifyMode === "reverse"
            ? {
                full_name: fullName,
                email,
                password,
                challenge_id: reverseChallenge?.challenge_id,
                age_confirmed: ageConfirmed,
                terms_accepted: termsAccepted,
                marketing_opt_in: marketingOptIn,
              }
            : {
                full_name: fullName,
                phone: phone.trim(),
                email,
                password,
                otp: otp.trim(),
                age_confirmed: ageConfirmed,
                terms_accepted: termsAccepted,
                marketing_opt_in: marketingOptIn,
              };

      const res = await apiFetch<{ access_token: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      await completeAuthRedirect(res.access_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="t-card-in bg-sandstone-card rounded-xl p-8 shadow-sm">
        <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon text-center">
          {mode === "login" ? "Customer Sign In" : "Create Customer Account"}
        </h1>
        <p className="text-xs text-center text-muted-bronze mt-1">
          Mandatory for 5-minute 1-of-1 bag reservations &amp; bespoke commissions
        </p>

        {mode === "login" && (
          <div className="mt-5 grid grid-cols-2 rounded-lg bg-ivory-silk p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setLoginMethod("password");
                setError(null);
              }}
              className={`py-1.5 rounded transition ${
                loginMethod === "password"
                  ? "bg-kanjeevaram-maroon text-ivory-silk"
                  : "text-muted-bronze hover:text-kanjeevaram-maroon"
              }`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMethod("otp");
                setError(null);
                setOtpMessage(null);
                setOtpSent(false);
                setReverseChallenge(null);
                setReverseVerified(false);
              }}
              className={`py-1.5 rounded transition inline-flex items-center justify-center gap-1.5 ${
                loginMethod === "otp"
                  ? "bg-kanjeevaram-maroon text-ivory-silk"
                  : "text-muted-bronze hover:text-kanjeevaram-maroon"
              }`}
            >
              <WhatsAppIcon className="w-3.5 h-3.5" />
              WhatsApp
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <p className="text-[11px] text-muted-bronze">
            Fields marked <span className="text-error font-semibold">*</span> are mandatory.
          </p>
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium mb-1">
                Full Name <span className="text-error">*</span>
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-sm"
              />
            </div>
          )}

          {(mode === "register" || loginMethod === "otp") && (
            <>
              {verifyMode === "classic" ? (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    WhatsApp / Mobile (+91) <span className="text-error">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+919820011223"
                      className="flex-1 px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={otpBusy}
                      className="px-3 py-2 rounded border border-kanjeevaram-maroon text-kanjeevaram-maroon text-xs font-medium hover:bg-kanjeevaram-maroon/10 disabled:opacity-60 whitespace-nowrap"
                    >
                      {otpBusy ? "Sending..." : otpSent ? "Resend OTP" : "Send OTP"}
                    </button>
                  </div>
                  {otpMessage && (
                    <p className="text-xs text-success mt-1">{otpMessage}</p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-medium">
                    WhatsApp Verification <span className="text-error">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleStartReverseOtp}
                    disabled={reverseBusy || reverseVerified}
                    className="w-full py-2.5 px-4 rounded border border-[#21C063] bg-[#21C063] text-[#0B141A] text-sm font-semibold hover:brightness-95 disabled:opacity-75 transition inline-flex items-center justify-center gap-2"
                  >
                    <WhatsAppIcon className="w-4 h-4 shrink-0" />
                    {reverseVerified
                      ? `Verified via WhatsApp ✓${phone ? ` (${phone})` : ""}`
                      : reverseBusy
                        ? "Opening WhatsApp..."
                        : reverseChallenge
                          ? "Reopen WhatsApp & Send Code"
                          : mode === "login"
                            ? "Continue with WhatsApp"
                            : "Verify via WhatsApp"}
                  </button>
                  {!reverseChallenge && !reverseVerified && (
                    <p className="text-[11px] text-muted-bronze">
                      No need to type your number — just send the pre-filled WhatsApp message.
                    </p>
                  )}
                </div>
              )}

              {verifyMode === "reverse" && reverseChallenge && (
                <div className="p-3 rounded border border-outline-subtle bg-ivory-silk space-y-2 text-xs">
                  {reverseVerified ? (
                    <p className="text-success font-semibold inline-flex items-center gap-1.5">
                      <WhatsAppIcon className="w-4 h-4 text-[#21C063] shrink-0" />
                      WhatsApp verified ✓{phone ? ` (${phone})` : ""}{" "}
                      {mode === "login" ? "Signing you in..." : "Complete registration below."}
                    </p>
                  ) : (
                    <>
                      <p className="text-charcoal-ink leading-relaxed">
                        Send the pre-filled WhatsApp message containing code{" "}
                        <strong className="font-mono text-kanjeevaram-maroon">
                          {reverseChallenge.verify_code}
                        </strong>{" "}
                        to verify automatically.
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <a
                          href={reverseChallenge.whatsapp_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#21C063] text-[#0B141A] font-semibold hover:brightness-95 transition"
                        >
                          <WhatsAppIcon className="w-4 h-4 shrink-0" />
                          Open WhatsApp &amp; Send
                        </a>
                        <span className="text-[11px] text-muted-bronze">
                          Waiting for WhatsApp message...
                        </span>
                      </div>
                      {process.env.NODE_ENV === "development" && (
                        <button
                          type="button"
                          onClick={handleDevSimulateWhatsapp}
                          className="block text-[11px] text-muted-bronze underline hover:text-kanjeevaram-maroon"
                        >
                          Simulate WhatsApp inbound (Dev)
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {verifyMode === "classic" && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    WhatsApp OTP <span className="text-error">*</span>
                  </label>
                  <input
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    maxLength={8}
                    className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-sm tracking-widest"
                  />
                </div>
              )}

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setOtpMessage(null);
                    setReverseChallenge(null);
                    setReverseVerified(false);
                    setVerifyMode(verifyMode === "reverse" ? "classic" : "reverse");
                  }}
                  className="text-[11px] text-muted-bronze hover:text-kanjeevaram-maroon underline"
                >
                  {verifyMode === "reverse"
                    ? "Prefer traditional 6-digit OTP? Use classic OTP"
                    : "Use instant WhatsApp verification instead"}
                </button>
              </div>
            </>
          )}

          {(mode === "register" || loginMethod === "password") && (
            <>
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium mb-1">
                  Email <span className="text-error">*</span>
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-sm"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-xs font-medium mb-1">
                  Password <span className="text-error">*</span>
                </label>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-outline-strong bg-ivory-silk text-sm"
                />
                {mode === "register" && (
                  <p className="text-[11px] text-muted-bronze mt-1">Minimum 8 characters.</p>
                )}
              </div>
            </>
          )}

          {mode === "register" && (
            <div className="space-y-2.5 pt-2 border-t border-outline-subtle text-xs text-charcoal-ink">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ageConfirmed}
                  onChange={(e) => setAgeConfirmed(e.target.checked)}
                  className="mt-0.5 accent-kanjeevaram-maroon"
                />
                <span>
                  I confirm that I am <strong>13 years of age or older</strong>.{" "}
                  <span className="text-error">*</span>
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 accent-kanjeevaram-maroon"
                />
                <span>
                  I agree to the{" "}
                  <Link href="/legal/terms" className="text-kanjeevaram-maroon underline font-medium">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link href="/legal/privacy" className="text-kanjeevaram-maroon underline font-medium">
                    Privacy Policy
                  </Link>
                  . My acceptance timestamp and policy version will be recorded.{" "}
                  <span className="text-error">*</span>
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 accent-kanjeevaram-maroon"
                />
                <span>
                  (Optional) Send me updates on new limited-loom releases and private salon
                  invitations. I can unsubscribe with one click at any time.
                </span>
              </label>
            </div>
          )}

          {error && <p className="text-xs text-kanjeevaram-maroon font-medium">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded text-sm font-medium hover:bg-kanjeevaram-maroon/90 disabled:opacity-60"
          >
            {submitting ? "Please wait..." : mode === "login" ? "Sign In" : "Register"}
          </button>
        </form>

        <div className="mt-5 text-center text-xs">
          {mode === "login" ? (
            <button
              onClick={() => {
                setMode("register");
                setError(null);
                setReverseChallenge(null);
                setReverseVerified(false);
              }}
              className="text-kanjeevaram-maroon underline"
            >
              New to Kalyani Heritage? Create an account
            </button>
          ) : (
            <button
              onClick={() => {
                setMode("login");
                setError(null);
                setReverseChallenge(null);
                setReverseVerified(false);
              }}
              className="text-kanjeevaram-maroon underline"
            >
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
