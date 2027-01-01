const STORAGE_KEY = "dammam_saas_v2";

const SEED_DATA = {
  tenant: {
    name: "مكتب الدمام",
    logoText: "د",
    currency: "ر.س",
    plan: "باقة الأعمال (SaaS)"
  },
  banks: [
    { id: "bank-rajhi", name: "الراجحي", recordedBalance: 165000, actualBalance: 165000 },
    { id: "bank-ahli", name: "الأهلي", recordedBalance: 54261, actualBalance: 54261 },
    { id: "bank-cash", name: "الكاش / الخزنة", recordedBalance: 40000, actualBalance: 39927 }
  ],
  clients: [
    { id: "c-1", name: "عبد الرحمن الرشيدي", bank: "الراجحي", contractAmount: 217250, paidAmount: 217250, status: "خالص" },
    { id: "c-2", name: "سعيد مفرح الزهراني", bank: "الراجحي", contractAmount: 694300, paidAmount: 520000, status: "معلق" },
    { id: "c-3", name: "سوسان قدري اليامي", bank: "الأهلي", contractAmount: 850500, paidAmount: 600000, status: "معلق" },
    { id: "c-4", name: "طارق الزهراني", bank: "الراجحي", contractAmount: 198350, paidAmount: 198350, status: "خالص" }
  ],
  payments: [
    { id: "p-1", clientId: "c-1", amount: 217250, bankId: "bank-rajhi", date: "2026-07-28", note: "سداد كامل" },
    { id: "p-2", clientId: "c-2", amount: 520000, bankId: "bank-rajhi", date: "2026-11-20", note: "دفعة أولى" },
    { id: "p-3", clientId: "c-3", amount: 600000, bankId: "bank-ahli", date: "2026-12-23", note: "دفعة أولى" },
    { id: "p-4", clientId: "c-4", amount: 198350, bankId: "bank-rajhi", date: "2026-11-24", note: "سداد كامل" }
  ],
  expenses: [
    { id: "e-1", date: "2026-08-06", category: "أخرى", amount: 2150, desc: "ثلاجة مياه + مكيف + تركيب", refunded: true, bankId: "bank-cash" },
    { id: "e-2", date: "2026-08-09", category: "إيجار", amount: 12500, desc: "إيجار مكتب", refunded: false, bankId: "bank-rajhi" },
    { id: "e-3", date: "2026-11-30", category: "رواتب", amount: 5950, desc: "رواتب + سكن + عامل", refunded: false, bankId: "bank-cash" }
  ],
  cars: [
    { id: "car-1", clientId: "c-1", paymentAmount: 217250, diff1: 1500, diff2: 0, netLoss: 1500 },
    { id: "car-2", clientId: "c-2", paymentAmount: 694300, diff1: 7000, diff2: 0, netLoss: 7000 }
  ],
  coverages: [
    { id: "cov-1", person: "محمد صلاح", clientId: "c-4", total: 13877, paid: 10000, note: "تغطية عبد الله الحارثي" },
    { id: "cov-2", person: "محمد صبري", clientId: null, total: 4000, paid: 0, note: "فايدة عبد العزيز الخليفة" }
  ]
};
