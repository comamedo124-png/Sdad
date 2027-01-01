import { database, verifiedIdentity, json, error, readJson } from "./_lib/db.js";
import { createSession, sessionCookie } from "./_lib/auth.js";

function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48);
}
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
export async function onRequestPost(context) {
  const identity=await verifiedIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  const body=await readJson(context.request);
  const name=String(body?.name || "").trim();
  if(name.length<2 || name.length>120) return error("اسم المكتب يجب أن يكون بين حرفين و120 حرفًا.");
  if(!context.env.SESSION_SECRET || context.env.SESSION_SECRET.length<32) return error("إعداد SESSION_SECRET غير مكتمل.",503);
  try {
    const sql=database(context);
    const tenantId=crypto.randomUUID();
    const slug=(slugify(name)||"office")+"-"+crypto.randomUUID().slice(0,8);
    const result=await sql.transaction([
      sql`select set_config('app.user_id',${identity.userId},true)`,
      sql`select set_config('app.tenant_id',${tenantId},true)`,
      sql`insert into tenants(id,name,slug,currency,status) values(${tenantId},${name},${slug},'SAR','active')`,
      sql`insert into tenant_members(tenant_id,user_id,role) values(${tenantId},${identity.userId},'owner')`,
      sql`insert into tenant_subscriptions(tenant_id,plan_id,status) select ${tenantId},id,'trial' from subscription_plans where code='starter'`,
      sql`select id,name,currency from tenants where id=${tenantId}`
    ]);
    const office=result[5][0];
    if(!office) return error("تعذر إنشاء المكتب.",500);
    const token=await createSession({id:identity.userId,email:identity.email},{id:office.id,role:"owner"},context.env.SESSION_SECRET);
    return json({ok:true,tenant:office},201,{"set-cookie":sessionCookie(token,context.request)});
  } catch { return error("تعذر إنشاء المكتب الجديد.",400); }
}
