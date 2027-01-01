const UI = (() => {
  function fmt(num, currency = "ر.س") {
    return Number(num || 0).toLocaleString("ar-EG", { maximumFractionDigits: 2 }) + " " + currency;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderBrand(state) {
    document.getElementById("brand-name").textContent = state.tenant.name;
    document.getElementById("brand-logo").textContent = state.tenant.logoText || "د";
    document.getElementById("brand-plan").textContent = state.tenant.plan;
  }

  function renderView(view, state, searchQuery = "") {
    renderBrand(state);
    const container = document.getElementById("view-container");
    const q = searchQuery.trim().toLowerCase();
    const cur = state.tenant.currency || "ر.س";
    const s = Accounting.summarize(state);

    if (view === "dashboard") {
      container.innerHTML = `
        <section class="kpi-grid">
          <div class="card"><div class="kpi-label">إجمالي السدادات</div><div class="kpi-value pos">${fmt(s.totalPayments, cur)}</div></div>
          <div class="card"><div class="kpi-label">المصروفات الفعلية</div><div class="kpi-value neg">${fmt(s.activeExpenses, cur)}</div></div>
          <div class="card"><div class="kpi-label">خسارة السيارات</div><div class="kpi-value neg">${fmt(s.carLosses, cur)}</div></div>
          <div class="card"><div class="kpi-label">التغطيات المتبقية</div><div class="kpi-value">${fmt(s.coverageRemaining, cur)}</div></div>
          <div class="card"><div class="kpi-label">مبالغ العملاء المعلقة</div><div class="kpi-value">${fmt(s.pendingClientsAmount, cur)}</div></div>
          <div class="card"><div class="kpi-label">صافي الدخل التقديري</div><div class="kpi-value ${s.netIncome >= 0 ? "pos" : "neg"}">${fmt(s.netIncome, cur)}</div></div>
        </section>
        <section class="card">
          <h3>تسوية أرصدة البنوك</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>الحساب</th><th>الرصيد المسجل</th><th>الرصيد الفعلي</th><th>الفرق</th></tr></thead>
              <tbody>
                ${state.banks.map((b) => {
                  const diff = Number(b.actualBalance || 0) - Number(b.recordedBalance || 0);
                  return `<tr>
                    <td>${esc(b.name)}</td>
                    <td>${fmt(b.recordedBalance, cur)}</td>
                    <td>${fmt(b.actualBalance, cur)}</td>
                    <td class="${diff < 0 ? "neg" : "pos"}">${fmt(diff, cur)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
      return;
    }

    if (view === "clients") {
      const filtered = state.clients.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.bank || "").toLowerCase().includes(q));
      container.innerHTML = `
        <section class="card">
          <div class="section-heading"><h3>العملاء والصفقات (360°)</h3><button class="btn btn-primary" data-new-resource="client">+ إضافة عميل</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>العميل</th><th>البنك</th><th>العقد</th><th>المسدد</th><th>المتبقي</th><th>الحالة</th></tr></thead>
              <tbody>
                ${filtered.map((c) => {
                  const rem = Math.max(0, Number(c.contractAmount || 0) - Number(c.paidAmount || 0));
                  return `<tr>
                    <td><button class="link-btn" data-client-360="${esc(c.id)}">${esc(c.name)}</button></td>
                    <td>${esc(c.bank)}</td>
                    <td>${fmt(c.contractAmount, cur)}</td>
                    <td>${fmt(c.paidAmount, cur)}</td>
                    <td>${fmt(rem, cur)}</td>
                    <td>${esc(c.status)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
      return;
    }

    if (view === "expenses") {
      const filtered = state.expenses.filter((e) => !q || e.desc.toLowerCase().includes(q) || e.category.toLowerCase().includes(q));
      container.innerHTML = `
        <section class="card">
          <h3>المصروفات (المعاد: ${fmt(s.refundedExpenses, cur)})</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>التاريخ</th><th>التصنيف</th><th>البيان</th><th>المبلغ</th><th>الحالة</th></tr></thead>
              <tbody>
                ${filtered.map((e) => `<tr>
                  <td>${esc(e.date)}</td>
                  <td>${esc(e.category)}</td>
                  <td>${esc(e.desc)}</td>
                  <td>${fmt(e.amount, cur)}</td>
                  <td>${e.refunded ? "معاد (مستبعد)" : "فعلي"}</td>
                </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
      return;
    }

    if (view === "cars") {
      container.innerHTML = `
        <section class="card">
          <div class="section-heading"><h3>السيارات وفروق البيع</h3><button class="btn btn-primary" data-new-resource="car">+ إضافة سيارة</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>العميل</th><th>مبلغ السداد</th><th>فرق 1</th><th>فرق 2</th><th>صافي الخسارة</th></tr></thead>
              <tbody>
                ${state.cars.map((car) => {
                  const cl = state.clients.find((c) => c.id === car.clientId);
                  return `<tr>
                    <td>${esc(cl ? cl.name : "غير مرتبط")}</td>
                    <td>${fmt(car.paymentAmount, cur)}</td>
                    <td>${fmt(car.diff1, cur)}</td>
                    <td>${fmt(car.diff2, cur)}</td>
                    <td class="neg">${fmt(car.netLoss, cur)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
      return;
    }

    if (view === "coverages") {
      container.innerHTML = `
        <section class="card">
          <h3>التغطيات والعُهد</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>الشخص</th><th>الإجمالي</th><th>الواصل</th><th>الباقي</th><th>ملاحظة</th></tr></thead>
              <tbody>
                ${state.coverages.map((cov) => {
                  const rem = Math.max(0, Number(cov.total || 0) - Number(cov.paid || 0));
                  return `<tr>
                    <td>${esc(cov.person)}</td>
                    <td>${fmt(cov.total, cur)}</td>
                    <td>${fmt(cov.paid, cur)}</td>
                    <td class="neg">${fmt(rem, cur)}</td>
                    <td>${esc(cov.note)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
      return;
    }

    if (view === "banks") {
      container.innerHTML = `
        <section class="card">
          <div class="section-heading"><h3>أرصدة البنوك والتسوية</h3><button class="btn btn-primary" data-new-resource="bank">+ إضافة حساب</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>الحساب</th><th>الرصيد المسجل</th><th>الرصيد الفعلي</th><th>الفرق</th></tr></thead>
              <tbody>
                ${state.banks.map((b) => {
                  const diff = Number(b.actualBalance || 0) - Number(b.recordedBalance || 0);
                  return `<tr>
                    <td>${esc(b.name)}</td>
                    <td>${fmt(b.recordedBalance, cur)}</td>
                    <td>${fmt(b.actualBalance, cur)}</td>
                    <td class="${diff < 0 ? "neg" : "pos"}">${fmt(diff, cur)}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </section>
      `;
      return;
    }

    container.innerHTML = `
      <section class="grid-2">
        <div class="card">
          <h3>الهوية التجارية (White-Label)</h3>
          <label>اسم المكتب <input id="cfg-name" value="${esc(state.tenant.name)}" /></label>
          <label>العملة <input id="cfg-currency" value="${esc(state.tenant.currency)}" /></label>
          <br />
          <button class="btn btn-primary" id="btn-save-tenant">حفظ الهوية</button>
        </div>
        <div class="card">
          <h3>النسخ الاحتياطي وإعادة الضبط</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" id="btn-export-json">تصدير JSON</button>
            <span class="muted">البيانات محفوظة على الخادم، وإعادة الضبط تتطلب إجراءً إداريًا منفصلًا.</span>
          </div>
        </div>
      </section>
      <section class="card" id="members-card">
        <div class="section-heading"><h3>الموظفون وصلاحياتهم</h3></div>
        <form id="member-form" class="member-form">
          <label>بريد الموظف<input id="member-email" type="email" required placeholder="employee@example.com" /></label>
          <label>الصلاحية<select id="member-role"><option value="accountant">محاسب</option><option value="staff">موظف</option><option value="viewer">مشاهدة فقط</option><option value="manager">مدير مكتب</option></select></label>
          <button class="btn btn-primary" type="submit">إضافة إلى المكتب</button>
        </form>
        <div id="members-list" class="table-wrap"><p class="muted">جارٍ تحميل الموظفين...</p></div>
      </section>
    `;
  }

  function renderClient360(clientId, state) {
    const client = state.clients.find((c) => c.id === clientId);
    if (!client) return;
    const cur = state.tenant.currency || "ر.س";
    const pays = state.payments.filter((p) => p.clientId === clientId);
    const covs = state.coverages.filter((cv) => cv.clientId === clientId);

    document.getElementById("client-360-title").textContent = "ملف العميل: " + client.name;
    document.getElementById("client-360-body").innerHTML = `
      <p><strong>البنك:</strong> ${esc(client.bank)} | <strong>الحالة:</strong> ${esc(client.status)}</p>
      <p><strong>قيمة العقد:</strong> ${fmt(client.contractAmount, cur)} | <strong>المسدد:</strong> ${fmt(client.paidAmount, cur)}</p>
      <h4>سجل السدادات</h4>
      <ul>${pays.map((p) => `<li>${esc(p.date)} — ${fmt(p.amount, cur)} (${esc(p.note)})</li>`).join("") || "<li>لا توجد دفعات</li>"}</ul>
      <h4>التغطيات المرتبطة</h4>
      <ul>${covs.map((cv) => `<li>${esc(cv.person)} — إجمالي ${fmt(cv.total, cur)} / واصل ${fmt(cv.paid, cur)}</li>`).join("") || "<li>لا توجد تغطيات</li>"}</ul>
    `;
    document.getElementById("client-modal").classList.remove("hidden");
  }

  return { renderView, renderClient360 };
})();
