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
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Landmark,
  Clock,
  AlertTriangle,
  Bus,
  BedDouble,
  Library,
  Users,
  GraduationCap,
  CreditCard,
  Package,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  BookOpen,
  FileBarChart2,
  Settings,
  Layers,
  ListChecks,
} from "lucide-react";
import { money, moneyCompact, fmtDate, SOURCE_META, safeApiError } from "./financeFormat";

const DashboardTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 text-white rounded-lg px-3 py-2 text-xs shadow-lg border border-slate-700">
      {label && <div className="font-semibold mb-1 text-slate-200">{label}</div>}
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-mono font-semibold">{money(p.value)}</span>
        </div>
      ))}
    </div>
  );
};

const KpiCard: React.FC<{
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  accent: string;
  to?: string;
}> = ({ title, value, subtitle, icon, accent, to }) => {
  const inner = (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">{value}</p>
        </div>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>{icon}</div>
      </div>
      {subtitle && <p className="text-xs text-slate-500 mt-3">{subtitle}</p>}
    </div>
  );
  return to ? <Link to={to} className="block">{inner}</Link> : inner;
};

const ModuleTile: React.FC<{
  title: string;
  icon: React.ReactNode;
  primary: string;
  primaryLabel: string;
  secondary: string;
  to: string;
  tint: string;
}> = ({ title, icon, primary, primaryLabel, secondary, to, tint }) => (
  <Link
    to={to}
    className="group bg-white rounded-xl border border-slate-200/80 p-4 hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between"
  >
    <div className="flex items-center justify-between mb-3">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${tint}`}>{icon}</div>
      <ArrowRight size={15} className="text-slate-300 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition" />
    </div>
    <div>
      <div className="text-xs font-semibold text-slate-500">{title}</div>
      <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{primary}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{primaryLabel}</div>
      <div className="text-[11px] font-medium text-slate-600 mt-2 pt-2 border-t border-slate-100">{secondary}</div>
    </div>
  </Link>
);

const FinanceDashboard: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async (forceRefresh = false) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/finance/reports/dashboard", {
        params: forceRefresh ? { refresh: "true" } : undefined,
      });
      setData(res.data.data);
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to load finance command center"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return (
      <div className="p-6 space-y-6">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 h-80 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          <div className="h-80 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  const m = data?.modulesStrip || {};
  const incomePie = (data?.incomeSources || []).filter((s: any) => s.amount > 0);
  const expensePie = (data?.expenseSources || []).filter((s: any) => s.amount > 0);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">ERP Finance Command Center</h1>
            {data?.academicYearName && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                AY {data.academicYearName}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Live unified view of every rupee across Fees, Payroll, Transport, Hostel, Library, Payment Gateway, Subscriptions & Inventory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => load(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <Link
            to="/finance/income"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
          >
            + Income
          </Link>
          <Link
            to="/finance/expense"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-sm font-medium hover:bg-rose-700"
          >
            + Expense
          </Link>
          <Link
            to="/finance/ledger"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
          >
            <BookOpen size={15} /> All Transactions
          </Link>
        </div>
      </div>

      {/* Actionable Alerts */}
      {(data?.alerts?.length || 0) > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {data.alerts.slice(0, 3).map((a: any, idx: number) => (
            <Link
              key={idx}
              to={a.link}
              className={`flex items-start gap-3 p-3.5 rounded-xl border transition hover:shadow-sm ${
                a.severity === "high"
                  ? "bg-rose-50/80 border-rose-200 text-rose-900"
                  : a.severity === "medium"
                  ? "bg-amber-50/80 border-amber-200 text-amber-900"
                  : "bg-sky-50/80 border-sky-200 text-sky-900"
              }`}
            >
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{a.title}</div>
                <div className="text-xs opacity-80 truncate">{a.detail}</div>
              </div>
              <ArrowRight size={15} className="ml-auto shrink-0 self-center opacity-60" />
            </Link>
          ))}
        </div>
      )}

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          title="Total Income"
          value={money(data?.totalIncome)}
          subtitle={`Fees ${moneyCompact(data?.feeCollectionTotal)} · Other ${moneyCompact(data?.otherIncomeTotal)} · Lib ${moneyCompact(data?.libraryFineCollected)}`}
          icon={<TrendingUp size={21} className="text-emerald-600" />}
          accent="bg-emerald-50"
          to="/finance/ledger?type=INCOME"
        />
        <KpiCard
          title="Total Expense"
          value={money(data?.totalExpense)}
          subtitle={`Payroll ${moneyCompact((data?.staffPayrollPaid || 0) + (data?.teacherSalaryPaid || 0))} · Ops ${moneyCompact(data?.manualExpenseTotal)}`}
          icon={<TrendingDown size={21} className="text-rose-600" />}
          accent="bg-rose-50"
          to="/finance/ledger?type=EXPENSE"
        />
        <KpiCard
          title="Net Surplus"
          value={money(data?.netBalance)}
          subtitle={`This month: ${moneyCompact(data?.thisMonthNet)}`}
          icon={<Wallet size={21} className={(data?.netBalance || 0) >= 0 ? "text-indigo-600" : "text-orange-600"} />}
          accent={(data?.netBalance || 0) >= 0 ? "bg-indigo-50" : "bg-orange-50"}
          to="/finance/reports"
        />
        <KpiCard
          title="Cash & Bank"
          value={money(data?.liquidity?.totalLiquidity)}
          subtitle={`Cash ${moneyCompact(data?.liquidity?.cashClosing)} · Bank ${moneyCompact(data?.liquidity?.bankClosing)}`}
          icon={<Landmark size={21} className="text-sky-600" />}
          accent="bg-sky-50"
          to="/finance/reports?report=cash-bank-book"
        />
        <KpiCard
          title="Receivables"
          value={money(data?.receivables?.totalReceivables)}
          subtitle={`Collection rate ${data?.receivables?.collectionRate || 0}% · Overdue ${moneyCompact(data?.receivables?.overdueFees)}`}
          icon={<IndianRupee size={21} className="text-amber-600" />}
          accent="bg-amber-50"
          to="/finance/modules?tab=fees"
        />
        <KpiCard
          title="Pending Payroll"
          value={money(data?.payables?.totalPayables)}
          subtitle={`Staff ${moneyCompact(data?.payables?.staffPayrollPending)} · Teachers ${moneyCompact(data?.payables?.teacherSalaryPending)}`}
          icon={<Clock size={21} className="text-purple-600" />}
          accent="bg-purple-50"
          to="/finance/modules?tab=payroll"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Monthly Cashflow Trend */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Monthly Cash Flow</h2>
              <p className="text-xs text-slate-500">Realized income vs expense across all ERP modules</p>
            </div>
            <div className="text-xs font-medium text-slate-500">
              {data?.totalTransactions || 0} transactions
            </div>
          </div>
          {(data?.monthlyTrend?.length || 0) === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No transactions recorded yet in this academic year.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis tickFormatter={(v) => moneyCompact(v)} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip content={<DashboardTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="income" name="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" name="Expense" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Income & Expense Source Mix */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col">
            <h3 className="text-sm font-bold text-slate-900">Income Sources</h3>
            <p className="text-[11px] text-slate-500 mb-2">Where money comes in</p>
            {incomePie.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">No income yet</div>
            ) : (
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={incomePie} dataKey="amount" nameKey="name" innerRadius={34} outerRadius={58} paddingAngle={2}>
                      {incomePie.map((entry: any) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<DashboardTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="space-y-1.5 mt-2">
              {(data?.incomeSources || []).map((s: any) => (
                <div key={s.key} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                    {s.name}
                  </span>
                  <span className="font-semibold text-slate-800 tabular-nums">{moneyCompact(s.amount)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col">
            <h3 className="text-sm font-bold text-slate-900">Expense Sources</h3>
            <p className="text-[11px] text-slate-500 mb-2">Where money goes out</p>
            {expensePie.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">No expense yet</div>
            ) : (
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={expensePie} dataKey="amount" nameKey="name" innerRadius={34} outerRadius={58} paddingAngle={2}>
                      {expensePie.map((entry: any) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<DashboardTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="space-y-1.5 mt-2">
              {(data?.expenseSources || []).map((s: any) => (
                <div key={s.key} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-slate-600 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                    {s.name}
                  </span>
                  <span className="font-semibold text-slate-800 tabular-nums">{moneyCompact(s.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ERP Module Money Strip */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">All ERP Money Modules</h2>
            <p className="text-xs text-slate-500">Click any module to inspect detailed breakdowns (no double-counting in totals).</p>
          </div>
          <Link to="/finance/modules" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">
            Open Full Hub <ArrowRight size={14} />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <ModuleTile
            title="Student Fees"
            icon={<IndianRupee size={18} className="text-emerald-600" />}
            tint="bg-emerald-50"
            primary={money(m.fees?.collected)}
            primaryLabel={`Collected (${m.fees?.rate || 0}% of ${moneyCompact(m.fees?.billed)})`}
            secondary={`Pending dues: ${money(m.fees?.pending)}`}
            to="/finance/modules?tab=fees"
          />
          <ModuleTile
            title="Transport Fees"
            icon={<Bus size={18} className="text-sky-600" />}
            tint="bg-sky-50"
            primary={money(m.transport?.expectedMonthlyRevenue)}
            primaryLabel={`Expected/mo · ${m.transport?.activeStudents || 0} active students`}
            secondary={`Billed share: ${money(m.transport?.feeBreakdown?.billed)}`}
            to="/finance/modules?tab=transport"
          />
          <ModuleTile
            title="Hostel Fees"
            icon={<BedDouble size={18} className="text-teal-600" />}
            tint="bg-teal-50"
            primary={money(m.hostel?.feeBreakdown?.billed)}
            primaryLabel={`Billed share · ${m.hostel?.activeResidents || 0} residents`}
            secondary={`Est. collected: ${money(m.hostel?.feeBreakdown?.collectedEstimate)}`}
            to="/finance/modules?tab=transport"
          />
          <ModuleTile
            title="Library Fines"
            icon={<Library size={18} className="text-purple-600" />}
            tint="bg-purple-50"
            primary={money(m.library?.collected)}
            primaryLabel="Fines collected"
            secondary={`Pending: ${money(m.library?.pending)} (${m.library?.pendingCount || 0} books)`}
            to="/finance/modules?tab=library"
          />
          <ModuleTile
            title="Staff Payroll (HR)"
            icon={<Users size={18} className="text-rose-600" />}
            tint="bg-rose-50"
            primary={money(m.payroll?.staffPaid)}
            primaryLabel="Paid to staff"
            secondary={`Unpaid total payroll: ${money(m.payroll?.pending)}`}
            to="/finance/modules?tab=payroll"
          />
          <ModuleTile
            title="Teacher Salaries"
            icon={<GraduationCap size={18} className="text-orange-600" />}
            tint="bg-orange-50"
            primary={money(m.payroll?.teacherPaid)}
            primaryLabel="Paid to teachers"
            secondary="View monthly payroll trend →"
            to="/finance/modules?tab=payroll"
          />
          <ModuleTile
            title="Payment Gateway"
            icon={<CreditCard size={18} className="text-blue-600" />}
            tint="bg-blue-50"
            primary={money(m.gateway?.success)}
            primaryLabel={`Online success (incl. in Fees)`}
            secondary={`Failed: ${m.gateway?.failed || 0} · Pending: ${moneyCompact(m.gateway?.pending)}`}
            to="/finance/modules?tab=gateway"
          />
          <ModuleTile
            title="Inventory & Assets"
            icon={<Package size={18} className="text-violet-600" />}
            tint="bg-violet-50"
            primary={money(m.inventory?.total)}
            primaryLabel={`Stock ${moneyCompact(m.inventory?.stock)} · Assets ${moneyCompact(m.inventory?.assets)}`}
            secondary={`Low stock alerts: ${m.inventory?.lowStock || 0} items`}
            to="/finance/modules?tab=inventory"
          />
        </div>
      </div>

      {/* Bottom Grid: Recent Unified Transactions + Payment Modes & Subscription */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent ERP Money Activity</h2>
              <p className="text-xs text-slate-500">Latest entries across Fees, Library, Payroll, Subscriptions & Ledgers</p>
            </div>
            <Link to="/finance/ledger" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1">
              View All <ArrowRight size={14} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">Source</th>
                  <th className="text-left px-4 py-2.5">Particulars</th>
                  <th className="text-left px-4 py-2.5">Mode</th>
                  <th className="text-right px-4 py-2.5">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.recentTransactions?.length || 0) === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-slate-400">No transactions yet</td>
                  </tr>
                ) : (
                  data.recentTransactions.map((tx: any) => {
                    const meta = SOURCE_META[tx.sourceKey] || { label: tx.source, badge: "bg-slate-100 text-slate-700 border-slate-200" };
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{fmtDate(tx.date)}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badge}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-800 max-w-xs truncate">
                          <Link to={tx.linkTo || "/finance/ledger"} className="hover:text-indigo-600">{tx.particulars}</Link>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{tx.mode}</td>
                        <td className={`px-4 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${tx.type === "INCOME" ? "text-emerald-600" : "text-rose-600"}`}>
                          {tx.type === "INCOME" ? "+" : "-"} {money(tx.amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Payment Modes */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Payment Mode Breakdown</h3>
            {(data?.paymentModes?.length || 0) === 0 ? (
              <p className="text-xs text-slate-400">No payments yet</p>
            ) : (
              <div className="space-y-2.5">
                {data.paymentModes.slice(0, 6).map((pm: any) => (
                  <div key={pm.mode} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                    <span className="font-semibold text-slate-700">{pm.mode.replace(/_/g, " ")}</span>
                    <div className="text-right tabular-nums">
                      <div className="text-emerald-600 font-semibold">+{money(pm.inflow)}</div>
                      {pm.outflow > 0 && <div className="text-rose-500">-{money(pm.outflow)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SaaS Subscription Spend Card */}
          <Link to="/finance/modules?tab=subscription" className="block bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-sm hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-200 text-xs font-semibold uppercase">
                <ShieldCheck size={16} /> ERP SaaS Subscription
              </div>
              <ArrowRight size={15} className="text-indigo-300" />
            </div>
            <div className="text-xl font-bold mt-2">{m.subscription?.activePlan || "No active plan"}</div>
            <div className="text-xs text-slate-300 mt-1">
              Total paid: <span className="font-semibold text-white">{money(m.subscription?.paid)}</span>
              {m.subscription?.pending > 0 && ` · Pending: ${money(m.subscription.pending)}`}
            </div>
          </Link>

          {/* Quick Nav */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm grid grid-cols-2 gap-2">
            <Link to="/finance/heads" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700">
              <ListChecks size={15} className="text-indigo-600" /> Finance Heads
            </Link>
            <Link to="/finance/reports" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700">
              <FileBarChart2 size={15} className="text-emerald-600" /> Reports & PDF
            </Link>
            <Link to="/finance/modules" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700">
              <Layers size={15} className="text-purple-600" /> ERP Money Hub
            </Link>
            <Link to="/finance/settings" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700">
              <Settings size={15} className="text-slate-600" /> Settings
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FinanceDashboard;
