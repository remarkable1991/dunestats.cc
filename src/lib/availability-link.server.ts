/** HMAC-signed per-player availability links. Server-only: the key is the service secret. */
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function key() {
  const secret = process.env["CUSTOM_SERVICE_ROLE_KEY"] || process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Server not configured");
  return crypto.subtle.importKey("raw", enc.encode(`availability-link:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export type AvailabilityClaim = { n: number; p: string };

export async function signAvailabilityToken(claim: AvailabilityClaim): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(claim)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifyAvailabilityToken(token: string): Promise<AvailabilityClaim | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const v = JSON.parse(new TextDecoder().decode(fromB64url(body))) as unknown;
    if (!v || typeof v !== "object") return null;
    const { n, p } = v as Record<string, unknown>;
    return typeof n === "number" && typeof p === "string" && p.trim() ? { n, p } : null;
  } catch { return null; }
}
