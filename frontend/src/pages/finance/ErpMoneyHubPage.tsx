import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link, useSearchParams } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import {
  IndianRupee,
  Bus,
  Library,
  Users,
  CreditCard,
  ShieldCheck,
  Package,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { money, moneyCompact, fmtDate, safeApiError } from "./financeFormat";

type TabKey = "fees" | "transport" | "library" | "payroll" | "gateway" | "subscription" | "inventory";

const TABS: { id: TabKey; label: string; icon: React.ReactNode }[] = [
  { id: "fees", label: "Fees & Dues Aging", icon: <IndianRupee size={15} /> },
  { id: "transport", label: "Transport & Hostel", icon: <Bus size={15} /> },
  { id: "library", label: "Library Fines", icon: <Library size={15} /> },
  { id: "payroll", label: "Staff & Teacher Payroll", icon: <Users size={15} /> },
  { id: "gateway", label: "Payment Gateway", icon: <CreditCard size={15} /> },
  { id: "subscription", label: "ERP Subscription", icon: <ShieldCheck size={15} /> },
  { id: "inventory", label: "Inventory & Assets", icon: <Package size={15} /> },
];

const Stat: React.FC<{ label: string; value: string; sub?: string; tone?: string }> = ({ label, value, sub, tone = "text-slate-900" }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-4">
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className={`text-xl font-bold tabular-nums mt-1 ${tone}`}>{value}</div>
    {sub && <div className="text-[11px] text-slate-500 mt-1">{sub}</div>}
  </div>
);

const ErpMoneyHubPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabKey) || "fees";
  const [tab, setTab] = useState<TabKey>(TABS.some((t) => t.id === initialTab) ? initialTab : "fees");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async (forceRefresh = false) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/finance/reports/erp-overview", {
        params: forceRefresh ? { refresh: "true" } : undefined,
      });
      setData(res.data.data);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load ERP money hub"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const switchTab = (next: TabKey) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const dues = data?.dues;
  const payroll = data?.payroll;
  const gateway = data?.gateway;
  const subscription = data?.subscription;
  const inventory = data?.inventory;

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ERP Modules Money Hub</h1>
          <p className="text-sm text-slate-500">Live read-only financial breakdown pulled directly from every operational module in your ERP.</p>
        </div>
        <button
          onClick={() => load(true)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => switchTab(t.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition border ${
              tab === t.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="py-16 text-center text-slate-400">Loading live ERP module data…</div>
      ) : (
        <>
          {/* FEES & DUES AGING */}
          {tab === "fees" && dues && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Stat label="Total Billed (Net)" value={money(dues.summary.totalBilled)} sub={`${dues.summary.totalInstallments} installments`} />
                <Stat label="Collected" value={money(dues.summary.totalPaid)} sub={`${dues.summary.collectionRate}% collection rate`} tone="text-emerald-700" />
                <Stat label="Pending Dues" value={money(dues.summary.totalBalance)} sub={`${dues.summary.defaulterCount} students`} tone="text-amber-700" />
                <Stat label="Overdue" value={money(dues.summary.overdueAmount)} sub={`${dues.summary.overdueInstallments} overdue`} tone="text-rose-700" />
                <Stat label="Discounts / Fines" value={money(dues.summary.totalDiscount)} sub={`Late fines: ${money(dues.summary.totalFine)}`} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Overdue Aging Buckets</h3>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dues.agingBuckets}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} />
                        <YAxis tickFormatter={(v) => moneyCompact(v)} tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip formatter={(v: any) => money(v)} />
                        <Bar dataKey="amount" name="Amount Due" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Fee Revenue by Module</h3>
                      <p className="text-[11px] text-slate-500">Breakdown inside Student Fees (not added twice to total income)</p>
                    </div>
                    <Link to="/fees/collection" className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1">
                      Fee Collection <ExternalLink size={12} />
                    </Link>
                  </div>
                  <div className="space-y-2">
                    {(dues.feeByModule || []).map((fm: any) => (
                      <div key={fm.module} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 text-xs">
                        <div>
                          <div className="font-semibold text-slate-800">{fm.module}</div>
                          <div className="text-slate-500">{fm.items} line items</div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="font-bold text-slate-900">{money(fm.billed)} billed</div>
                          <div className="text-emerald-600">Est. collected {money(fm.collectedEstimate)} · Due {money(fm.pendingEstimate)}</div>
                        </div>
                      </div>
                    ))}
                    {(!dues.feeByModule || dues.feeByModule.length === 0) && (
                      <p className="text-xs text-slate-400 py-6 text-center">No fee line items found.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Top Students With Pending Dues</h3>
                  <Link to="/fees/reminders" className="text-xs font-semibold text-indigo-600">Send Reminders →</Link>
                </div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-2.5">Student</th>
                      <th className="text-left px-4 py-2.5">Adm No</th>
                      <th className="text-left px-4 py-2.5">Class</th>
                      <th className="text-left px-4 py-2.5">Phone</th>
                      <th className="text-right px-4 py-2.5">Installments</th>
                      <th className="text-right px-4 py-2.5">Max Overdue</th>
                      <th className="text-right px-4 py-2.5">Total Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dues.topDefaulters || []).map((s: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900">{s.studentName}</td>
                        <td className="px-4 py-2.5 text-slate-600">{s.admissionNo}</td>
                        <td className="px-4 py-2.5 text-slate-600">{s.className}</td>
                        <td className="px-4 py-2.5 text-slate-600">{s.phone}</td>
                        <td className="px-4 py-2.5 text-right">{s.installments}</td>
                        <td className="px-4 py-2.5 text-right">
                          {s.maxDaysOverdue > 0 ? (
                            <span className="px-2 py-0.5 rounded-full text-xs bg-rose-50 text-rose-700 font-semibold">{s.maxDaysOverdue}d</span>
                          ) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-amber-700 tabular-nums">{money(s.totalDue)}</td>
                      </tr>
                    ))}
                    {(!dues.topDefaulters || dues.topDefaulters.length === 0) && (
                      <tr><td colSpan={7} className="text-center py-8 text-slate-400">No pending student dues!</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TRANSPORT & HOSTEL */}
          {tab === "transport" && dues && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Transport Revenue</h3>
                  <Link to="/transport" className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1">Open Transport <ExternalLink size={12} /></Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Active Students" value={String(dues.transport.activeStudents)} />
                  <Stat label="Expected Monthly" value={money(dues.transport.expectedMonthlyRevenue)} tone="text-sky-700" />
                  <Stat label="Billed (Fee Items)" value={money(dues.transport.feeBreakdown.billed)} />
                  <Stat label="Est. Pending" value={money(dues.transport.feeBreakdown.pendingEstimate)} tone="text-amber-700" />
                </div>
                <p className="text-xs text-slate-500">Transport fees auto-post into Student Fees and are included in Fee Collection (not double-counted).</p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Hostel Revenue</h3>
                  <Link to="/hostel/fees" className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1">Open Hostel <ExternalLink size={12} /></Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Active Residents" value={String(dues.hostel.activeResidents)} />
                  <Stat label="Billed (Fee Items)" value={money(dues.hostel.feeBreakdown.billed)} tone="text-teal-700" />
                  <Stat label="Est. Collected" value={money(dues.hostel.feeBreakdown.collectedEstimate)} tone="text-emerald-700" />
                  <Stat label="Est. Pending" value={money(dues.hostel.feeBreakdown.pendingEstimate)} tone="text-amber-700" />
                </div>
                <p className="text-xs text-slate-500">Hostel allocations auto-post into Student Fees and are included in Fee Collection (not double-counted).</p>
              </div>
            </div>
          )}

          {/* LIBRARY FINES */}
          {tab === "library" && dues && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Stat label="Library Fines Collected" value={money(dues.libraryFines.collectedTotal)} tone="text-emerald-700" sub="Included in total realized income" />
                <Stat label="Pending Library Fines" value={money(dues.libraryFines.pendingTotal)} tone="text-amber-700" sub={`${dues.libraryFines.pendingCount} unpaid book issues`} />
                <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Manage Fines</div>
                    <div className="text-sm font-semibold text-slate-800 mt-1">Library Module</div>
                  </div>
                  <Link to="/library" className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold">Open →</Link>
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-2.5">Book</th>
                      <th className="text-left px-4 py-2.5">Member</th>
                      <th className="text-left px-4 py-2.5">Membership ID</th>
                      <th className="text-left px-4 py-2.5">Due Date</th>
                      <th className="text-center px-4 py-2.5">Status</th>
                      <th className="text-right px-4 py-2.5">Fine</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dues.libraryFines.pendingItems || []).map((b: any) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900">{b.bookTitle}</td>
                        <td className="px-4 py-2.5 text-slate-700">{b.memberName}</td>
                        <td className="px-4 py-2.5 text-slate-500 font-mono text-xs">{b.membershipId}</td>
                        <td className="px-4 py-2.5 text-slate-600">{fmtDate(b.dueDate)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-full text-xs bg-amber-50 text-amber-700 font-semibold">{b.fineStatus}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-rose-600 tabular-nums">{money(b.fineAmount)}</td>
                      </tr>
                    ))}
                    {(!dues.libraryFines.pendingItems || dues.libraryFines.pendingItems.length === 0) && (
                      <tr><td colSpan={6} className="text-center py-8 text-slate-400">No pending library fines!</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYROLL */}
          {tab === "payroll" && payroll && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Stat label="Staff Payroll Paid" value={money(payroll.staff.paid)} sub={`${payroll.staff.paidCount} paid · Pending ${moneyCompact(payroll.staff.pending)}`} tone="text-rose-700" />
                <Stat label="Teacher Salaries Paid" value={money(payroll.teacher.paid)} sub={`${payroll.teacher.paidCount} paid · Pending ${moneyCompact(payroll.teacher.pending)}`} tone="text-orange-700" />
                <Stat label="Total Unpaid Liability" value={money(payroll.combined.pending)} sub={`${payroll.combined.pendingCount} unpaid records`} tone="text-amber-700" />
                <Stat label="Allowances / Deductions" value={money(payroll.combined.allowances)} sub={`Deductions: ${money(payroll.combined.deductions)}`} />
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Monthly Payroll Trend</h3>
                  <Link to="/hr/payroll" className="text-xs font-semibold text-indigo-600">Open HR Payroll →</Link>
                </div>
                {(payroll.monthlyTrend?.length || 0) === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">No payroll records in this academic year.</p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={payroll.monthlyTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                        <YAxis tickFormatter={(v) => moneyCompact(v)} tick={{ fontSize: 11, fill: "#64748b" }} />
                        <Tooltip formatter={(v: any) => money(v)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="staffPaid" name="Staff Paid" stackId="a" fill="#f43f5e" />
                        <Bar dataKey="teacherPaid" name="Teacher Paid" stackId="a" fill="#f97316" />
                        <Bar dataKey="pending" name="Pending" stackId="a" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-2.5">Type</th>
                      <th className="text-left px-4 py-2.5">Employee</th>
                      <th className="text-left px-4 py-2.5">Period</th>
                      <th className="text-right px-4 py-2.5">Basic</th>
                      <th className="text-right px-4 py-2.5">Allowances</th>
                      <th className="text-right px-4 py-2.5">Deductions</th>
                      <th className="text-right px-4 py-2.5">Net Salary</th>
                      <th className="text-center px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(payroll.recentRecords || []).map((r: any) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.kind === "Teacher" ? "bg-orange-50 text-orange-700" : "bg-rose-50 text-rose-700"}`}>{r.kind}</span>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{r.name} <span className="text-xs text-slate-400">{r.employeeId}</span></td>
                        <td className="px-4 py-2.5 text-slate-600">{r.period}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{money(r.basicSalary)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600">+{money(r.allowances)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">-{money(r.deductions)}</td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums">{money(r.netSalary)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.status === "PAID" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{r.status}</span>
                        </td>
                      </tr>
                    ))}
                    {(!payroll.recentRecords || payroll.recentRecords.length === 0) && (
                      <tr><td colSpan={8} className="text-center py-8 text-slate-400">No payroll records yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYMENT GATEWAY */}
          {tab === "gateway" && gateway && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Stat label="Gateway Success" value={money(gateway.success.amount)} sub={`${gateway.success.count} paid`} tone="text-emerald-700" />
                <Stat label="Pending / Created" value={money(gateway.pending.amount)} sub={`${gateway.pending.count} orders`} tone="text-amber-700" />
                <Stat label="Failed Attempts" value={money(gateway.failed.amount)} sub={`${gateway.failed.count} failed`} tone="text-rose-700" />
                <Stat label="Refunded" value={money(gateway.refunded.amount)} sub={`${gateway.refunded.count} refunds`} />
                <Stat label="Active Payment Links" value={String(gateway.activeLinks.count)} sub={money(gateway.activeLinks.amount)} />
              </div>

              <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${Math.abs(gateway.reconciliation.difference) > 1 ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200"}`}>
                <div className="flex items-start gap-2.5">
                  {Math.abs(gateway.reconciliation.difference) > 1 && <AlertTriangle size={18} className="text-amber-600 mt-0.5" />}
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      Reconciliation: Gateway {money(gateway.reconciliation.gatewaySuccessTotal)} vs Recorded Digital Fees {money(gateway.reconciliation.recordedDigitalFeeTotal)}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Difference: <b>{money(gateway.reconciliation.difference)}</b> · {gateway.reconciliation.note}
                    </div>
                  </div>
                </div>
                <Link to="/payment-gateway" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">Open Gateway →</Link>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-left px-4 py-2.5">Order ID</th>
                      <th className="text-left px-4 py-2.5">Student</th>
                      <th className="text-left px-4 py-2.5">Purpose</th>
                      <th className="text-left px-4 py-2.5">Method</th>
                      <th className="text-center px-4 py-2.5">Status</th>
                      <th className="text-right px-4 py-2.5">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(gateway.recentTransactions || []).map((t: any) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-600">{fmtDate(t.date)}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{t.orderId}</td>
                        <td className="px-4 py-2.5">{t.studentName}</td>
                        <td className="px-4 py-2.5 text-slate-600">{t.purpose}</td>
                        <td className="px-4 py-2.5 text-xs">{t.paymentMethod}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${t.status === "SUCCESS" ? "bg-emerald-50 text-emerald-700" : t.status === "FAILED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{t.status}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(t.amount)}</td>
                      </tr>
                    ))}
                    {(!gateway.recentTransactions || gateway.recentTransactions.length === 0) && (
                      <tr><td colSpan={7} className="text-center py-8 text-slate-400">No online payment orders yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUBSCRIPTION SPEND */}
          {tab === "subscription" && subscription && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Stat label="Active Plan" value={subscription.activePlan?.name || "—"} sub={subscription.activePlan ? `Status: ${subscription.activePlan.status}` : "No active plan"} />
                <Stat label="Total Paid" value={money(subscription.totalPaid)} tone="text-indigo-700" sub="Counted as ERP expense" />
                <Stat label="Pending" value={money(subscription.totalPending)} tone="text-amber-700" />
                <Stat label="Refunded" value={money(subscription.totalRefunded)} />
              </div>
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-left px-4 py-2.5">Plan</th>
                      <th className="text-left px-4 py-2.5">Sub Code</th>
                      <th className="text-left px-4 py-2.5">Method</th>
                      <th className="text-left px-4 py-2.5">Reference</th>
                      <th className="text-center px-4 py-2.5">Status</th>
                      <th className="text-right px-4 py-2.5">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(subscription.transactions || []).map((t: any) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-600">{fmtDate(t.date)}</td>
                        <td className="px-4 py-2.5 font-medium">{t.planName}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{t.subscriptionCode}</td>
                        <td className="px-4 py-2.5 text-xs">{t.method}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{t.reference}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${t.status === "PAID" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{t.status}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(t.amount)}</td>
                      </tr>
                    ))}
                    {(!subscription.transactions || subscription.transactions.length === 0) && (
                      <tr><td colSpan={7} className="text-center py-8 text-slate-400">No subscription payment history.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INVENTORY & ASSETS */}
          {tab === "inventory" && inventory && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Stat label="Grand Valuation" value={money(inventory.grandTotal)} tone="text-violet-700" />
                <Stat label="Stock Items Value" value={money(inventory.stockTotalValue)} sub={`${inventory.stockItems?.length || 0} SKUs`} />
                <Stat label="Fixed Assets Value" value={money(inventory.assetTotalValue)} sub={`${inventory.assets?.length || 0} assets`} />
                <Stat label="Low Stock Alerts" value={String(inventory.lowStockCount)} tone={inventory.lowStockCount > 0 ? "text-rose-600" : "text-emerald-700"} sub="At or below min stock" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900">Stock Value by Category</h3>
                    <Link to="/inventory/stock" className="text-xs font-semibold text-indigo-600">Open Stock →</Link>
                  </div>
                  <div className="space-y-2">
                    {(inventory.stockByCategory || []).map((c: any) => (
                      <div key={c.category} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50">
                        <span className="font-semibold text-slate-700">{c.category} <span className="text-slate-400 font-normal">({c.count} items)</span></span>
                        <span className="font-bold text-slate-900 tabular-nums">{money(c.value)}</span>
                      </div>
                    ))}
                    {(!inventory.stockByCategory || inventory.stockByCategory.length === 0) && (
                      <p className="text-xs text-slate-400 text-center py-4">No stock items found.</p>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900">Fixed Assets by Condition</h3>
                    <Link to="/inventory/assets" className="text-xs font-semibold text-indigo-600">Open Assets →</Link>
                  </div>
                  <div className="space-y-2">
                    {(inventory.assetsByCondition || []).map((c: any) => (
                      <div key={c.condition} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50">
                        <span className="font-semibold text-slate-700">{c.condition} <span className="text-slate-400 font-normal">({c.count} assets)</span></span>
                        <span className="font-bold text-slate-900 tabular-nums">{money(c.value)}</span>
                      </div>
                    ))}
                    {(!inventory.assetsByCondition || inventory.assetsByCondition.length === 0) && (
                      <p className="text-xs text-slate-400 text-center py-4">No fixed assets found.</p>
                    )}
                  </div>
                </div>
              </div>

              {(inventory.recentMovements?.length || 0) > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                  <div className="px-5 py-3 border-b border-slate-100">
                    <h3 className="text-sm font-bold text-slate-900">Recent Stock Movements</h3>
                  </div>
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                      <tr>
                        <th className="text-left px-4 py-2.5">Date</th>
                        <th className="text-left px-4 py-2.5">Item</th>
                        <th className="text-left px-4 py-2.5">Type</th>
                        <th className="text-right px-4 py-2.5">Qty</th>
                        <th className="text-right px-4 py-2.5">Est. Value</th>
                        <th className="text-left px-4 py-2.5">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inventory.recentMovements.map((m: any) => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 text-slate-600">{fmtDate(m.date)}</td>
                          <td className="px-4 py-2.5 font-medium">{m.itemName}</td>
                          <td className="px-4 py-2.5 text-xs font-semibold">{m.type}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{m.quantity}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{money(m.estimatedValue)}</td>
                          <td className="px-4 py-2.5 text-slate-500">{m.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ErpMoneyHubPage;
