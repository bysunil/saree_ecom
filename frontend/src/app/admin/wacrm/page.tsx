"use client";

import { useEffect, useState } from "react";
import { MessageCircle, CheckCircle2, AlertCircle, RefreshCw, KeyRound } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";

interface WacrmSetup {
  base_url: string;
  has_api_key: boolean;
  api_key_preview?: string | null;
  has_webhook_secret: boolean;
  webhook_secret_preview?: string | null;
  whatsapp_phone_number?: string | null;
  admin_email?: string | null;
  is_connected: boolean;
  last_tested_at?: string | null;
  last_status_message?: string | null;
  inbound_webhook_path: string;
}

interface WacrmActivity {
  reachable: boolean;
  contacts: { id: string; name: string; phone: string; email?: string | null; updated_at: string }[];
  deals: { id: string; contact_id: string; title: string; stage: string; created_at: string }[];
  messages: {
    id: string;
    phone: string;
    template: string;
    variables?: Record<string, unknown>;
    status: string;
    created_at: string;
  }[];
}

export default function AdminWacrmPage() {
  const [setup, setSetup] = useState<WacrmSetup | null>(null);
  const [activity, setActivity] = useState<WacrmActivity | null>(null);
  const [baseUrl, setBaseUrl] = useState("http://wacrm:3000");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadActivity = () => {
    apiFetch<WacrmActivity>("/admin/wacrm/activity")
      .then((data) => setActivity(data))
      .catch(() => {});
  };

  const load = () => {
    apiFetch<WacrmSetup>("/admin/wacrm")
      .then((data) => {
        setSetup(data);
        setBaseUrl(data.base_url);
        setWhatsappPhone(data.whatsapp_phone_number || "");
        setLoginEmail(data.admin_email || "");
      })
      .catch(() => {});
    loadActivity();
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErrMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<WacrmSetup>("/admin/wacrm", {
        method: "PUT",
        body: JSON.stringify({
          base_url: baseUrl,
          api_key: apiKey || null,
          webhook_secret: webhookSecret || null,
          whatsapp_phone_number: whatsappPhone || null,
          admin_email: loginEmail || null,
        }),
      });
      setSetup(res);
      setApiKey("");
      setWebhookSecret("");
      setMsg("wacrm initial configuration saved.");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to save configuration");
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setMsg(null);
    setErrMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<WacrmSetup>("/admin/wacrm/test", { method: "POST" });
      setSetup(res);
      if (res.is_connected) {
        setMsg(res.last_status_message || "Connected to wacrm.");
        loadActivity();
      } else {
        setErrMsg(res.last_status_message || "wacrm is offline.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleWacrmLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErrMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<WacrmSetup>("/admin/wacrm/login", {
        method: "POST",
        body: JSON.stringify({
          base_url: baseUrl,
          email: loginEmail,
          password: loginPassword,
        }),
      });
      setSetup(res);
      setLoginPassword("");
      setMsg("Signed in to wacrm and linked API token.");
      loadActivity();
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "wacrm login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {setup?.is_connected ? (
            <CheckCircle2 className="w-6 h-6 text-kanjeevaram-maroon shrink-0" />
          ) : (
            <AlertCircle className="w-6 h-6 text-error shrink-0" />
          )}
          <div>
            <p className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              wacrm Status: {setup?.is_connected ? "Connected" : "Offline / Not Linked"}
            </p>
            <p className="text-xs text-muted-bronze">
              {setup?.last_status_message || "Save your wacrm URL & credentials below."}
              {setup?.last_tested_at &&
                ` • Checked ${new Date(setup.last_tested_at).toLocaleString("en-IN")}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleTest}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 border border-antique-gold bg-ivory-silk text-kanjeevaram-maroon rounded text-xs font-semibold hover:bg-parchment-hover transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
          Test Connection
        </button>
      </div>

      {msg && (
        <div className="p-3 bg-antique-gold/15 border border-antique-gold text-kanjeevaram-maroon text-xs rounded-lg">
          {msg}
        </div>
      )}
      {errMsg && (
        <div className="p-3 bg-error/10 border border-error text-error text-xs rounded-lg">
          {errMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Card 1: Initial Setup */}
        <form
          onSubmit={handleSaveSetup}
          className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-6 space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 border-b border-antique-gold/30 pb-3">
            <MessageCircle className="w-5 h-5 text-kanjeevaram-maroon" />
            <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Initial Setup &amp; Webhook
            </h2>
          </div>

          <div>
            <label className="block font-medium mb-1">
              Self-Hosted wacrm URL <span className="text-error">*</span>
            </label>
            <input
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://localhost:3001"
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 font-medium mb-1">
              <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
              Business WhatsApp Number (+91)
            </label>
            <input
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              placeholder="+919845000001"
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>

          <div>
            <label className="block font-medium mb-1">
              wacrm API Key {setup?.api_key_preview && `(Current: ${setup.api_key_preview})`}
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave blank to keep existing key"
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>

          <div>
            <label className="block font-medium mb-1">
              Inbound Webhook Secret{" "}
              {setup?.webhook_secret_preview && `(Current: ${setup.webhook_secret_preview})`}
            </label>
            <input
              type="password"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>

          <div className="p-3 bg-ivory-silk border border-antique-gold/35 rounded space-y-1">
            <span className="block font-semibold text-kanjeevaram-maroon">
              Inbound Webhook Endpoint (Paste into wacrm)
            </span>
            <code className="block text-[11px] text-muted-bronze break-all">
              {setup?.inbound_webhook_path || "/api/v1/webhooks/wacrm-inbound"}
            </code>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-kanjeevaram-maroon text-ivory-silk rounded font-medium hover:bg-deep-maroon transition"
          >
            Save Initial Setup
          </button>
        </form>

        {/* Card 2: wacrm Admin Login */}
        <form
          onSubmit={handleWacrmLogin}
          className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-6 space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 border-b border-antique-gold/30 pb-3">
            <KeyRound className="w-5 h-5 text-kanjeevaram-maroon" />
            <h2 className="font-serif text-2xl font-bold text-kanjeevaram-maroon">
              Sign In to wacrm Instance
            </h2>
          </div>
          <p className="text-muted-bronze leading-relaxed">
            Authenticate directly with your running <code>wacrm</code> server to automatically fetch
            and store its bearer token for outbound WhatsApp templates and deal syncing. Fields marked{" "}
            <span className="text-error font-semibold">*</span> are mandatory.
          </p>

          <div>
            <label className="block font-medium mb-1">
              wacrm Admin Email <span className="text-error">*</span>
            </label>
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="atelier@kalyaniheritage.in"
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>

          <div>
            <label className="block font-medium mb-1">
              wacrm Password <span className="text-error">*</span>
            </label>
            <input
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="w-full px-3 py-2 rounded border border-antique-gold/40 bg-ivory-silk"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-antique-gold text-charcoal-ink rounded font-semibold hover:bg-antique-gold/90 transition"
          >
            {busy ? "Authenticating..." : "Login & Link wacrm Token"}
          </button>
        </form>
      </div>

      {/* Live Local wacrm Activity */}
      <div className="bg-sandstone-card border border-antique-gold/50 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-antique-gold/30 pb-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-kanjeevaram-maroon">
              Local wacrm Activity
            </h2>
            <p className="text-xs text-muted-bronze">
              Synced contacts, inquiry deals, and outbound WhatsApp template logs.
            </p>
          </div>
          <button
            type="button"
            onClick={loadActivity}
            className="px-3 py-1.5 rounded border border-antique-gold/40 bg-ivory-silk text-xs font-medium hover:bg-antique-gold/10"
          >
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-ivory-silk rounded-lg p-4 border border-antique-gold/30 space-y-2">
            <h3 className="font-semibold text-kanjeevaram-maroon">
              Contacts ({activity?.contacts.length ?? 0})
            </h3>
            {activity?.contacts.length ? (
              <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                {activity.contacts.map((c) => (
                  <li key={c.id} className="border-b border-antique-gold/20 pb-1">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-muted-bronze">{c.phone}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-bronze">No contacts synced yet.</p>
            )}
          </div>

          <div className="bg-ivory-silk rounded-lg p-4 border border-antique-gold/30 space-y-2">
            <h3 className="font-semibold text-kanjeevaram-maroon">
              Deals ({activity?.deals.length ?? 0})
            </h3>
            {activity?.deals.length ? (
              <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                {activity.deals.map((d) => (
                  <li key={d.id} className="border-b border-antique-gold/20 pb-1">
                    <p className="font-medium">{d.title}</p>
                    <p className="text-muted-bronze">{d.stage}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-bronze">No deals created yet.</p>
            )}
          </div>

          <div className="bg-ivory-silk rounded-lg p-4 border border-antique-gold/30 space-y-2">
            <h3 className="font-semibold text-kanjeevaram-maroon flex items-center gap-1.5">
              <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
              WhatsApp Templates ({activity?.messages.length ?? 0})
            </h3>
            {activity?.messages.length ? (
              <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                {activity.messages.map((m) => (
                  <li key={m.id} className="border-b border-antique-gold/20 pb-1">
                    <p className="font-medium">{m.template}</p>
                    <p className="text-muted-bronze">
                      {m.phone} • {m.status}
                    </p>
                    {m.variables && Object.keys(m.variables).length > 0 && (
                      <p className="text-[11px] font-mono text-kanjeevaram-maroon mt-0.5">
                        {JSON.stringify(m.variables)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-bronze">No template messages sent yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
