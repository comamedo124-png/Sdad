import { neon } from "@neondatabase/serverless";

export function database(context) {
  const url = context.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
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
