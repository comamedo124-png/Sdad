import { currentIdentity } from "../_lib/auth.js";
import { database, json, error } from "../_lib/db.js";
export async function onRequestGet(context) {
  const identity=await currentIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  try {
    const sql=database(context);
    const result=await sql.transaction([
      sql`select set_config('app.user_id',${identity.userId},true)`,
      sql`select is_platform_admin from app_users where id=${identity.userId} and status='active'`,
      sql`select t.id,t.name,t.slug,t.currency,t.status,t.created_at,
          (select count(*) from tenant_members m where m.tenant_id=t.id and m.status='active') as members,
          (select s.status from tenant_subscriptions s where s.tenant_id=t.id order by s.created_at desc limit 1) as subscription_status
          from tenants t order by t.created_at desc`,
      sql`select id,code,name,price,currency,billing_interval,max_users,is_active from subscription_plans order by price,code`
    ]);
    if(!result[1][0]?.is_platform_admin) return error("هذه الصفحة مخصصة لإدارة المنصة.",403);
    return json({tenants:result[2],plans:result[3]});
  } catch { return error("تعذر تحميل لوحة المنصة.",500); }
}
