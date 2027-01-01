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
  let activeTab = "payment";

  function populateSelects() {
    const clientOpts = state.clients.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");
    const bankOpts = state.banks.map((b) => `<option value="${b.id}">${b.name}</option>`).join("");
    document.getElementById("pay-client-id").innerHTML = clientOpts;
    document.getElementById("cov-client-id").innerHTML = `<option value="">بدون ربط</option>` + clientOpts;
    document.getElementById("pay-bank").innerHTML = bankOpts;
    document.getElementById("exp-bank").innerHTML = bankOpts;
  }

  function render() {
    const q = document.getElementById("global-search").value || "";
    UI.renderView(currentView, state, q);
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

  document.getElementById("tx-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (activeTab === "payment") {
      Accounting.applyPayment(state, {
        clientId: document.getElementById("pay-client-id").value,
        amount: document.getElementById("pay-amount").value,
        bankId: document.getElementById("pay-bank").value,
        date: document.getElementById("pay-date").value,
        note: document.getElementById("pay-note").value
      });
    } else if (activeTab === "expense") {
      Accounting.applyExpense(state, {
        category: document.getElementById("exp-category").value,
        amount: document.getElementById("exp-amount").value,
        desc: document.getElementById("exp-desc").value,
        bankId: document.getElementById("exp-bank").value,
        date: document.getElementById("exp-date").value,
        refunded: document.getElementById("exp-refunded").checked
      });
    } else {
      Accounting.applyCoverage(state, {
        person: document.getElementById("cov-person").value,
        clientId: document.getElementById("cov-client-id").value,
        total: document.getElementById("cov-total").value,
        paid: document.getElementById("cov-paid").value,
        note: document.getElementById("cov-note").value
      });
    }
    Store.save(state);
    txModal.classList.add("hidden");
    render();
  });

  document.getElementById("view-container").addEventListener("click", (e) => {
    const clientBtn = e.target.closest("[data-client-360]");
    if (clientBtn) {
      UI.renderClient360(clientBtn.dataset.client360, state);
      return;
    }
    if (e.target.id === "btn-save-tenant") {
      state.tenant.name = document.getElementById("cfg-name").value || state.tenant.name;
      state.tenant.currency = document.getElementById("cfg-currency").value || state.tenant.currency;
      Store.save(state);
      render();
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
    if (e.target.id === "btn-reset-data" && window.confirm("سيتم استبدال البيانات المحلية الحالية بالبيانات الأولية. هل تريد المتابعة؟")) {
      state = Store.reset();
      render();
    }
  });

  document.getElementById("btn-close-client-modal").addEventListener("click", () => {
    document.getElementById("client-modal").classList.add("hidden");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      txModal.classList.add("hidden");
      document.getElementById("client-modal").classList.add("hidden");
    }
  });

  render();
})();
