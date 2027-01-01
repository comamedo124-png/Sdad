import { json } from "../_lib/db.js";
import { clearSessionCookie } from "../_lib/auth.js";
export async function onRequestPost(context) {
  return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(context.request) });
}
