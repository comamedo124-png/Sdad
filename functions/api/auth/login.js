import { database, json, error, readJson } from "../_lib/db.js";
import { verifyPassword, createSession, sessionCookie } from "../_lib/auth.js";

export async function onRequestPost(context) {
  const body = await readJson(context.request);
  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");
  if (!email || !password) return error("أدخل البريد الإلكتروني وكلمة المرور.");
  if (!context.env.SESSION_SECRET || context.env.SESSION_SECRET.length < 32) return error("إعداد SESSION_SECRET غير مكتمل.", 503);
  try {
    const sql = database(context);
    const attempts = await sql`select locked_until from auth_login_attempts where email=${email} limit 1`;
    if (attempts[0]?.locked_until && new Date(attempts[0].locked_until).getTime() > Date.now()) return error("تم إيقاف محاولات الدخول مؤقتًا. حاول بعد 15 دقيقة.",429);
    const users = await sql`select id,email,full_name,password_hash,status from app_users where email=${email} limit 1`;
    const user = users[0];
    if (!user || user.status !== "active" || !(await verifyPassword(password, user.password_hash))) {
      await sql`insert into auth_login_attempts(email,failed_count,window_started_at)
        values(${email},1,now())
        on conflict(email) do update set
          failed_count=case when auth_login_attempts.window_started_at < now()-interval '15 minutes' then 1 else auth_login_attempts.failed_count+1 end,
          window_started_at=case when auth_login_attempts.window_started_at < now()-interval '15 minutes' then now() else auth_login_attempts.window_started_at end,
          locked_until=case when (case when auth_login_attempts.window_started_at < now()-interval '15 minutes' then 1 else auth_login_attempts.failed_count+1 end)>=5 then now()+interval '15 minutes' else null end,
          updated_at=now()`;
      return error("بيانات الدخول غير صحيحة.", 401);
    }
    await sql`delete from auth_login_attempts where email=${email}`;
    const membershipResult = await sql.transaction([
      sql`select set_config('app.user_id', ${user.id}, true)`,
      sql`
        select t.id as tenant_id,t.name as tenant_name,t.slug,t.currency,m.role
        from tenant_members m join tenants t on t.id=m.tenant_id
        where m.user_id=${user.id} and m.status='active' and t.status='active'
        order by m.created_at asc limit 1
      `
    ]);
    const tenant = membershipResult[1][0];
    if (!tenant) return error("الحساب غير مرتبط بمكتب نشط.", 403);
    const token = await createSession({ id: user.id, email: user.email }, { id: tenant.tenant_id, role: tenant.role }, context.env.SESSION_SECRET);
    return json({ user: { id: user.id, email: user.email, fullName: user.full_name }, tenant: { id: tenant.tenant_id, name: tenant.tenant_name, slug: tenant.slug, currency: tenant.currency }, role: tenant.role }, 200, { "set-cookie": sessionCookie(token, context.request) });
  } catch {
    return error("تعذر تسجيل الدخول الآن.", 500);
  }
}
