import { database, verifiedIdentity, json, error } from "./_lib/db.js";
export async function onRequestGet(context) {
  try {
    const identity = await verifiedIdentity(context);
    if (!identity) return error("يلزم تسجيل الدخول.", 401);
    const sql = database(context);
    const result = await sql.transaction([
      sql`select set_config('app.user_id', ${identity.userId}, true)`,
      sql`select set_config('app.tenant_id', ${identity.tenantId}, true)`,
      sql`
        select u.id,u.email,u.full_name,t.id as tenant_id,t.name as tenant_name,t.currency,m.role
        from app_users u
        join tenant_members m on m.user_id=u.id and m.tenant_id=${identity.tenantId}
        join tenants t on t.id=m.tenant_id
        where u.id=${identity.userId} and u.status='active' and m.status='active' and t.status='active'
        limit 1
      `
    ]);
    const row = result[2][0];
    if (!row) return error("الجلسة غير صالحة أو المكتب غير نشط.", 401);
    return json({ user:{id:row.id,email:row.email,fullName:row.full_name},tenant:{id:row.tenant_id,name:row.tenant_name,currency:row.currency},role:row.role,platformAdmin:identity.isPlatformAdmin });
  } catch { return error("تعذر التحقق من الجلسة.",500); }
}
