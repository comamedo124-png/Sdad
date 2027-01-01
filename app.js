(() => {
  const errorBanner = document.getElementById("error-banner");
  function showError(msg) {
    errorBanner.textContent = "خطأ في الواجهة: " + msg;
    errorBanner.classList.remove("hidden");
  }
  function localDate() {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
  }
  window.addEventListener("error", (e) => showError(e.message || "خطأ غير متوقع"));

  let state = Store.load();
  let currentView = "dashboard";
  let authMode = "login";
  let currentRole = "viewer";
  const authScreen = document.getElementById("auth-screen");
  const authError = document.getElementById("auth-error");

  async function refreshFromServer() {
    const me=await SdadAPI.me();
    currentRole=me?.role || "viewer";
    document.getElementById("nav-platform").classList.toggle("hidden",!me?.platformAdmin);
    const data = await SdadAPI.snapshot();
    state = SdadAPI.mapSnapshot(data);
    const officeData=await SdadAPI.offices();
    const officeSelect=document.getElementById("office-switch");
    officeSelect.innerHTML=officeData.offices.map(o=>`<option value="${safeText(o.id)}">${safeText(o.name)} — ${safeText(o.role)}</option>`).join("");
    officeSelect.value=state.tenant.id;
    officeSelect.classList.toggle("hidden",officeData.offices.length<2);
    populateSelects();
    render();
  }
  function setAuthMode(mode) {
    authMode = mode;
    document.querySelectorAll("[data-auth-mode]").forEach((b) => b.classList.toggle("active", b.dataset.authMode === mode));
    document.getElementById("register-fields").classList.toggle("hidden", mode !== "register");
    document.getElementById("auth-office").required = mode === "register";
    document.getElementById("auth-fullname").required = mode === "register";
    document.getElementById("auth-password").autocomplete = mode === "register" ? "new-password" : "current-password";
    document.getElementById("auth-submit").textContent = mode === "register" ? "إنشاء المكتب والحساب" : "دخول إلى المكتب";
    authError.textContent = "";
  }
  async function bootstrap() {
    try {
      const session = await SdadAPI.me();
      if (!session) { authScreen.classList.remove("hidden"); return; }
      authScreen.classList.add("hidden");
      await refreshFromServer();
    } catch (err) {
      authScreen.classList.remove("hidden");
      authError.textContent = err.message || "تعذر الاتصال بالخادم.";
    }
  }
  let activeTab = "payment";
  let resourceType = null;
  const resourceModal=document.getElementById("resource-modal");

  function populateSelects() {
    const clientOpts = state.clients.map((c) => `<option value="${safeText(c.id)}">${safeText(c.name)}</option>`).join("");
    const bankOpts = state.banks.map((b) => `<option value="${safeText(b.id)}">${safeText(b.name)}</option>`).join("");
    document.getElementById("pay-client-id").innerHTML = clientOpts;
    document.getElementById("cov-client-id").innerHTML = `<option value="">بدون ربط</option>` + clientOpts;
    document.getElementById("pay-bank").innerHTML = bankOpts;
    document.getElementById("exp-bank").innerHTML = bankOpts;
    document.getElementById("resource-car-client").innerHTML = "<option value=\"\">بدون ربط</option>" + clientOpts;
  }

  function safeText(value) {
    return String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }
  async function renderPlatform() {
    const data=await SdadAPI.platformOverview();
    const container=document.getElementById("view-container");
    container.innerHTML=`<section class="card"><h3>إدارة مكاتب Sdad</h3><p>عدد المكاتب: ${data.tenants.length}</p><div class="table-wrap"><table><thead><tr><th>المكتب</th><th>الأعضاء</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>${data.tenants.map(t=>`<tr><td>${safeText(t.name)}</td><td>${t.members}</td><td>${safeText(t.status)}</td><td>${t.status==="active"?`<button class="btn btn-ghost" data-tenant-status="suspended" data-tenant-id="${t.id}">إيقاف</button>`:`<button class="btn btn-primary" data-tenant-status="active" data-tenant-id="${t.id}">تفعيل</button>`}</td></tr>`).join("") || "<tr><td colspan='4'>لا توجد مكاتب بعد</td></tr>"}</tbody></table></div></section>`;
  }
  function render() {
    const q = document.getElementById("global-search").value || "";
    if(currentView==="platform") { renderPlatform().catch(err=>showError(err.message)); return; }
    UI.renderView(currentView, state, q);
    if(currentView==="settings") {
      const canManage=["owner","manager"].includes(currentRole);
      const membersCard=document.getElementById("members-card");
      if(membersCard) membersCard.classList.toggle("hidden",!canManage);
      if(canManage) loadMembers().catch(err=>showError(err.message||"تعذر تحميل الموظفين."));
    }
  }
  async function loadMembers() {
    const host=document.getElementById("members-list");
    if(!host) return;
    const data=await SdadAPI.members();
    host.innerHTML=`<table><thead><tr><th>الاسم</th><th>البريد</th><th>الصلاحية</th><th>الحالة</th></tr></thead><tbody>${data.members.map(m=>`<tr><td>${safeText(m.full_name)}</td><td>${safeText(m.email)}</td><td>${safeText(m.role)}</td><td>${safeText(m.status)}</td></tr>`).join("") || "<tr><td colspan='4'>لا يوجد موظفون آخرون في المكتب.</td></tr>"}</tbody></table>`;
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentView = btn.dataset.view;
      if (window.matchMedia("(max-width: 680px)").matches) {
        document.getElementById("sidebar").classList.add("collapsed");
      }
      render();
    });
  });

  document.getElementById("btn-toggle-sidebar").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
  });

  document.getElementById("global-search").addEventListener("input", render);
  document.getElementById("btn-print").addEventListener("click", () => window.print());
  document.getElementById("btn-theme").addEventListener("click", () => document.body.classList.toggle("dark"));

  const txModal = document.getElementById("tx-modal");
  document.getElementById("btn-open-tx").addEventListener("click", () => {
    populateSelects();
    document.getElementById("pay-date").value = localDate();
    document.getElementById("exp-date").value = localDate();
    txModal.classList.remove("hidden");
  });
  document.getElementById("btn-close-modal").addEventListener("click", () => txModal.classList.add("hidden"));
  document.getElementById("btn-cancel-modal").addEventListener("click", () => txModal.classList.add("hidden"));

  document.querySelectorAll("#tx-tabs .tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#tx-tabs .tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeTab = tab.dataset.tab;
      document.getElementById("fields-payment").classList.toggle("hidden", activeTab !== "payment");
      document.getElementById("fields-expense").classList.toggle("hidden", activeTab !== "expense");
      document.getElementById("fields-coverage").classList.toggle("hidden", activeTab !== "coverage");
    });
  });

  document.getElementById("tx-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    let payload;
    if (activeTab === "payment") {
      payload = { type:"payment", clientId:document.getElementById("pay-client-id").value, amount:document.getElementById("pay-amount").value, bankId:document.getElementById("pay-bank").value, date:document.getElementById("pay-date").value, note:document.getElementById("pay-note").value };
    } else if (activeTab === "expense") {
      payload = { type:"expense", category:document.getElementById("exp-category").value, amount:document.getElementById("exp-amount").value, desc:document.getElementById("exp-desc").value, bankId:document.getElementById("exp-bank").value, date:document.getElementById("exp-date").value, refunded:document.getElementById("exp-refunded").checked };
    } else {
      payload = { type:"coverage", person:document.getElementById("cov-person").value, clientId:document.getElementById("cov-client-id").value, total:document.getElementById("cov-total").value, paid:document.getElementById("cov-paid").value, note:document.getElementById("cov-note").value };
    }
    try {
      await SdadAPI.addTransaction(payload);
      await refreshFromServer();
      txModal.classList.add("hidden");
      document.getElementById("tx-form").reset();
    } catch (err) { showError(err.message || "تعذر حفظ العملية."); }
  });

  document.getElementById("view-container").addEventListener("submit",async(e)=>{
    if(e.target.id!=="member-form") return;
    e.preventDefault();
    try{await SdadAPI.addMember({email:document.getElementById("member-email").value.trim(),role:document.getElementById("member-role").value});e.target.reset();await loadMembers();}
    catch(err){showError(err.message||"تعذر إضافة الموظف.");}
  });

  document.getElementById("view-container").addEventListener("click", (e) => {
    const statusBtn=e.target.closest("[data-tenant-status]");
    if(statusBtn) {
      SdadAPI.setTenantStatus(statusBtn.dataset.tenantId,statusBtn.dataset.tenantStatus).then(renderPlatform).catch(err=>showError(err.message));
      return;
    }
    const resourceBtn=e.target.closest("[data-new-resource]");
    if(resourceBtn) {
      resourceType=resourceBtn.dataset.newResource;
      document.getElementById("resource-title").textContent=resourceType==="client"?"إضافة عميل جديد":resourceType==="bank"?"إضافة حساب بنكي":"إضافة سيارة";
      ["client","bank","car"].forEach(type=>document.getElementById("resource-"+type+"-fields").classList.toggle("hidden",type!==resourceType));
      populateSelects();
      resourceModal.classList.remove("hidden");
      return;
    }
    const clientBtn = e.target.closest("[data-client-360]");
    if (clientBtn) {
      UI.renderClient360(clientBtn.dataset.client360, state);
      return;
    }
    if (e.target.id === "btn-save-tenant") {
      SdadAPI.saveSettings({ name:document.getElementById("cfg-name").value || state.tenant.name, currency:document.getElementById("cfg-currency").value || state.tenant.currency })
        .then(refreshFromServer).catch((err) => showError(err.message || "تعذر حفظ إعدادات المكتب."));
    }
    if (e.target.id === "btn-export-json") {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "dammam-saas-backup.json";
      a.click();
      URL.revokeObjectURL(url);
    }

  });

  document.querySelectorAll("[data-auth-mode]").forEach((btn) => btn.addEventListener("click", () => setAuthMode(btn.dataset.authMode)));
  document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    authError.textContent = "";
    const email=document.getElementById("auth-email").value.trim();
    const password=document.getElementById("auth-password").value;
    try {
      if(authMode==="register") {
        await SdadAPI.register({ name:document.getElementById("auth-office").value.trim(), fullName:document.getElementById("auth-fullname").value.trim(), email, password });
      } else {
        await SdadAPI.login(email,password);
      }
      authScreen.classList.add("hidden");
      await refreshFromServer();
    } catch(err) { authError.textContent=err.message || "تعذر إتمام العملية."; }
  });
  document.getElementById("btn-new-office").addEventListener("click",async()=>{
    const name=window.prompt("اكتب اسم المكتب الجديد:");
    if(!name || !name.trim()) return;
    try{await SdadAPI.createOffice(name.trim());await refreshFromServer();}
    catch(err){showError(err.message||"تعذر إنشاء المكتب الجديد.");}
  });
  document.getElementById("office-switch").addEventListener("change",async(e)=>{
    try{await SdadAPI.switchOffice(e.target.value);await refreshFromServer();}
    catch(err){showError(err.message||"تعذر تبديل المكتب.");}
  });
  document.getElementById("btn-logout").addEventListener("click", async () => {
    try { await SdadAPI.logout(); } finally { authScreen.classList.remove("hidden"); setAuthMode("login"); }
  });

  document.getElementById("resource-close").addEventListener("click",()=>resourceModal.classList.add("hidden"));
  document.getElementById("resource-cancel").addEventListener("click",()=>resourceModal.classList.add("hidden"));
  resourceModal.addEventListener("click",(e)=>{if(e.target===resourceModal)resourceModal.classList.add("hidden");});
  document.getElementById("resource-form").addEventListener("submit",async(e)=>{
    e.preventDefault();
    let payload;
    if(resourceType==="client") payload={type:"client",name:document.getElementById("resource-client-name").value,phone:document.getElementById("resource-client-phone").value,bank:document.getElementById("resource-client-bank").value,contractAmount:document.getElementById("resource-client-contract").value,notes:document.getElementById("resource-client-notes").value};
    else if(resourceType==="bank") payload={type:"bank",name:document.getElementById("resource-bank-name").value,recordedBalance:document.getElementById("resource-bank-recorded").value,actualBalance:document.getElementById("resource-bank-actual").value};
    else payload={type:"car",clientId:document.getElementById("resource-car-client").value,paymentAmount:document.getElementById("resource-car-payment").value,diff1:document.getElementById("resource-car-diff1").value,diff2:document.getElementById("resource-car-diff2").value};
    try{await SdadAPI.createResource(payload);resourceModal.classList.add("hidden");e.target.reset();await refreshFromServer();}
    catch(err){showError(err.message||"تعذر إضافة السجل.");}
  });

  document.getElementById("btn-close-client-modal").addEventListener("click", () => {
    document.getElementById("client-modal").classList.add("hidden");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      txModal.classList.add("hidden");
      resourceModal.classList.add("hidden");
      document.getElementById("client-modal").classList.add("hidden");
    }
  });

  setAuthMode("login");
  bootstrap();
})();
