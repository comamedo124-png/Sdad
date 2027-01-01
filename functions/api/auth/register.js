import { database, json, error, readJson } from "../_lib/db.js";
import { hashPassword, createSession, sessionCookie } from "../_lib/auth.js";

function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}
export async function onRequestPost(context) {
  const body = await readJson(context.request);
  const name = String(body?.name || "").trim();
  const fullName = String(body?.fullName || "").trim();
  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");
  if (name.length < 2 || fullName.length < 2 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || password.length < 10) {
    return error("أدخل اسم المكتب والاسم الكامل وبريدًا صحيحًا وكلمة مرور من 10 أحرف على الأقل.");
  }
  if (!context.env.SESSION_SECRET || context.env.SESSION_SECRET.length < 32) return error("إعداد SESSION_SECRET غير مكتمل.", 503);
  try {
    const sql = database(context);
    const passwordHash = await hashPassword(password);
    const userId = crypto.randomUUID();
    const tenantId = crypto.randomUUID();
    const base = slugify(name) || "office";
    const slug = base + "-" + crypto.randomUUID().slice(0, 8);
    const result = await sql.transaction([
      sql`select set_config('app.user_id', ${userId}, true)`,
      sql`select set_config('app.tenant_id', ${tenantId}, true)`,
      sql`
        with new_user as (
          insert into app_users(id,email,full_name,password_hash)
          values (${userId},${email},${fullName},${passwordHash})
          returning id,email,full_name
        ), new_tenant as (
          insert into tenants(id,name,slug,currency,status)
          select ${tenantId},${name},${slug},'SAR','active' from new_user
          returning id,name,slug,currency
        ), new_member as (
          insert into tenant_members(tenant_id,user_id,role)
          select t.id,u.id,'owner' from new_tenant t cross join new_user u
          returning tenant_id,user_id,role
        )
        select u.id,u.email,u.full_name,t.id as tenant_id,t.name as tenant_name,t.slug,t.currency,m.role
        from new_user u cross join new_tenant t cross join new_member m
      `
    ]);
    const record = result[1][0];
    const token = await createSession({ id: record.id, email: record.email }, { id: record.tenant_id, role: record.role }, context.env.SESSION_SECRET);
    return json({ user: { id: record.id, email: record.email, fullName: record.full_name }, tenant: { id: record.tenant_id, name: record.tenant_name, slug: record.slug, currency: record.currency }, role: record.role }, 201, { "set-cookie": sessionCookie(token, context.request) });
  } catch (err) {
    if (String(err?.message || "").includes("unique")) return error("البريد الإلكتروني مسجل بالفعل.", 409);
    return error("تعذر إنشاء الحساب الآن.", 500);
  }
}
