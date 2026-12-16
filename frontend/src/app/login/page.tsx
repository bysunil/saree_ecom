"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, setToken } from "@/lib/api";
import { useStore } from "@/context/StoreContext";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useStore();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">("password");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    setSubmitting(true);
    try {
      const endpoint =
        mode === "login"
          ? loginMethod === "otp"
            ? "/auth/login-otp"
            : "/auth/login"
          : "/auth/register";
      const body =
        mode === "login"
          ? loginMethod === "otp"
            ? { phone: phone.trim(), otp: otp.trim() }
            : { email, password }
          : { full_name: fullName, phone: phone.trim(), email, password, otp: otp.trim() };

      const res = await apiFetch<{ access_token: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setToken(res.access_token);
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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-sandstone-card border border-antique-gold/50 rounded-sm p-8 ">
        <h1 className="font-serif text-3xl font-bold text-kanjeevaram-maroon text-center">
          {mode === "login" ? "Customer Sign In" : "Create Customer Account"}
        </h1>
        <p className="text-xs text-center text-charcoal-ink/70 mt-1">
          Mandatory for 5-minute 1-of-1 bag reservations &amp; bespoke commissions
        </p>

        {mode === "login" && (
          <div className="mt-5 grid grid-cols-2 rounded border border-antique-gold/50 bg-ivory-silk p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setLoginMethod("password");
                setError(null);
              }}
              className={`py-1.5 rounded transition ${
                loginMethod === "password"
                  ? "bg-kanjeevaram-maroon text-ivory-silk"
                  : "text-charcoal-ink/70 hover:text-kanjeevaram-maroon"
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
              }}
              className={`py-1.5 rounded transition ${
                loginMethod === "otp"
                  ? "bg-kanjeevaram-maroon text-ivory-silk"
                  : "text-charcoal-ink/70 hover:text-kanjeevaram-maroon"
              }`}
            >
              WhatsApp OTP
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
                className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
              />
            </div>
          )}

          {(mode === "register" || loginMethod === "otp") && (
            <>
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
                    className="flex-1 px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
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
                  <p className="text-xs text-emerald-700 mt-1">{otpMessage}</p>
                )}
              </div>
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
                  className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm tracking-widest"
                />
              </div>
            </>
          )}

          {(mode === "register" || loginMethod === "password") && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Email <span className="text-error">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Password <span className="text-error">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-antique-gold/50 bg-ivory-silk text-sm"
                />
              </div>
            </>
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
              onClick={() => setMode("register")}
              className="text-kanjeevaram-maroon underline"
            >
              New to Kalyani Heritage? Create an account
            </button>
          ) : (
            <button
              onClick={() => setMode("login")}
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
