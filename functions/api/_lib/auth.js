const encoder = new TextEncoder();
const COOKIE = "sdad_session";

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function sign(payload, secret) {
  const head = toBase64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const input = head + "." + body;
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(input));
  return input + "." + toBase64Url(new Uint8Array(sig));
}
export async function verifyToken(token, secret) {
  if (!token || !secret) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const input = parts[0] + "." + parts[1];
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromBase64Url(parts[2]), encoder.encode(input));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
export function cookieValue(request, name = COOKIE) {
  const cookie = request.headers.get("Cookie") || "";
  const item = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}
export async function createSession(user, tenant, secret) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: user.id, tenant: tenant.id, email: user.email, role: tenant.role, iat: now, exp: now + 60 * 60 * 12 }, secret);
}
export function sessionCookie(token, request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return COOKIE + "=" + encodeURIComponent(token) + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200" + secure;
}
export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + secure;
}
export async function currentIdentity(context) {
  const secret = context.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  const token = cookieValue(context.request);
  const payload = await verifyToken(token, secret);
  if (!payload?.sub || !payload?.tenant) return null;
  return { userId: payload.sub, tenantId: payload.tenant, email: payload.email, role: payload.role };
}
const PASSWORD_HASH_ITERATIONS = 100000; // Cloudflare Workers Web Crypto currently rejects PBKDF2 counts above 100,000.
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_HASH_ITERATIONS, hash: "SHA-256" }, key, 256);
  return "pbkdf2$" + PASSWORD_HASH_ITERATIONS + "$" + toBase64Url(salt) + "$" + toBase64Url(new Uint8Array(bits));
}
export async function verifyPassword(password, stored) {
  try {
    const [kind, iterations, saltText, hashText] = stored.split("$");
    if (kind !== "pbkdf2" || Number(iterations) !== PASSWORD_HASH_ITERATIONS) return false;
    const salt = fromBase64Url(saltText);
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_HASH_ITERATIONS, hash: "SHA-256" }, key, 256));
    const expected = fromBase64Url(hashText);
    if (bits.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
    return diff === 0;
  } catch { return false; }
}
