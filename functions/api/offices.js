import { database, verifiedIdentity, json, error } from "./_lib/db.js";
export async function onRequestGet(context) {
  const identity=await verifiedIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  try {
    const sql=database(context);
    const result=await sql.transaction([
      sql`select set_config('app.user_id',${identity.userId},true)`,
      sql`select t.id,t.name,t.currency,m.role from tenant_members m join tenants t on t.id=m.tenant_id where m.user_id=${identity.userId} and m.status='active' and t.status='active' order by m.created_at`
    ]);
    return json({offices:result[1]});
  } catch { return error("تعذر تحميل قائمة المكاتب.",500); }
}
