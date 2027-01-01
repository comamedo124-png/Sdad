import { database, json, error, readJson } from "../_lib/db.js";
import { hashPassword, createSession, sessionCookie } from "../_lib/auth.js";

function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}
export async function onRequestPost(context) {
  const body = await readJson(context.request);
  const name = String(body?.name || "").trim();
  const fullName = String(body?.fullName || "").trim();
  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");
  if (name.length < 2 || fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
    return error("أدخل اسم المكتب والاسم الكامل وبريدًا صحيحًا وكلمة مرور من 10 أحرف على الأقل.");
  }
  if (!context.env.SESSION_SECRET || context.env.SESSION_SECRET.length < 32) return error("إعداد SESSION_SECRET غير مكتمل.", 503);
  let stage = "database_init";
  try {
    const sql = database(context);
    stage = "password_hash";
    const passwordHash = await hashPassword(password);
    const userId = crypto.randomUUID();
    const tenantId = crypto.randomUUID();
    const slug = (slugify(name) || "office") + "-" + crypto.randomUUID().slice(0, 8);
    stage = "database_transaction";
    const result = await sql.transaction([
      sql`select set_config('app.user_id', ${userId}, true)`,
      sql`select set_config('app.tenant_id', ${tenantId}, true)`,
      sql`insert into app_users(id,email,full_name,password_hash) values(${userId},${email},${fullName},${passwordHash}) returning id`,
      sql`insert into tenants(id,name,slug,currency,status) values(${tenantId},${name},${slug},'SAR','active') returning id`,
      sql`insert into tenant_members(tenant_id,user_id,role) values(${tenantId},${userId},'owner')`,
      sql`insert into tenant_subscriptions(tenant_id,plan_id,status) select ${tenantId},id,'trial' from subscription_plans where code='starter'`,
      sql`select u.id,u.email,u.full_name,t.id as tenant_id,t.name as tenant_name,t.slug,t.currency,m.role
          from app_users u join tenant_members m on m.user_id=u.id
          join tenants t on t.id=m.tenant_id
          where u.id=${userId} and t.id=${tenantId} and m.status='active'`
    ]);
    stage = "read_registration_result";
    const record = result[6]?.[0];
    if (!record) return error("تعذر إكمال إنشاء المكتب.",500);
    stage = "create_session";
    const token = await createSession({ id: record.id, email: record.email }, { id: record.tenant_id, role: record.role }, context.env.SESSION_SECRET);
    return json({ user: { id: record.id, email: record.email, fullName: record.full_name }, tenant: { id: record.tenant_id, name: record.tenant_name, slug: record.slug, currency: record.currency }, role: record.role }, 201, { "set-cookie": sessionCookie(token, context.request) });
  } catch (err) {
    const code = String(err?.code || err?.cause?.code || "UNKNOWN");
    console.error("Sdad registration failed", { stage, code, name: err?.name, message: String(err?.message || "").slice(0, 500), detail: String(err?.detail || "").slice(0, 300), constraint: err?.constraint });
    if (code === "23505" || String(err?.message || "").toLowerCase().includes("unique")) return error("البريد الإلكتروني مسجل بالفعل.", 409);
    if (code === "42501") return error("تعذر إتمام التسجيل بسبب صلاحيات قاعدة البيانات. رمز التشخيص: 42501", 500);
    if (code.startsWith("08")) return error("تعذر الاتصال بقاعدة البيانات. مرحلة الفشل: " + stage + ". رمز التشخيص: " + code, 503);
    return error("تعذر إنشاء الحساب الآن. مرحلة الفشل: " + stage + ". رمز التشخيص: " + code, 500);
  }
}
