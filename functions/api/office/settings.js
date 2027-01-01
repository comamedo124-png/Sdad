import { currentIdentity } from "../_lib/auth.js";
import { database, tenantTransaction, json, error, readJson } from "../_lib/db.js";
export async function onRequestPost(context) {
  const identity=await currentIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  if(!["owner","manager"].includes(identity.role)) return error("لا تملك صلاحية تعديل إعدادات المكتب.",403);
  const body=await readJson(context.request);
  const name=String(body?.name || "").trim();
  const currency=String(body?.currency || "").trim();
  if(name.length<2 || currency.length<1 || currency.length>8) return error("اسم المكتب أو العملة غير صحيح.");
  try {
    const sql=database(context);
    await tenantTransaction(context,identity,[
      sql`update tenants set name=${name.slice(0,120)},currency=${currency},updated_at=now() where id=app_current_tenant_id()`,
      sql`insert into audit_logs(tenant_id,actor_user_id,action,entity_type) values(app_current_tenant_id(),app_current_user_id(),'office.settings.updated','tenant')`
    ]);
    return json({ok:true});
  } catch { return error("تعذر حفظ إعدادات المكتب.",400); }
}
