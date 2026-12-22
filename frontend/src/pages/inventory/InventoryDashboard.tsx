import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Package,
  Boxes,
  AlertTriangle,
  Send,
  Truck,
  IndianRupee,
  RefreshCw,
  ArrowRight,
  Printer,
  Download,
  TrendingDown,
  TrendingUp,
  History,
  Landmark,
} from "lucide-react";
import { money, moneyCompact, fmtDate, escapeHtml, exportRowsToExcel, printFinanceDocument, safeApiError } from "../finance/financeFormat";

const COND_COLORS: Record<string, string> = {
  NEW: "#10b981",
  GOOD: "#3b82f6",
  FAIR: "#f59e0b",
  POOR: "#f97316",
  DAMAGED: "#ef4444",
};

const KpiCard: React.FC<{ title: string; value: string; sub?: string; icon: React.ReactNode; tint: string; to?: string }> = ({
  title, value, sub, icon, tint, to,
}) => {
  const inner = (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">{value}</p>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tint}`}>{icon}</div>
      </div>
      {sub && <p className="text-xs text-slate-500 mt-3">{sub}</p>}
    </div>
  );
  return to ? <Link to={to} className="block">{inner}</Link> : inner;
};

const InventoryDashboard: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/api/inventory/dashboard");
      setData(res.data.data);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load inventory dashboard"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handlePrint = async () => {
    if (!data) return;
    const esc = escapeHtml;
    const body = `
      <p style="font-size:10pt;margin-bottom:8px;">
        <strong>Total Assets:</strong> ${esc(data.totalAssets)} (${esc(money(data.totalAssetValue))}) &nbsp;|&nbsp;
        <strong>Stock SKUs:</strong> ${esc(data.totalStockItems)} (${esc(money(data.stockTotalValue))}) &nbsp;|&nbsp;
        <strong>Grand Valuation:</strong> ${esc(money(data.grandValuation))}
      </p>
      <p style="font-size:9.5pt;margin-bottom:10px;color:#334155;">
        Finance Purchase Spend (AY): <b>${esc(money(data.finance?.totalSpend))}</b> &nbsp;|&nbsp;
        Store Sales Income (AY): <b>${esc(money(data.finance?.storeSales))}</b>
      </p>
      <h3>Assets by Category</h3>
      <table><thead><tr><th>Category</th><th class="text-right">Count</th><th class="text-right">Value</th></tr></thead>
      <tbody>${(data.assetsByCategory || []).map((c: any) => `<tr><td>${esc(c.category)}</td><td class="text-right">${esc(c.count)}</td><td class="text-right">${esc(money(c.value))}</td></tr>`).join("")}</tbody></table>
      <h3 style="margin-top:12px;">Stock by Category</h3>
      <table><thead><tr><th>Category</th><th class="text-right">SKUs</th><th class="text-right">Total Qty</th><th class="text-right">Value</th></tr></thead>
      <tbody>${(data.stockByCategory || []).map((c: any) => `<tr><td>${esc(c.category)}</td><td class="text-right">${esc(c.count)}</td><td class="text-right">${esc(c.qty)}</td><td class="text-right">${esc(money(c.value))}</td></tr>`).join("")}</tbody></table>
      ${(data.lowStockList?.length || 0) > 0 ? `
        <h3 style="margin-top:12px;">Low Stock Reorder Alerts</h3>
        <table><thead><tr><th>Item</th><th>SKU</th><th class="text-right">Qty</th><th class="text-right">Min</th><th class="text-right">Cost/Unit</th></tr></thead>
        <tbody>${data.lowStockList.map((i: any) => `<tr><td>${esc(i.name)}</td><td>${esc(i.sku)}</td><td class="text-right">${esc(i.currentStock)}</td><td class="text-right">${esc(i.minimumStock)}</td><td class="text-right">${esc(money(i.costPrice))}</td></tr>`).join("")}</tbody></table>` : ""}
    `;
    await printFinanceDocument("Inventory & Asset Summary Report", body);
  };

  const handleExport = () => {
    if (!data) return;
    exportRowsToExcel(
      [
        ...(data.assetsByCategory || []).map((c: any) => ({ Section: "Assets", Category: c.category, Count: c.count, Qty: c.count, Value: c.value })),
        ...(data.stockByCategory || []).map((c: any) => ({ Section: "Stock", Category: c.category, Count: c.count, Qty: c.qty, Value: c.value })),
      ],
      "inventory-summary.xlsx",
      "Summary"
    );
    toast.success("Exported Excel summary");
  };

  if (loading && !data) {
    return (
      <div className="p-6 space-y-5">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Inventory & Asset Command Center</h1>
          <p className="text-sm text-slate-500 mt-1">Connected live with Finance — every valuation, purchase expense & store sale stays synced.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <button onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-700 hover:bg-emerald-100">
            <Download size={15} /> Excel
          </button>
          <button onClick={handlePrint} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800">
            <Printer size={15} /> Print Report
          </button>
          <Link to="/finance/modules?tab=inventory" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">
            <Landmark size={15} /> Finance View
          </Link>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard title="Grand Valuation" value={money(data?.grandValuation)} sub="Matches Finance valuation" icon={<IndianRupee size={20} className="text-indigo-600" />} tint="bg-indigo-50" to="/finance/modules?tab=inventory" />
        <KpiCard title="Fixed Assets" value={String(data?.totalAssets || 0)} sub={`Value: ${moneyCompact(data?.totalAssetValue)}`} icon={<Package size={20} className="text-blue-600" />} tint="bg-blue-50" to="/inventory/assets" />
        <KpiCard title="Stock SKUs" value={String(data?.totalStockItems || 0)} sub={`Qty ${data?.totalStockQty || 0} · ${moneyCompact(data?.stockTotalValue)}`} icon={<Boxes size={20} className="text-emerald-600" />} tint="bg-emerald-50" to="/inventory/stock" />
        <KpiCard title="Low Stock Alerts" value={String(data?.lowStockItems || 0)} sub={`Out of stock: ${data?.outOfStockCount || 0}`} icon={<AlertTriangle size={20} className={(data?.lowStockItems || 0) > 0 ? "text-rose-600" : "text-emerald-600"} />} tint={(data?.lowStockItems || 0) > 0 ? "bg-rose-50" : "bg-emerald-50"} to="/inventory/stock" />
        <KpiCard title="Issued Assets" value={String(data?.issuedAssets || 0)} sub={`Available: ${data?.availableAssets || 0}`} icon={<Send size={20} className="text-amber-600" />} tint="bg-amber-50" to="/inventory/issue" />
        <KpiCard title="Suppliers" value={String(data?.suppliersCount || 0)} sub="Active vendors" icon={<Truck size={20} className="text-purple-600" />} tint="bg-purple-50" to="/inventory/suppliers" />
      </div>

      {/* Finance Integration Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/finance/expense" className="bg-rose-50/70 border border-rose-200 rounded-xl p-4 flex items-center justify-between hover:shadow-sm transition">
          <div>
            <div className="text-xs font-semibold text-rose-700 flex items-center gap-1.5"><TrendingDown size={14} /> Asset Purchases (Posted to Finance)</div>
            <div className="text-xl font-bold text-rose-900 tabular-nums mt-1">{money(data?.finance?.assetSpend)}</div>
          </div>
          <ArrowRight size={16} className="text-rose-500" />
        </Link>
        <Link to="/finance/expense" className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-center justify-between hover:shadow-sm transition">
          <div>
            <div className="text-xs font-semibold text-amber-700 flex items-center gap-1.5"><TrendingDown size={14} /> Stock Purchases (Posted to Finance)</div>
            <div className="text-xl font-bold text-amber-900 tabular-nums mt-1">{money(data?.finance?.stockSpend)}</div>
          </div>
          <ArrowRight size={16} className="text-amber-500" />
        </Link>
        <Link to="/finance/income" className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex items-center justify-between hover:shadow-sm transition">
          <div>
            <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5"><TrendingUp size={14} /> Store Sales (Posted to Finance)</div>
            <div className="text-xl font-bold text-emerald-900 tabular-nums mt-1">{money(data?.finance?.storeSales)}</div>
          </div>
          <ArrowRight size={16} className="text-emerald-500" />
        </Link>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Asset Value by Category</h2>
          <p className="text-xs text-slate-500 mb-3">Capital value across school departments</p>
          {(data?.assetsByCategory?.length || 0) === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">No assets recorded yet.</div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.assetsByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <YAxis tickFormatter={(v) => moneyCompact(v)} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip formatter={(v: any) => money(v)} />
                  <Bar dataKey="value" name="Value" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Asset Condition Mix</h2>
          <p className="text-xs text-slate-500 mb-3">Track repairs and damaged equipment</p>
          {(data?.assetsByCondition?.length || 0) === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">No assets yet.</div>
          ) : (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.assetsByCondition} dataKey="count" nameKey="condition" innerRadius={42} outerRadius={72} paddingAngle={2}>
                    {data.assetsByCondition.map((c: any) => (
                      <Cell key={c.condition} fill={COND_COLORS[c.condition] || "#64748b"} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex flex-wrap gap-3 justify-center mt-2">
            {(data?.assetsByCondition || []).map((c: any) => (
              <span key={c.condition} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: COND_COLORS[c.condition] || "#64748b" }} />
                {c.condition}: <b>{c.count}</b>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><History size={15} className="text-indigo-600" /> Recent Stock Movements</h3>
            <Link to="/inventory/transactions" className="text-xs font-semibold text-indigo-600">View All →</Link>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Item</th>
                <th className="text-left px-4 py-2.5">Type</th>
                <th className="text-right px-4 py-2.5">Qty</th>
                <th className="text-right px-4 py-2.5">Est. Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.recentTransactions?.length || 0) === 0 ? (
                <tr><td colSpan={4} className="text-center py-6 text-slate-400">No stock movements yet</td></tr>
              ) : (
                data.recentTransactions.map((t: any) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5"><div className="font-medium text-slate-900">{t.itemName}</div><div className="text-[11px] text-slate-400">{fmtDate(t.date)}</div></td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${t.type === "IN" ? "bg-emerald-50 text-emerald-700" : t.type === "OUT" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{t.type}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{t.quantity}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(t.estimatedValue)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Send size={15} className="text-amber-600" /> Recent Asset Issues</h3>
            <Link to="/inventory/issue" className="text-xs font-semibold text-indigo-600">Manage Issues →</Link>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Asset</th>
                <th className="text-left px-4 py-2.5">Issued To</th>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-center px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.recentIssues?.length || 0) === 0 ? (
                <tr><td colSpan={4} className="text-center py-6 text-slate-400">No asset issues yet</td></tr>
              ) : (
                data.recentIssues.map((i: any) => (
                  <tr key={i.id}>
                    <td className="px-4 py-2.5"><div className="font-medium text-slate-900">{i.itemName}</div><div className="text-[11px] font-mono text-slate-400">{i.assetCode}</div></td>
                    <td className="px-4 py-2.5 text-slate-700">{i.issuedTo} <span className="text-[11px] text-slate-400">({i.issuedToType})</span></td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{fmtDate(i.issueDate)}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${i.status === "ISSUED" ? "bg-amber-50 text-amber-700" : i.status === "RETURNED" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{i.status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Low Stock Reorder List */}
      {(data?.lowStockList?.length || 0) > 0 && (
        <div className="bg-white rounded-2xl border border-rose-200 shadow-sm overflow-x-auto">
          <div className="px-5 py-3.5 bg-rose-50/70 border-b border-rose-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-rose-900 flex items-center gap-1.5"><AlertTriangle size={15} /> Low Stock Reorder Alerts</h3>
            <Link to="/inventory/transactions" className="text-xs font-semibold text-rose-700">Record Restock Purchase →</Link>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Item</th>
                <th className="text-left px-4 py-2.5">SKU</th>
                <th className="text-left px-4 py-2.5">Supplier</th>
                <th className="text-right px-4 py-2.5">Current</th>
                <th className="text-right px-4 py-2.5">Minimum</th>
                <th className="text-right px-4 py-2.5">Cost/Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.lowStockList.map((i: any) => (
                <tr key={i.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{i.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{i.sku}</td>
                  <td className="px-4 py-2.5 text-slate-600">{i.supplier || "—"}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-rose-600 tabular-nums">{i.currentStock} {i.unit}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{i.minimumStock}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{money(i.costPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default InventoryDashboard;
