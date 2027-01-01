import { currentIdentity, cookieValue } from "./_lib/auth.js";
import { database, json, error } from "./_lib/db.js";
export async function onRequestGet(context) {
  try {
    const identity = await currentIdentity(context);
    if (!identity) return error("يلزم تسجيل الدخول.", 401);
    const sql = database(context);
    const rows = await sql`
      select u.id,u.email,u.full_name,t.id as tenant_id,t.name as tenant_name,t.currency,m.role
      from app_users u
      join tenant_members m on m.user_id=u.id and m.tenant_id=${identity.tenantId}
      join tenants t on t.id=m.tenant_id
      where u.id=${identity.userId} and u.status='active' and m.status='active' and t.status='active'
      limit 1
    `;
    if (!rows[0]) return error("الجلسة غير صالحة أو المكتب غير نشط.", 401);
    const x=rows[0];
    return json({ user:{id:x.id,email:x.email,fullName:x.full_name},tenant:{id:x.tenant_id,name:x.tenant_name,currency:x.currency},role:x.role });
  } catch { return error("تعذر التحقق من الجلسة.",500); }
}
