import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Plus, X, Search, Printer, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { money, fmtDate, escapeHtml, MODES, exportRowsToExcel, printFinanceDocument, safeApiError } from "../finance/financeFormat";

const StockTransactionsPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    stockItemId: "",
    type: "IN",
    quantity: "",
    unitCost: "",
    saleAmount: "",
    supplier: "",
    billNo: "",
    referenceNo: "",
    reason: "",
    date: new Date().toISOString().slice(0, 10),
    postToFinance: true,
    paymentMode: "CASH",
  });

  const loadMeta = async () => {
    const [st, sp] = await Promise.allSettled([
      axios.get("/api/inventory/stock", { params: { limit: 200 } }),
      axios.get("/api/inventory/suppliers"),
    ]);
    if (st.status === "fulfilled") setItems(st.value.data.data?.items || []);
    if (sp.status === "fulfilled") setSuppliers(sp.value.data.data || []);
  };

  const load = async (p = page) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/inventory/stock/transactions", {
        params: {
          page: p,
          limit: 30,
          ...(typeFilter ? { type: typeFilter } : {}),
          ...(fromDate ? { fromDate } : {}),
          ...(toDate ? { toDate } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      });
      setData(res.data.data);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load stock transactions"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadMeta(); }, []);
  useEffect(() => { load(page); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [page, typeFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.stockItemId || !form.quantity) return toast.error("Item and quantity are required");
    try {
      setSubmitting(true);
      const res = await axios.post("/api/inventory/stock/transaction", {
        ...form,
        quantity: parseInt(form.quantity, 10),
        unitCost: form.unitCost ? parseFloat(form.unitCost) : undefined,
        saleAmount: form.saleAmount ? parseFloat(form.saleAmount) : undefined,
      });
      const voucher = res.data.data?.financeVoucherNo;
      toast.success(voucher ? `Recorded & posted to Finance (${voucher})` : "Stock transaction recorded");
      setOpen(false);
      setForm({ ...form, quantity: "", unitCost: "", saleAmount: "", billNo: "", referenceNo: "", reason: "" });
      load(1);
      setPage(1);
      loadMeta();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to record transaction"));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = async () => {
    const rows = data?.items || [];
    const esc = escapeHtml;
    const html = `
      <p style="font-size:10pt;margin-bottom:8px;">Total IN: <b>${esc(data?.totalInQty || 0)}</b> | Total OUT: <b>${esc(data?.totalOutQty || 0)}</b> | Est. Purchase Value: <b>${esc(money(data?.totalInValue))}</b></p>
      <table><thead><tr><th>Date</th><th>Item</th><th>SKU</th><th>Type</th><th class="text-right">Qty</th><th class="text-right">Prev → New</th><th>Reason</th><th class="text-right">Est. Value</th></tr></thead>
      <tbody>${rows.map((r: any) => `<tr><td>${esc(fmtDate(r.date))}</td><td>${esc(r.itemName)}</td><td>${esc(r.sku)}</td><td>${esc(r.type)}</td><td class="text-right">${esc(r.quantity)}</td><td class="text-right">${esc(r.previousStock)} → ${esc(r.newStock)}</td><td>${esc(r.reason || "—")}</td><td class="text-right">${esc(money(r.estimatedValue))}</td></tr>`).join("")}</tbody></table>`;
    await printFinanceDocument("Stock Movement Ledger", html, { orientation: "landscape" });
  };

  const handleExport = () => {
    exportRowsToExcel(
      (data?.items || []).map((r: any) => ({
        Date: fmtDate(r.date),
        Item: r.itemName,
        SKU: r.sku,
        Type: r.type,
        Qty: r.quantity,
        PreviousStock: r.previousStock,
        NewStock: r.newStock,
        Reason: r.reason || "",
        Reference: r.referenceNo || "",
        EstValue: r.estimatedValue,
      })),
      "stock-transactions.xlsx",
      "Stock Ledger"
    );
  };

  const selectedItem = items.find((i) => i.id === form.stockItemId);

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Stock Movements & Purchase Ledger</h1>
          <p className="text-sm text-slate-500">Record stock purchases (IN → Finance Expense), sales (OUT → Finance Income), or adjustments.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-medium"><Download size={15} /> Excel</button>
          <button onClick={handlePrint} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium"><Printer size={15} /> Print</button>
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"><Plus size={16} /> Record Movement</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4"><div className="text-xs font-semibold text-emerald-700">Total Stock IN Qty</div><div className="text-xl font-bold text-emerald-900 mt-1 tabular-nums">{data?.totalInQty || 0}</div></div>
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4"><div className="text-xs font-semibold text-rose-700">Total Stock OUT Qty</div><div className="text-xl font-bold text-rose-900 mt-1 tabular-nums">{data?.totalOutQty || 0}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-4"><div className="text-xs font-semibold text-slate-500">Est. Purchase Value (IN)</div><div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{money(data?.totalInValue)}</div></div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[190px]">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(1)} placeholder="Item, SKU, ref, reason…" className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Type</label>
          <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            <option value="">All</option>
            <option value="IN">Stock IN</option>
            <option value="OUT">Stock OUT</option>
            <option value="ADJUSTMENT">Adjustment</option>
          </select>
        </div>
        <div><label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" /></div>
        <div><label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" /></div>
        <button onClick={() => { setPage(1); load(1); }} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium">Filter</button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Item</th>
              <th className="text-left px-4 py-3">Type</th>
              <th className="text-right px-4 py-3">Qty</th>
              <th className="text-right px-4 py-3">Prev → New</th>
              <th className="text-left px-4 py-3">Reason / Ref</th>
              <th className="text-right px-4 py-3">Est. Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading…</td></tr>
            ) : (data?.items?.length || 0) === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">No stock movements recorded yet.</td></tr>
            ) : (
              data.items.map((r: any) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="px-4 py-3"><div className="font-medium text-slate-900">{r.itemName}</div><div className="text-[11px] font-mono text-slate-400">{r.sku}</div></td>
                  <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.type === "IN" ? "bg-emerald-50 text-emerald-700" : r.type === "OUT" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{r.type}</span></td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.quantity} {r.unit}</td>
                  <td className="px-4 py-3 text-right text-slate-500 tabular-nums">{r.previousStock} → <b>{r.newStock}</b></td>
                  <td className="px-4 py-3 text-slate-600"><div>{r.reason || "—"}</div>{r.referenceNo && <div className="text-[11px] text-slate-400">Ref: {r.referenceNo}</div>}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(r.estimatedValue)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>Page {page} of {data?.totalPages || 1}</span>
        <div className="flex gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="p-2 border border-slate-200 rounded-lg bg-white disabled:opacity-40"><ChevronLeft size={16} /></button>
          <button disabled={page >= (data?.totalPages || 1)} onClick={() => setPage((p) => p + 1)} className="p-2 border border-slate-200 rounded-lg bg-white disabled:opacity-40"><ChevronRight size={16} /></button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Record Stock Movement</h2>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <select value={form.stockItemId} onChange={(e) => {
                const it = items.find((x) => x.id === e.target.value);
                setForm({ ...form, stockItemId: e.target.value, unitCost: it?.costPrice ? String(it.costPrice) : "", supplier: it?.supplier || "" });
              }} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required>
                <option value="">Select Stock Item</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.sku}) — Qty: {i.currentStock}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
                  <option value="IN">Stock IN (Purchase/Add)</option>
                  <option value="OUT">Stock OUT (Issue/Sale)</option>
                  <option value="ADJUSTMENT">Adjustment (Set Exact Qty)</option>
                </select>
                <input type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="Quantity" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                {form.type === "IN" ? (
                  <input type="number" min="0" step="0.01" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} placeholder="Unit Cost (₹)" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                ) : form.type === "OUT" ? (
                  <input type="number" min="0" step="0.01" value={form.saleAmount} onChange={(e) => setForm({ ...form, saleAmount: e.target.value })} placeholder="Sale Amount (₹, optional)" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                ) : <div />}
              </div>
              {form.type === "IN" && (
                <div className="grid grid-cols-2 gap-3">
                  <input list="inv-suppliers" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} placeholder="Supplier / Vendor" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                  <datalist id="inv-suppliers">{suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist>
                  <input value={form.billNo} onChange={(e) => setForm({ ...form, billNo: e.target.value })} placeholder="Bill / Invoice No" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                </div>
              )}
              <input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Reason / Notes" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" />

              {form.type !== "ADJUSTMENT" && (
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-indigo-900 cursor-pointer">
                    <input type="checkbox" checked={form.postToFinance} onChange={(e) => setForm({ ...form, postToFinance: e.target.checked })} />
                    {form.type === "IN" ? "Auto-post purchase expense to Finance Ledger" : "Auto-post sale income to Finance Ledger (if sale amount > 0)"}
                  </label>
                  {form.postToFinance && (
                    <div className="flex items-center justify-between gap-3">
                      <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })} className="border border-indigo-200 bg-white rounded-lg px-2.5 py-1.5 text-xs">
                        {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                      {form.type === "IN" && form.quantity && (form.unitCost || selectedItem?.costPrice) && (
                        <span className="text-xs font-bold text-indigo-900">
                          Total: {money(parseInt(form.quantity, 10) * (parseFloat(form.unitCost) || selectedItem?.costPrice || 0))}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm rounded-lg bg-slate-900 text-white font-semibold disabled:opacity-50">{submitting ? "Saving…" : "Save Movement"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockTransactionsPage;
