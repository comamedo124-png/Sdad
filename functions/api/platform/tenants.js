import { currentIdentity } from "../_lib/auth.js";
import { database, json, error, readJson } from "../_lib/db.js";
export async function onRequestPatch(context) {
  const identity=await currentIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  const body=await readJson(context.request);
  const tenantId=String(body?.tenantId || "");
  const status=String(body?.status || "");
  if(!/^[0-9a-f-]{36}$/i.test(tenantId) || !["active","suspended","pending"].includes(status)) return error("بيانات المكتب غير صحيحة.");
  try {
    const sql=database(context);
    const result=await sql.transaction([
      sql`select set_config('app.user_id',${identity.userId},true)`,
      sql`select is_platform_admin from app_users where id=${identity.userId} and status='active'`,
      sql`update tenants set status=${status},updated_at=now() where id=${tenantId}
          and exists(select 1 from app_users where id=${identity.userId} and status='active' and is_platform_admin=true)
          returning id,name,status`,
      sql`insert into audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
          select ${identity.userId},'platform.tenant.status','tenant',${tenantId},jsonb_build_object('status',${status})
          where exists(select 1 from app_users where id=${identity.userId} and is_platform_admin=true)`
    ]);
    if(!result[1][0]?.is_platform_admin) return error("هذه العملية مخصصة لإدارة المنصة.",403);
    if(!result[2][0]) return error("المكتب غير موجود.",404);
    return json({ok:true,tenant:result[2][0]});
  } catch { return error("تعذر تحديث حالة المكتب.",400); }
}
