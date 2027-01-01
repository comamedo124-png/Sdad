import { database, verifiedIdentity, tenantTransaction, json, error, readJson } from "../_lib/db.js";
export async function onRequestPost(context) {
  const identity=await verifiedIdentity(context);
  if(!identity) return error("يلزم تسجيل الدخول.",401);
  if(!["owner","manager","accountant"].includes(identity.role)) return error("لا تملك صلاحية إضافة السجلات.",403);
  const body=await readJson(context.request);
  const type=body?.type;
  const sql=database(context);
  try {
    let statement;
    if(type==="client") {
      const name=String(body.name || "").trim();
      const contract=Number(body.contractAmount || 0);
      if(name.length<2 || !Number.isFinite(contract) || contract<0) return error("اسم العميل أو قيمة العقد غير صحيحة.");
      statement=sql`insert into clients(tenant_id,name,phone,bank,contract_amount,paid_amount,status,notes)
        values(app_current_tenant_id(),${name.slice(0,180)},${String(body.phone || "").slice(0,40)},${String(body.bank || "").slice(0,100)},${contract},0,'معلق',${String(body.notes || "").slice(0,1000)}) returning id`;
    } else if(type==="bank") {
      const name=String(body.name || "").trim();
      const recorded=Number(body.recordedBalance || 0), actual=Number(body.actualBalance || 0);
      if(name.length<2 || !Number.isFinite(recorded) || !Number.isFinite(actual)) return error("بيانات البنك غير صحيحة.");
      statement=sql`insert into banks(tenant_id,name,recorded_balance,actual_balance)
        values(app_current_tenant_id(),${name.slice(0,120)},${recorded},${actual}) returning id`;
    } else if(type==="car") {
      const amount=Number(body.paymentAmount || 0), diff1=Number(body.diff1 || 0), diff2=Number(body.diff2 || 0);
      if(!Number.isFinite(amount)||!Number.isFinite(diff1)||!Number.isFinite(diff2)) return error("بيانات السيارة غير صحيحة.");
      statement=sql`insert into cars(tenant_id,client_id,payment_amount,diff1,diff2,net_loss)
        values(app_current_tenant_id(),nullif(${body.clientId || ""},'')::uuid,${amount},${diff1},${diff2},${diff1}+${diff2}) returning id`;
    } else return error("نوع السجل غير مدعوم.");
    const result=await tenantTransaction(context,identity,[
      statement,
      sql`insert into audit_logs(tenant_id,actor_user_id,action,entity_type)
        values(app_current_tenant_id(),app_current_user_id(),${type+'.created'},${type})`
    ]);
    return json({ok:true,id:result[2]?.[0]?.id || null},201);
  } catch { return error("تعذر حفظ السجل. تحقق من البيانات وحاول مجددًا.",400); }
}
