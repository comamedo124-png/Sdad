import { currentIdentity } from "../_lib/auth.js";
import { database, tenantTransaction, json, error, readJson } from "../_lib/db.js";

const canPost = role => ["owner","manager","accountant"].includes(role);
export async function onRequestPost(context) {
  const identity = await currentIdentity(context);
  if (!identity) return error("يلزم تسجيل الدخول.",401);
  if (!canPost(identity.role)) return error("ليست لديك صلاحية تسجيل العمليات المالية.",403);
  const body = await readJson(context.request);
  if (!body || !["payment","expense","coverage"].includes(body.type)) return error("نوع العملية غير صحيح.");
  const sql = database(context);
  try {
    let statements=[];
    if (body.type==="payment") {
      const amount=Number(body.amount);
      if (!body.clientId || !Number.isFinite(amount) || amount<=0) return error("بيانات السداد غير مكتملة.");
      statements=[
        sql`insert into client_payments(tenant_id,client_id,amount,bank_id,payment_date,note,created_by)
            values (app_current_tenant_id(),${body.clientId},${amount},nullif(${body.bankId || ""},'')::uuid,${body.date || new Date().toISOString().slice(0,10)},${String(body.note || "").slice(0,1000)},app_current_user_id()) returning id`,
        sql`update clients set paid_amount=paid_amount+${amount},status=case when paid_amount+${amount}>=contract_amount then 'خالص' else status end,updated_at=now()
            where id=${body.clientId} and tenant_id=app_current_tenant_id()`,
        sql`update banks set recorded_balance=recorded_balance+${amount}
            where id=nullif(${body.bankId || ""},'')::uuid and tenant_id=app_current_tenant_id()`,
        sql`insert into audit_logs(tenant_id,actor_user_id,action,entity_type,metadata)
            values(app_current_tenant_id(),app_current_user_id(),'payment.created','payment',jsonb_build_object('amount',${amount}))`
      ];
    } else if (body.type==="expense") {
      const amount=Number(body.amount);
      if (!Number.isFinite(amount) || amount<=0) return error("قيمة المصروف غير صحيحة.");
      const refunded=Boolean(body.refunded);
      statements=[
        sql`insert into expenses(tenant_id,category,amount,description,bank_id,expense_date,refunded,created_by)
            values(app_current_tenant_id(),${String(body.category || "أخرى").slice(0,100)},${amount},${String(body.desc || "").slice(0,1000)},nullif(${body.bankId || ""},'')::uuid,${body.date || new Date().toISOString().slice(0,10)},${refunded},app_current_user_id()) returning id`,
        ...(refunded?[]:[sql`update banks set recorded_balance=recorded_balance-${amount}
            where id=nullif(${body.bankId || ""},'')::uuid and tenant_id=app_current_tenant_id()`]),
        sql`insert into audit_logs(tenant_id,actor_user_id,action,entity_type,metadata)
            values(app_current_tenant_id(),app_current_user_id(),'expense.created','expense',jsonb_build_object('amount',${amount}))`
      ];
    } else {
      const total=Number(body.total), paid=Number(body.paid || 0);
      if (!String(body.person || "").trim() || !Number.isFinite(total) || total<=0 || !Number.isFinite(paid) || paid<0) return error("بيانات التغطية غير صحيحة.");
      statements=[
        sql`insert into coverages(tenant_id,person,client_id,total,paid,note)
            values(app_current_tenant_id(),${String(body.person).trim().slice(0,160)},nullif(${body.clientId || ""},'')::uuid,${total},${paid},${String(body.note || "").slice(0,1000)}) returning id`,
        sql`insert into audit_logs(tenant_id,actor_user_id,action,entity_type,metadata)
            values(app_current_tenant_id(),app_current_user_id(),'coverage.created','coverage',jsonb_build_object('total',${total},'paid',${paid}))`
      ];
    }
    const result=await tenantTransaction(context,identity,statements);
    return json({ok:true,id:result[2]?.[0]?.id || result[2]?.[0]?.id || null});
  } catch {
    return error("تعذر حفظ العملية. تحقق من ارتباط العميل والبنك بالمكتب الحالي.",400);
  }
}
