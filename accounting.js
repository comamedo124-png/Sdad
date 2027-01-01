const Accounting = (() => {
  function summarize(state) {
    const payments = state.payments || [];
    const expenses = state.expenses || [];
    const cars = state.cars || [];
    const coverages = state.coverages || [];
    const clients = state.clients || [];
    const banks = state.banks || [];

    const totalPayments = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const activeExpenses = expenses
      .filter((e) => !e.refunded)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const refundedExpenses = expenses
      .filter((e) => e.refunded)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const carLosses = cars.reduce((sum, c) => sum + Number(c.netLoss || 0), 0);
    const coverageRemaining = coverages.reduce(
      (sum, c) => sum + Math.max(0, Number(c.total || 0) - Number(c.paid || 0)),
      0
    );

    const pendingClientsAmount = clients.reduce(
      (sum, cl) => sum + Math.max(0, Number(cl.contractAmount || 0) - Number(cl.paidAmount || 0)),
      0
    );

    const recordedBankTotal = banks.reduce((sum, b) => sum + Number(b.recordedBalance || 0), 0);
    const actualBankTotal = banks.reduce((sum, b) => sum + Number(b.actualBalance || 0), 0);
    const bankDiff = actualBankTotal - recordedBankTotal;

    const netIncome = totalPayments - activeExpenses - carLosses;

    return {
      totalPayments,
      activeExpenses,
      refundedExpenses,
      carLosses,
      coverageRemaining,
      pendingClientsAmount,
      recordedBankTotal,
      actualBankTotal,
      bankDiff,
      netIncome
    };
  }

  function applyPayment(state, { clientId, amount, bankId, date, note }) {
    const val = Number(amount);
    if (!clientId || !Number.isFinite(val) || val <= 0) return state;

    state.payments.push({
      id: "p-" + Date.now(),
      clientId,
      amount: val,
      bankId,
      date: date || new Date().toISOString().slice(0, 10),
      note: note || ""
    });

    const client = state.clients.find((c) => c.id === clientId);
    if (client) {
      client.paidAmount = Number(client.paidAmount || 0) + val;
      if (client.paidAmount >= Number(client.contractAmount || 0)) {
        client.status = "خالص";
      }
    }

    const bank = state.banks.find((b) => b.id === bankId);
    if (bank) {
      bank.recordedBalance = Number(bank.recordedBalance || 0) + val;
    }
    return state;
  }

  function applyExpense(state, { category, amount, desc, bankId, date, refunded }) {
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) return state;

    state.expenses.push({
      id: "e-" + Date.now(),
      category: category || "أخرى",
      amount: val,
      desc: desc || "",
      bankId,
      date: date || new Date().toISOString().slice(0, 10),
      refunded: Boolean(refunded)
    });

    if (!refunded) {
      const bank = state.banks.find((b) => b.id === bankId);
      if (bank) {
        bank.recordedBalance = Number(bank.recordedBalance || 0) - val;
      }
    }
    return state;
  }

  function applyCoverage(state, { person, clientId, total, paid, note }) {
    const t = Number(total);
    const p = Number(paid || 0);
    if (!person || !Number.isFinite(t) || t <= 0) return state;

    state.coverages.push({
      id: "cov-" + Date.now(),
      person,
      clientId: clientId || null,
      total: t,
      paid: Math.max(0, p),
      note: note || ""
    });
    return state;
  }

  return { summarize, applyPayment, applyExpense, applyCoverage };
})();
