/** HMAC-signed proof that a player was signed in to an account. Server-only: the key is the service secret. */
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const MERGE_TOKEN_MINUTES = 20;

async function key() {
  const secret = process.env["CUSTOM_SERVICE_ROLE_KEY"] || process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Server not configured");
  return crypto.subtle.importKey("raw", enc.encode(`account-merge:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signMergeToken(userId: string, now: number) {
  const expiresAt = now + MERGE_TOKEN_MINUTES * 60_000;
  const body = b64url(enc.encode(JSON.stringify({ u: userId, exp: expiresAt })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(body)));
  return { token: `${body}.${b64url(sig)}`, expiresAt };
}

/** The account the token was issued for, or null when it is forged, malformed or expired. */
export async function verifyMergeToken(token: string, now: number): Promise<string | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const v = JSON.parse(new TextDecoder().decode(fromB64url(body))) as unknown;
    if (!v || typeof v !== "object") return null;
    const { u, exp } = v as Record<string, unknown>;
    return typeof u === "string" && typeof exp === "number" && exp > now ? u : null;
  } catch {
    return null;
  }
}
