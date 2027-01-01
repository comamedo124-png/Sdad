window.SdadAPI = (() => {
  async function request(path, options = {}) {
    const response = await fetch(path, {
      credentials: "same-origin",
      headers: { "content-type": "application/json", ...(options.headers || {}) },
      ...options
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "تعذر تنفيذ الطلب.");
    return payload;
  }
  async function platformOverview() { return request("/api/platform/overview"); }
  async function setTenantStatus(tenantId,status) { return request("/api/platform/tenants",{method:"PATCH",body:JSON.stringify({tenantId,status})}); }
  async function offices() { return request("/api/offices"); }
  async function createOffice(name) { return request("/api/offices",{method:"POST",body:JSON.stringify({name})}); }
  async function switchOffice(tenantId) { return request("/api/auth/switch-office",{method:"POST",body:JSON.stringify({tenantId})}); }
  async function me() {
    const response = await fetch("/api/me", { credentials: "same-origin" });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error("تعذر التحقق من الجلسة.");
    return response.json();
  }
  async function snapshot() { return request("/api/office/snapshot"); }
  function mapSnapshot(data) {
    const t=data.tenant || {};
    return {
      tenant:{id:t.id,name:t.name || "مكتب جديد",logoText:(t.name || "م").slice(0,1),currency:t.currency || "ر.س",plan:"نظام Sdad"},
      banks:(data.banks || []).map(x=>({id:x.id,name:x.name,recordedBalance:Number(x.recorded_balance),actualBalance:Number(x.actual_balance)})),
      clients:(data.clients || []).map(x=>({id:x.id,name:x.name,bank:x.bank || "",contractAmount:Number(x.contract_amount),paidAmount:Number(x.paid_amount),status:x.status,phone:x.phone,notes:x.notes})),
      payments:(data.payments || []).map(x=>({id:x.id,clientId:x.client_id,amount:Number(x.amount),bankId:x.bank_id,date:String(x.payment_date).slice(0,10),note:x.note || ""})),
      expenses:(data.expenses || []).map(x=>({id:x.id,category:x.category,amount:Number(x.amount),desc:x.description,date:String(x.expense_date).slice(0,10),bankId:x.bank_id,refunded:x.refunded})),
      cars:(data.cars || []).map(x=>({id:x.id,clientId:x.client_id,paymentAmount:Number(x.payment_amount),diff1:Number(x.diff1),diff2:Number(x.diff2),netLoss:Number(x.net_loss)})),
      coverages:(data.coverages || []).map(x=>({id:x.id,person:x.person,clientId:x.client_id,total:Number(x.total),paid:Number(x.paid),note:x.note || ""}))
    };
  }
  async function login(email,password) { return request("/api/auth/login",{method:"POST",body:JSON.stringify({email,password})}); }
  async function register(values) { return request("/api/auth/register",{method:"POST",body:JSON.stringify(values)}); }
  async function logout() { return request("/api/auth/logout",{method:"POST",body:"{}"}); }
  async function addTransaction(values) { return request("/api/office/transactions",{method:"POST",body:JSON.stringify(values)}); }
  async function saveSettings(values) { return request("/api/office/settings",{method:"POST",body:JSON.stringify(values)}); }
  async function createResource(values) { return request("/api/office/resources",{method:"POST",body:JSON.stringify(values)}); }
  async function members() { return request("/api/office/members"); }
  async function addMember(values) { return request("/api/office/members",{method:"POST",body:JSON.stringify(values)}); }
  return { me,offices,createOffice,switchOffice,snapshot,mapSnapshot,login,register,logout,addTransaction,saveSettings,createResource,members,addMember,platformOverview,setTenantStatus };
})();