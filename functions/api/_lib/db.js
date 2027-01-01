import { neon } from "@neondatabase/serverless";
import { currentIdentity } from "./auth.js";

export function database(context) {
  const url = context.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

export async function verifiedIdentity(context) {
  const identity = await currentIdentity(context);
  if (!identity) return null;
  const sql = database(context);
  const result = await sql.transaction([
    sql`select set_config('app.user_id', ${identity.userId}, true)`,
    sql`select set_config('app.tenant_id', ${identity.tenantId}, true)`,
    sql`
      select m.role, u.is_platform_admin
      from tenant_members m
      join tenants t on t.id=m.tenant_id
      join app_users u on u.id=m.user_id
      where m.user_id=${identity.userId} and m.tenant_id=${identity.tenantId}
        and m.status='active' and t.status='active' and u.status='active'
      limit 1
    `
  ]);
  const membership = result[2][0];
  if (!membership) return null;
  return { ...identity, role: membership.role, isPlatformAdmin: membership.is_platform_admin };
}

export async function tenantTransaction(context, identity, statements) {
  const sql = database(context);
  return sql.transaction([
    sql`select set_config('app.user_id', ${identity.userId}, true)`,
    sql`select set_config('app.tenant_id', ${identity.tenantId}, true)`,
    ...statements
  ]);
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

export function error(message, status = 400) {
  return json({ error: message }, status);
}

export async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}
