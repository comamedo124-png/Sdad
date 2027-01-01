import { database, verifiedIdentity, tenantTransaction, json, error, readJson } from "../_lib/db.js";
export async function onRequestGet(context) {
  const identity=await verifiedIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  if(!["owner","manager"].includes(identity.role)) return error("لا تملك صلاحية عرض الموظفين.",403);
  const sql=database(context);
  try {
    const result=await tenantTransaction(context,identity,[sql`select m.id,m.role,m.status,u.email,u.full_name from tenant_members m join app_users u on u.id=m.user_id where m.tenant_id=app_current_tenant_id() order by m.created_at`]);
    return json({members:result[2]});
  } catch { return error("تعذر تحميل الموظفين.",500); }
}
export async function onRequestPost(context) {
  const identity=await verifiedIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  if(!["owner","manager"].includes(identity.role)) return error("لا تملك صلاحية إضافة موظفين.",403);
  const body=await readJson(context.request);
  const email=String(body?.email || "").trim().toLowerCase();
  const role=String(body?.role || "staff");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["manager","accountant","staff","viewer"].includes(role)) return error("البريد أو الصلاحية غير صحيحة.");
  if(identity.role==="manager" && role==="manager") return error("مدير المكتب لا يمكنه تعيين مدير آخر.");
  const sql=database(context);
  try {
    const result=await tenantTransaction(context,identity,[
      sql`insert into tenant_members(tenant_id,user_id,role)
          select app_current_tenant_id(),u.id,${role} from app_users u where u.email=${email} and u.status='active'
          on conflict(tenant_id,user_id) do update set role=excluded.role,status='active' returning id`,
      sql`insert into audit_logs(tenant_id,actor_user_id,action,entity_type,metadata)
          values(app_current_tenant_id(),app_current_user_id(),'member.added','tenant_member',jsonb_build_object('email',${email},'role',${role}))`
    ]);
    if(!result[2][0]) return error("لا يوجد حساب مسجل بهذا البريد. اطلب من الموظف إنشاء حساب أولًا.",404);
    return json({ok:true,id:result[2][0].id},201);
  } catch { return error("تعذر إضافة الموظف.",400); }
}
