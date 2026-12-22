import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Save, Landmark, FileText } from "lucide-react";
import { money, safeApiError } from "./financeFormat";

const FinanceSettingsPage: React.FC = () => {
  const [form, setForm] = useState({
    incomeVoucherPrefix: "INC",
    expenseVoucherPrefix: "EXP",
    openingCashBalance: 0,
    openingBankBalance: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await axios.get("/api/finance/settings");
        const d = res.data.data || {};
        setForm({
          incomeVoucherPrefix: d.incomeVoucherPrefix || "INC",
          expenseVoucherPrefix: d.expenseVoucherPrefix || "EXP",
          openingCashBalance: Number(d.openingCashBalance) || 0,
          openingBankBalance: Number(d.openingBankBalance) || 0,
        });
      } catch (err: any) {
        toast.error(safeApiError(err, "Failed to load finance settings"));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await axios.put("/api/finance/settings", {
        incomeVoucherPrefix: form.incomeVoucherPrefix.trim().toUpperCase() || "INC",
        expenseVoucherPrefix: form.expenseVoucherPrefix.trim().toUpperCase() || "EXP",
        openingCashBalance: Math.max(0, Number(form.openingCashBalance) || 0),
        openingBankBalance: Math.max(0, Number(form.openingBankBalance) || 0),
      });
      toast.success("Finance settings saved");
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to save settings"));
    } finally {
      setSaving(false);
    }
  };

  const totalOpening = (Number(form.openingCashBalance) || 0) + (Number(form.openingBankBalance) || 0);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Finance Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Configure opening cash & bank balances and voucher numbering prefixes.</p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-400">Loading settings…</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-800 font-bold">
              <Landmark size={18} className="text-sky-600" /> Opening Liquidity Balances
            </div>
            <p className="text-xs text-slate-500">
              Used as the starting point for Cash Book, Bank Book, General Ledger, and ERP Command Center liquidity.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Cash in Hand (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.openingCashBalance}
                  onChange={(e) => setForm({ ...form, openingCashBalance: parseFloat(e.target.value) || 0 })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Opening Bank Balance (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.openingBankBalance}
                  onChange={(e) => setForm({ ...form, openingBankBalance: parseFloat(e.target.value) || 0 })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center justify-between">
              <span className="font-medium">Total Opening Balance</span>
              <span className="text-sm font-bold tabular-nums">{money(totalOpening)}</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-800 font-bold">
              <FileText size={18} className="text-indigo-600" /> Voucher Number Prefixes
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Income Voucher Prefix</label>
                <input
                  type="text"
                  maxLength={10}
                  value={form.incomeVoucherPrefix}
                  onChange={(e) => setForm({ ...form, incomeVoucherPrefix: e.target.value.toUpperCase() })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1">Example: {form.incomeVoucherPrefix || "INC"}-00001</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Expense Voucher Prefix</label>
                <input
                  type="text"
                  maxLength={10}
                  value={form.expenseVoucherPrefix}
                  onChange={(e) => setForm({ ...form, expenseVoucherPrefix: e.target.value.toUpperCase() })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1">Example: {form.expenseVoucherPrefix || "EXP"}-00001</p>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              <Save size={16} /> {saving ? "Saving…" : "Save Settings"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default FinanceSettingsPage;
