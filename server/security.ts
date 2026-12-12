export type Env = Cloudflare.Env;
export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) { super(message); this.status = status; this.code = code; }
}
export const SIGN_IN = "/signin-with-chatgpt?return_to=%2Fadmin%2F";
const SITE_ORIGINS = new Set([
  "https://bubblelaneautospa.com",
  "https://www.bubblelaneautospa.com",
  "https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site",
]);
export function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    ...extra,
  }});
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("Origin");
  const routedOrigin = new URL(request.url).origin;
  // Sites canonicalizes custom-domain aliases before forwarding to the Worker.
  // Accept only the three verified origins belonging to this same public Site.
  const matches = origin === routedOrigin ||
    (origin !== null && SITE_ORIGINS.has(origin) && SITE_ORIGINS.has(routedOrigin));
  if (!matches ||
      request.headers.get("Sec-Fetch-Site") === "cross-site") {
    throw new ApiError(403, "Please reload this page and try again.");
  }
}
export async function readLimited(request: Request | Response, max = 16384) {
  const size = Number(request.headers.get("Content-Length") || 0);
  if (size > max) throw new ApiError(413, "This upload is too large.");
  if (!request.body) throw new ApiError(400, "The request is empty.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > max) { await reader.cancel(); throw new ApiError(413, "This upload is too large."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}
export async function readJSON(request: Request) {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    throw new ApiError(415, "Use the website form to send this request.");
  }
  try {
    const data = JSON.parse(new TextDecoder().decode(await readLimited(request)));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("object required");
    return data as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Please check the form and try again.");
  }
}
export function textField(data: Record<string, unknown>, key: string, max: number, min = 0) {
  const value = typeof data[key] === "string" ? data[key].trim() : "";
  if (value.length < min || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) {
    throw new ApiError(400, "Please check the " + key.replace(/_/g, " ") + " field.");
  }
  return value;
}
export async function sha256(value: string | Uint8Array) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function base64url(data: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function signingKey(env: Env) {
  if (!env.SESSION_SIGNING_KEY || env.SESSION_SIGNING_KEY.length < 32) {
    throw new ApiError(503, "Owner tools are being configured. Please try again shortly.");
  }
  return crypto.subtle.importKey("raw", new TextEncoder().encode(env.SESSION_SIGNING_KEY),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function privateHash(value: string, env: Env) {
  return base64url(await crypto.subtle.sign("HMAC", await signingKey(env), new TextEncoder().encode(value)));
}
export async function csrfToken(userId: string, env: Env) {
  const expires = Math.floor(Date.now() / 1000) + 8 * 3600;
  return expires + "." + await privateHash("csrf:" + userId + ":" + expires, env);
}
export async function checkCSRF(request: Request, userId: string, env: Env) {
  sameOrigin(request);
  const token = request.headers.get("X-CSRF-Token") || "";
  const match = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  const now = Math.floor(Date.now() / 1000);
  if (!match || Number(match[1]) < now || Number(match[1]) > now + 8 * 3600 + 60) {
    throw new ApiError(403, "Your page expired. Reload it before saving.");
  }
  const bytes = Uint8Array.from(atob(match[2].replace(/-/g, "+").replace(/_/g, "/") + "="), (c) => c.charCodeAt(0));
  const valid = await crypto.subtle.verify("HMAC", await signingKey(env), bytes,
    new TextEncoder().encode("csrf:" + userId + ":" + match[1]));
  if (!valid) throw new ApiError(403, "Your page expired. Reload it before saving.");
}
export type StaffRole = "owner" | "manager" | "attendant";
export async function requireStaff(request: Request, env: Env) {
  // These headers are injected/overwritten by Sites dispatch, never by browser code.
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!id || !email) throw new ApiError(401, "Sign in to manage your website.");
  if (!env.DB) throw new ApiError(503, "Owner tools are temporarily unavailable.");
  let row = await env.DB.prepare("SELECT user_id FROM owner WHERE id = 1").first<{user_id:string}>();
  const accountEmail = email.trim().toLowerCase();
  if (!row && accountEmail === env.ADMIN_OWNER_EMAIL?.trim().toLowerCase()) {
    await env.DB.prepare("INSERT OR IGNORE INTO owner (id, user_id, created_at) VALUES (1, ?, ?)")
      .bind(id, new Date().toISOString()).run();
    row = await env.DB.prepare("SELECT user_id FROM owner WHERE id = 1").first<{user_id:string}>();
  }
  let role: StaffRole = "owner";
  if (row?.user_id !== id) {
    const grant = await env.DB.prepare("SELECT role FROM staff_access WHERE email = ?")
      .bind(accountEmail).first<{role:string}>();
    if (grant?.role !== "manager" && grant?.role !== "attendant") {
      throw new ApiError(403, "This account does not have dashboard access.");
    }
    role = grant.role;
  }
  let name = request.headers.get("oai-authenticated-user-full-name") || role;
  if (request.headers.get("oai-authenticated-user-full-name-encoding") === "percent-encoded-utf-8") {
    try { name = decodeURIComponent(name); } catch { name = role; }
  }
  return { id, role, displayName: name.slice(0, 100) };
}
export async function requireOwner(request: Request, env: Env) {
  const staff = await requireStaff(request, env);
  if (staff.role !== "owner") throw new ApiError(403, "This action requires owner access.");
  return staff;
}
