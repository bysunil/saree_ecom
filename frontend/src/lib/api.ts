const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("kalyani_token");
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("kalyani_token", token);
  else localStorage.removeItem("kalyani_token");
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      message = err.detail || err.message || message;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Reject dangerous URI schemes like javascript: or data: in user/admin links. */
export function safeHref(url?: string | null, fallback = "#"): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return fallback;
}

export async function uploadMediaFile(file: File, folder = "sarees"): Promise<string> {
  const presign = await apiFetch<{
    mode: "r2" | "local";
    upload_url: string;
    public_url: string;
  }>("/media/presign", {
    method: "POST",
    body: JSON.stringify({
      filename: file.name,
      content_type: file.type || "image/jpeg",
      folder,
    }),
  });

  if (presign.mode === "r2") {
    const putRes = await fetch(presign.upload_url, {
      method: "PUT",
      headers: { "Content-Type": file.type || "image/jpeg" },
      body: file,
    });
    if (!putRes.ok) throw new Error("Failed to upload file to R2");
    return presign.public_url;
  }

  const form = new FormData();
  form.append("file", file);
  form.append("folder", folder);
  const token = getToken();
  const upRes = await fetch(`${API_BASE}/media/upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: "include",
    body: form,
  });
  if (!upRes.ok) throw new Error("Failed to upload file");
  const data = (await upRes.json()) as { public_url: string };
  const apiOrigin = API_BASE.replace(/\/api\/v1\/?$/, "");
  return `${apiOrigin}${data.public_url}`;
}

export { API_BASE };
