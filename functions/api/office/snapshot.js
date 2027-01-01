import { currentIdentity } from "../_lib/auth.js";
import { tenantTransaction, json, error } from "../_lib/db.js";

export async function onRequestGet(context) {
  try {
    const identity = await currentIdentity(context);
    if (!identity) return error("يلزم تسجيل الدخول.",401);
    const result = await tenantTransaction(context,identity,[
      context.env.__sql`select id,name,currency,logo_url from tenants where id=app_current_tenant_id()`,
      context.env.__sql`select id,name,recorded_balance,actual_balance from banks where tenant_id=app_current_tenant_id() order by created_at`,
      context.env.__sql`select id,name,bank,contract_amount,paid_amount,status,phone,notes from clients where tenant_id=app_current_tenant_id() order by created_at`,
      context.env.__sql`select id,client_id,amount,bank_id,payment_date,note from client_payments where tenant_id=app_current_tenant_id() order by payment_date desc`,
      context.env.__sql`select id,category,amount,description,bank_id,expense_date,refunded from expenses where tenant_id=app_current_tenant_id() order by expense_date desc`,
      context.env.__sql`select id,client_id,payment_amount,diff1,diff2,net_loss from cars where tenant_id=app_current_tenant_id() order by created_at`,
      context.env.__sql`select id,person,client_id,total,paid,note from coverages where tenant_id=app_current_tenant_id() order by created_at desc`
    ]);
    return json({ tenant:result[2][0] || null,banks:result[3],clients:result[4],payments:result[5],expenses:result[6],cars:result[7],coverages:result[8] });
  } catch { return error("تعذر تحميل بيانات المكتب.",500); }
}
