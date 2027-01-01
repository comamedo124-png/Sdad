import { database, json, error, readJson } from "../_lib/db.js";
import { currentIdentity, createSession, sessionCookie } from "../_lib/auth.js";
export async function onRequestPost(context) {
  const identity=await currentIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  const body=await readJson(context.request);
  const tenantId=String(body?.tenantId || "");
  if(!/^[0-9a-f-]{36}$/i.test(tenantId)) return error("اختيار المكتب غير صحيح.");
  try {
    const sql=database(context);
    const result=await sql.transaction([
      sql`select set_config('app.user_id',${identity.userId},true)`,
      sql`select t.id,t.name,t.currency,m.role from tenant_members m join tenants t on t.id=m.tenant_id where m.user_id=${identity.userId} and m.tenant_id=${tenantId} and m.status='active' and t.status='active' limit 1`
    ]);
    const office=result[1][0];
    if(!office) return error("ليس لديك عضوية نشطة في هذا المكتب.",403);
    const token=await createSession({id:identity.userId,email:identity.email},{id:office.id,role:office.role},context.env.SESSION_SECRET);
    return json({ok:true,tenant:{id:office.id,name:office.name,currency:office.currency},role:office.role},200,{"set-cookie":sessionCookie(token,context.request)});
  } catch { return error("تعذر تبديل المكتب.",500); }
}
