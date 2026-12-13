
import React, { useState, useEffect, useMemo } from "react";
import { API_BASE_URL } from "../../config/api";
import axios from "axios";
import toast from "react-hot-toast";
import { printDocument, printMultipleReceipts } from "../../utils/print";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import {
  Search, Printer, FileText, Calendar, Users,
  IndianRupee, ChevronDown, ChevronUp, Filter, X,
} from "lucide-react";

const API = `${API_BASE_URL}/api`;

// ═══════════════════════════════════════════════════════════════
// INTERFACES
// ═══════════════════════════════════════════════════════════════

interface ReceiptRecord {
  id: string;
  receiptNo: string;
  studentName: string;
  admissionNo: string;
  fatherName: string;
  rollNumber: string;
  className: string;
  section: string;
  session: string;
  feeHead: string;
  feeItems: { name: string; amount: number }[];
  installmentNo: number;
  amount: number;
  method: string;
  paymentDate: string;
  date: string;
  totalFee: number;
  netAmount: number;
  balance: number;
  totalPaidTillDate: number;
  dueDate: string | null;
}

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

const FeeReceiptsPage: React.FC = () => {
  // Data
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [classes, setClasses] = useState<any[]>([]);
  // Working filters live in the URL (audit 3.x) — refresh / Back keep them.
  const [urlFilters, setUrlFilter] = useUrlFilters({ date: new Date(Date.now() + 5.5 * 3600000).toISOString().split("T")[0], classId: "", q: "", view: "day" });
  const filterDate = urlFilters.date;
  const setFilterDate = (v: string) => setUrlFilter("date", v);
  const filterClass = urlFilters.classId;
  const setFilterClass = (v: string) => setUrlFilter("classId", v);
  const filterSearch = urlFilters.q;
  const setFilterSearch = (v: string) => setUrlFilter("q", v);
  const viewMode = urlFilters.view as "day" | "all";
  const setViewMode = (v: "day" | "all") => setUrlFilter("view", v);

  // Print
  const [selectedReceipts, setSelectedReceipts] = useState<string[]>([]);

  // Expanded date groups
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());

  // ─── Fetch classes on mount ──────────────────────────────────
  // Receipt design (Classic / Modern) — Fee Settings se, print ke liye cache
  useEffect(() => {
    const token = localStorage.getItem("token");
    axios.get(`${API}/fees/settings`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => { if (r.data?.data) localStorage.setItem("feeSettings", JSON.stringify(r.data.data)); }).catch(() => {});
  }, []);

  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const token = localStorage.getItem("token");
        const res = await axios.get(`${API}/class`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setClasses(res.data?.data || res.data || []);
      } catch { setClasses([]); }
    };
    fetchClasses();
  }, []);

  // ─── Fetch receipts ──────────────────────────────────────────
  const fetchReceipts = async () => {
    setLoading(true);
    setSelectedReceipts([]);
    try {
      const token = localStorage.getItem("token");
      const headers = { Authorization: `Bearer ${token}` };

      let url = `${API}/fees/collection/all-payments`;
      if (viewMode === "day" && filterDate) {
        url = `${API}/fees/collection/daily-collection?date=${filterDate}`;
      }

      const res = await axios.get(url, { headers });

      let data: ReceiptRecord[] = [];
      if (viewMode === "day") {
        // daily-collection returns { date, payments: [...], byMethod, grandTotal }
        const raw = res.data?.payments || res.data?.data?.payments || [];
        data = raw.map((p: any) => ({
          id: p.id || p.receiptNo,
          receiptNo: p.receiptNo || "—",
          studentName: p.studentName || p.student?.name || "Unknown",
          admissionNo: p.admissionNo || p.student?.admissionNo || "",
          fatherName: p.fatherName || p.student?.fatherName || "",
          rollNumber: p.rollNumber || p.student?.rollNumber || "",
          className: p.className || p.student?.class || p.class || "",
          section: p.section || p.student?.section || "",
          session: p.session || "",
          feeHead: p.feeHead || p.feeStructure || "Fee",
          feeItems: p.feeItems || [],
          installmentNo: p.installmentNo || p.studentFee?.installmentNo || 1,
          amount: p.amount || 0,
          method: p.method || "CASH",
          paymentDate: p.paymentDate || p.date || filterDate,
          date: p.date || (p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-IN") : "—"),
          totalFee: p.totalFee || p.netAmount || 0,
          netAmount: p.netAmount || 0,
          balance: p.balance || 0,
          totalPaidTillDate: p.totalPaidTillDate || 0,
          dueDate: p.dueDate || null,
        }));
      } else {
        // all-payments returns { success, data: [...] }
        const raw = res.data?.data || res.data || [];
        data = (Array.isArray(raw) ? raw : []).map((p: any) => ({
          id: p.id || p.receiptNo,
          receiptNo: p.receiptNo || "—",
          studentName: p.studentName || "Unknown",
          admissionNo: p.admissionNo || "",
          fatherName: p.fatherName || "",
          rollNumber: p.rollNumber || "",
          className: p.className || "",
          section: p.section || "",
          session: p.session || "",
          feeHead: p.feeHead || "Fee",
          feeItems: p.feeItems || [],
          installmentNo: p.installmentNo || 1,
          amount: p.amount || p.paidAmount || 0,
          method: p.method || "CASH",
          paymentDate: p.paymentDate || "",
          date: p.date || (p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-IN") : "—"),
          totalFee: p.totalFee || p.netAmount || 0,
          netAmount: p.netAmount || 0,
          balance: p.balance || 0,
          totalPaidTillDate: p.totalPaidTillDate || 0,
          dueDate: p.dueDate || null,
        }));
      }

      setReceipts(data);
      // Auto-expand first date group in "all" mode
      if (viewMode === "all" && data.length > 0) {
        const firstDate = data[0].date;
        setExpandedDates(new Set([firstDate]));
      }
    } catch (err) {
      toast.error("Failed to load receipts");
      setReceipts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReceipts();
  }, [viewMode, filterDate]);

  // ─── Filtered receipts ───────────────────────────────────────
  const filteredReceipts = useMemo(() => {
    let result = receipts;
    if (filterClass) {
      result = result.filter((r) => r.className === filterClass);
    }
    if (filterSearch.trim()) {
      const q = filterSearch.toLowerCase();
      result = result.filter((r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNo.toLowerCase().includes(q) ||
        r.receiptNo.toLowerCase().includes(q)
      );
    }
    return result;
  }, [receipts, filterClass, filterSearch]);

  // ─── Group by date ───────────────────────────────────────────
  const groupedByDate = useMemo(() => {
    const groups: Record<string, ReceiptRecord[]> = {};
    for (const r of filteredReceipts) {
      const key = r.date || "Unknown";
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    }
    return groups;
  }, [filteredReceipts]);

  const dateKeys = Object.keys(groupedByDate);

  // ─── Computed totals ─────────────────────────────────────────
  const totalCollection = filteredReceipts.reduce((s, r) => s + r.amount, 0);
  const totalCash = filteredReceipts.filter((r) => r.method === "CASH").reduce((s, r) => s + r.amount, 0);
  const totalOnline = filteredReceipts.filter((r) => r.method !== "CASH").reduce((s, r) => s + r.amount, 0);

  // ─── Print helpers ───────────────────────────────────────────
  const toggleReceipt = (receiptNo: string) => {
    setSelectedReceipts((prev) =>
      prev.includes(receiptNo) ? prev.filter((r) => r !== receiptNo) : [...prev, receiptNo]
    );
  };

  const selectAll = () => {
    if (selectedReceipts.length === filteredReceipts.length) {
      setSelectedReceipts([]);
    } else {
      setSelectedReceipts(filteredReceipts.map((r) => r.receiptNo));
    }
  };

  // ─── Combined receipt for an auto-split payment (RCP/.../00012, -2, -3 ...) ───
  const baseNo = (no: string) => (no || "").replace(/-\d+$/, "");
  const splitCount = useMemo(() => {
    const m: Record<string, number> = {};
    receipts.forEach((r) => { const b = baseNo(r.receiptNo); m[b] = (m[b] || 0) + 1; });
    return m;
  }, [receipts]);
  const isSplit = (r: ReceiptRecord) => /-\d+$/.test(r.receiptNo) || (splitCount[baseNo(r.receiptNo)] || 0) > 1;
  // One payment can be split into several months/installments (RCP/..00040, -2, -3) — it is ONE receipt.
  // The dashboard counts it the same way, so the count matches here.
  const receiptCount = useMemo(() => new Set(filteredReceipts.map((r) => baseNo(r.receiptNo))).size, [filteredReceipts]);
  const entryNote = filteredReceipts.length > receiptCount ? ` (${filteredReceipts.length} entries)` : "";

  const printingRef = React.useRef(false);
  // fallback: server se hisaab na mile to purani receipt usi window me
  const printCombined = async (receiptNo: string, fallback?: ReceiptRecord) => {
    // Double-click / repeat clicks: ignore while one print is loading
    if (printingRef.current) return;
    printingRef.current = true;
    // Open the window NOW (inside the click) — opening it after the API call
    // is treated as a popup by the browser and gets blocked ("Please allow popups").
    const win = window.open("", "_blank", "width=900,height=700");
    if (win) win.document.write('<p style="font-family:sans-serif;padding:24px">Receipt load ho rahi hai…</p>');
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(`${API}/fees/collection/combined-receipt`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { receiptNo },
      });
      const d = res.data?.data;
      if (!d) { if (fallback) { printSingle(fallback, win); return; } win?.close(); toast.error("Receipt not found"); return; }
      printDocument("fee_receipt", {
        receiptNo: d.receiptNo,
        paymentDate: d.paymentDate,
        studentName: d.studentName,
        admissionNo: d.admissionNo,
        fatherName: d.fatherName,
        className: d.className,
        section: d.section,
        rollNumber: d.rollNumber,
        session: d.session,
        feeHead: d.feeHead,
        feeItems: d.feeItems,
        amount: d.amount,
        method: d.method,
        installmentNet: d.amount,
        balance: d.balance,
        annualFee: d.annualFee,
        annualDiscount: d.annualDiscount,
        totalPaidTillDate: d.totalPaidTillDate,
        annualBalance: d.annualBalance,
        feePeriod: d.feePeriod,
        monthLines: d.monthLines,
        photoUrl: d.photoUrl,
      }, win);
    } catch (e: any) {
      if (fallback) { printSingle(fallback, win); return; }
      win?.close();
      toast.error(e?.response?.data?.error || "Could not load combined receipt");
    } finally {
      printingRef.current = false;
    }
  };

  const printSingle = (r: ReceiptRecord, win?: Window | null) => {
    printDocument("fee_receipt", {
      receiptNo: r.receiptNo,
      paymentDate: r.paymentDate,
      studentName: r.studentName,
      admissionNo: r.admissionNo,
      fatherName: r.fatherName,
      className: r.className,
      section: r.section,
      feeHead: r.feeHead,
      feeItems: r.feeItems,
      installmentNo: r.installmentNo,
      amount: r.amount,
      method: r.method,
      totalDue: r.totalFee,
      annualFee: r.totalFee,
      annualBalance: r.balance,
      balance: r.balance,
      totalPaidTillDate: r.totalPaidTillDate,
      rollNumber: r.rollNumber,
      session: r.session,
      dueDate: r.dueDate,
    }, win);
  };

  const legacyData = (r: ReceiptRecord) => ({
      receiptNo: r.receiptNo,
      paymentDate: r.paymentDate,
      studentName: r.studentName,
      admissionNo: r.admissionNo,
      fatherName: r.fatherName,
      className: r.className,
      section: r.section,
      feeHead: r.feeHead,
      feeItems: r.feeItems,
      installmentNo: r.installmentNo,
      amount: r.amount,
      method: r.method,
      totalDue: r.totalFee,
      annualFee: r.totalFee,
      annualBalance: r.balance,
      balance: r.balance,
      totalPaidTillDate: r.totalPaidTillDate,
      rollNumber: r.rollNumber,
      session: r.session,
      dueDate: r.dueDate,
    });
  const bulkPrint = async () => {
    if (selectedReceipts.length === 0) { toast.error("Select receipts to print"); return; }
    // ek payment = ek receipt (RCP/..00040, -2, -3 ko jod kar)
    const firstOf = new Map<string, ReceiptRecord>();
    filteredReceipts.filter((r) => selectedReceipts.includes(r.receiptNo)).forEach((r) => { const b = baseNo(r.receiptNo); if (!firstOf.has(b)) firstOf.set(b, r); });
    const win = window.open("", "_blank", "width=900,height=700");
    if (win) win.document.write('<p style="font-family:sans-serif;padding:24px">Receipts load ho rahi hain…</p>');
    const token = localStorage.getItem("token");
    const items = await Promise.all(Array.from(firstOf.entries()).map(async ([b, r]) => {
      try {
        const res = await axios.get(`${API}/fees/collection/combined-receipt`, { headers: { Authorization: `Bearer ${token}` }, params: { receiptNo: b } });
        const d = res.data?.data;
        if (d) return {
          receiptNo: d.receiptNo, paymentDate: d.paymentDate, studentName: d.studentName, admissionNo: d.admissionNo,
          fatherName: d.fatherName, className: d.className, section: d.section, rollNumber: d.rollNumber, session: d.session,
          feeHead: d.feeHead, feeItems: d.feeItems, amount: d.amount, method: d.method, installmentNet: d.amount, balance: d.balance,
          annualFee: d.annualFee, annualDiscount: d.annualDiscount, totalPaidTillDate: d.totalPaidTillDate, annualBalance: d.annualBalance,
          feePeriod: d.feePeriod, monthLines: d.monthLines, photoUrl: d.photoUrl,
        };
      } catch { /* purani receipt */ }
      return legacyData(r);
    }));
    printMultipleReceipts(items, win);
  };

  // ─── Student-wise rows: ek student = ek line (uski saari receipts / mahine jod kar) ───
  type StudentRow = {
    key: string; studentName: string; admissionNo: string; fatherName: string; className: string; section: string;
    amount: number; entries: number; entryNos: string[]; methods: string[];
    receipts: { receiptNo: string; amount: number; months: number; first: ReceiptRecord }[];
  };
  const groupStudents = (list: ReceiptRecord[]): StudentRow[] => {
    const m = new Map<string, StudentRow>();
    for (const r of list) {
      const key = `${r.admissionNo}|${r.studentName}|${r.className}|${r.section}`;
      let g = m.get(key);
      if (!g) {
        g = { key, studentName: r.studentName, admissionNo: r.admissionNo, fatherName: r.fatherName, className: r.className, section: r.section, amount: 0, entries: 0, entryNos: [], methods: [], receipts: [] };
        m.set(key, g);
      }
      g.amount = Math.round((g.amount + (r.amount || 0)) * 100) / 100;
      g.entries += 1;
      g.entryNos.push(r.receiptNo);
      if (r.method && !g.methods.includes(r.method)) g.methods.push(r.method);
      const b = baseNo(r.receiptNo);
      const rc = g.receipts.find((x) => x.receiptNo === b);
      if (rc) { rc.amount = Math.round((rc.amount + (r.amount || 0)) * 100) / 100; rc.months += 1; }
      else g.receipts.push({ receiptNo: b, amount: r.amount || 0, months: 1, first: r });
    }
    return Array.from(m.values());
  };
  const studentRows = useMemo(() => groupStudents(filteredReceipts), [filteredReceipts]);
  const toggleStudent = (g: StudentRow) => {
    const all = g.entryNos.every((n) => selectedReceipts.includes(n));
    setSelectedReceipts((prev) => all ? prev.filter((n) => !g.entryNos.includes(n)) : [...new Set([...prev, ...g.entryNos])]);
  };
  const selectedStudents = studentRows.filter((g) => g.entryNos.some((n) => selectedReceipts.includes(n))).length;

  // ─── Ek student ki us din ki saari receipts ki EK combined receipt ───
  const fetchReceiptData = async (b: string, r: ReceiptRecord) => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(`${API}/fees/collection/combined-receipt`, { headers: { Authorization: `Bearer ${token}` }, params: { receiptNo: b } });
      if (res.data?.data) return res.data.data;
    } catch { /* fallback */ }
    return { ...legacyData(r), receiptNo: b, monthLines: [] };
  };
  const printStudentDay = async (g: StudentRow) => {
    if (printingRef.current) return;
    printingRef.current = true;
    const win = window.open("", "_blank", "width=900,height=700");
    if (win) win.document.write('<p style="font-family:sans-serif;padding:24px">Combined receipt load ho rahi hai…</p>');
    try {
      const list = [...g.receipts].sort((a, b) => a.receiptNo.localeCompare(b.receiptNo, undefined, { numeric: true }));
      const parts = await Promise.all(list.map((rc) => fetchReceiptData(rc.receiptNo, rc.first)));
      if (parts.length === 1) { printDocument("fee_receipt", parts[0], win); return; }
      const last = parts[parts.length - 1];
      // Mahine jodo: pehle ka jama = pehli receipt se pehle ka, abhi jama = sab receipts ka jod, baki = aakhri receipt ke baad
      const byMonth = new Map<string, any>();
      parts.forEach((p: any) => (p.monthLines || []).forEach((m: any) => {
        const x = byMonth.get(m.month);
        if (!x) byMonth.set(m.month, { ...m });
        else byMonth.set(m.month, { ...m, paidBefore: x.paidBefore, paidNow: Math.round((x.paidNow + m.paidNow) * 100) / 100 });
      }));
      const allHaveLines = parts.every((p: any) => (p.monthLines || []).length > 0);
      const amount = Math.round(parts.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0) * 100) / 100;
      const methods = [...new Set(parts.map((p: any) => p.method).filter(Boolean))];
      printDocument("fee_receipt", {
        ...last,
        receiptNo: String(list[0].receiptNo || "").replace(/-\d+$/, ""), // ek hi receipt no (pehla)
        paymentDate: parts[0].paymentDate || last.paymentDate,
        amount, installmentNet: amount,
        method: methods.join(" + "),
        feeItems: parts.flatMap((p: any) => p.feeItems || []),
        feePeriod: parts.map((p: any) => p.feePeriod).filter(Boolean).join(" | "),
        monthLines: allHaveLines ? Array.from(byMonth.values()) : undefined,
      }, win);
    } catch (e: any) {
      win?.close();
      toast.error("Combined receipt load nahi hui");
    } finally {
      printingRef.current = false;
    }
  };

  const renderStudentRows = (rows: StudentRow[]) => rows.map((g, idx) => (
    <tr key={g.key} className="border-b border-slate-50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-700/30 align-top">
      <td className="py-2.5 px-2">
        <input type="checkbox" checked={g.entryNos.every((n) => selectedReceipts.includes(n))} onChange={() => toggleStudent(g)} className="rounded border-slate-300" />
      </td>
      <td className="py-2.5 px-2 text-xs text-slate-500">{idx + 1}</td>
      <td className="py-2.5 px-2">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{g.studentName}</p>
        <p className="text-[11px] text-slate-400">{g.admissionNo}{g.fatherName ? ` • F/O: ${g.fatherName}` : ""}</p>
      </td>
      <td className="py-2.5 px-2 text-sm text-slate-600 dark:text-slate-300">{g.className}{g.section ? ` - ${g.section}` : ""}</td>
      <td className="py-2.5 px-2">
        <div className="flex flex-col gap-1">
          {g.receipts.map((rc) => (
            <div key={rc.receiptNo} className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200">{rc.receiptNo}</span>
              <span className="text-[10px] text-slate-400">{rc.months} month{rc.months !== 1 ? "s" : ""} • ₹{rc.amount.toLocaleString("en-IN")}</span>
              <button onClick={() => printCombined(rc.receiptNo, rc.first)} title="Print this receipt" className="px-2 py-0.5 bg-indigo-600 text-white text-[10px] font-medium rounded hover:bg-indigo-700 inline-flex items-center gap-1">
                <Printer size={10} /> Print
              </button>
            </div>
          ))}
        </div>
      </td>
      <td className="py-2.5 px-2 text-center text-xs text-slate-600 dark:text-slate-300">{g.entries}</td>
      <td className="py-2.5 px-2 text-right font-bold text-emerald-600">₹{g.amount.toLocaleString("en-IN")}</td>
      <td className="py-2.5 px-2 text-center">
        {g.methods.map((md) => (
          <span key={md} className={`inline-block m-0.5 px-2 py-0.5 rounded-full text-[10px] font-medium ${md === "CASH" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>{md}</span>
        ))}
      </td>
      <td className="py-2.5 px-2 text-center">
        <button onClick={() => printStudentDay(g)} title="Is student ki is din ki saari payments ki ek receipt" className="px-2.5 py-1 bg-emerald-600 text-white text-[10px] font-bold rounded-md hover:bg-emerald-700 inline-flex items-center gap-1 whitespace-nowrap">
          <Printer size={10} /> {g.receipts.length > 1 ? "Combined Receipt" : "Print"}
        </button>
      </td>
    </tr>
  ));
  const studentHead = (checkbox: React.ReactNode) => (
    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50">
      <th className="py-2.5 px-2 w-8">{checkbox}</th>
      <th className="text-left py-2.5 px-2 text-xs font-semibold text-slate-500 w-10">#</th>
      <th className="text-left py-2.5 px-2 text-xs font-semibold text-slate-500">Student</th>
      <th className="text-left py-2.5 px-2 text-xs font-semibold text-slate-500">Class</th>
      <th className="text-left py-2.5 px-2 text-xs font-semibold text-slate-500">Receipt No(s)</th>
      <th className="text-center py-2.5 px-2 text-xs font-semibold text-slate-500">Months</th>
      <th className="text-right py-2.5 px-2 text-xs font-semibold text-slate-500">Total Paid</th>
      <th className="text-center py-2.5 px-2 text-xs font-semibold text-slate-500">Mode</th>
      <th className="text-center py-2.5 px-2 text-xs font-semibold text-slate-500">Action</th>
    </tr>
  );

  const toggleDateGroup = (date: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const formatDate = (d: string) => {
    try {
      return new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    } catch { return d; }
  };

  // ═══════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="p-2 sm:p-6 max-w-[1400px] mx-auto space-y-3 sm:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <FileText size={24} className="text-indigo-500" /> Fee Receipts
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            View all fee receipts — filter by date, student, or class
          </p>
        </div>
      </div>

      {/* ═══ FILTERS ═══ */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 sm:p-4 shadow-sm">
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-row sm:flex-wrap sm:items-end">
          {/* View Mode Toggle */}
          <div className="col-span-2 sm:col-span-1">
            <label className="text-xs font-medium text-slate-500 mb-1 block">View</label>
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-600 overflow-hidden w-full sm:w-auto">
              <button
                onClick={() => setViewMode("day")}
                className={`flex-1 sm:flex-none px-3 py-2 text-xs font-medium transition-colors ${viewMode === "day" ? "bg-indigo-600 text-white" : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50"}`}
              >
                <Calendar size={12} className="inline mr-1" /> Day Wise
              </button>
              <button
                onClick={() => setViewMode("all")}
                className={`flex-1 sm:flex-none px-3 py-2 text-xs font-medium transition-colors ${viewMode === "all" ? "bg-indigo-600 text-white" : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50"}`}
              >
                <FileText size={12} className="inline mr-1" /> All Receipts
              </button>
            </div>
          </div>

          {/* Date Picker (day mode) */}
          {viewMode === "day" && (
            <div className="min-w-0">
              <label className="text-xs font-medium text-slate-500 mb-1 block">Date</label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white"
              />
            </div>
          )}

          {/* Class Filter */}
          <div className={`min-w-0 ${viewMode === "day" ? "" : "col-span-2 sm:col-span-1"}`}>
            <label className="text-xs font-medium text-slate-500 mb-1 block">Class</label>
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white w-full sm:w-auto sm:min-w-[120px]"
            >
              <option value="">All Classes</option>
              {classes.map((c: any) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className="col-span-2 sm:col-span-1 sm:flex-1 sm:min-w-[220px]">
            <label className="text-xs font-medium text-slate-500 mb-1 block">Search</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Student name, admission no, receipt no..."
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                className="w-full pl-8 pr-8 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-white placeholder-slate-400"
              />
              {filterSearch && (
                <button onClick={() => setFilterSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Refresh */}
          <button
            onClick={fetchReceipts}
            className="col-span-2 sm:col-span-1 w-full sm:w-auto px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* ═══ SUMMARY CARDS ═══ */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center">
          <p className="text-xs text-slate-500">Students Paid</p>
          <p className="text-lg sm:text-xl font-bold text-violet-600">{studentRows.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center">
          <p className="text-xs text-slate-500">Total Receipts</p>
          <p className="text-lg sm:text-xl font-bold text-indigo-600">{receiptCount}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center">
          <p className="text-xs text-slate-500">Total Collection</p>
          <p className="text-lg sm:text-xl font-bold text-emerald-600">₹{totalCollection.toLocaleString("en-IN")}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center">
          <p className="text-xs text-slate-500">Cash</p>
          <p className="text-lg sm:text-xl font-bold text-green-600">₹{totalCash.toLocaleString("en-IN")}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center">
          <p className="text-xs text-slate-500">Online / Other</p>
          <p className="text-lg sm:text-xl font-bold text-blue-600">₹{totalOnline.toLocaleString("en-IN")}</p>
        </div>
      </div>

      {/* ═══ BULK PRINT BAR ═══ */}
      {filteredReceipts.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              onClick={selectAll}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              {selectedReceipts.length === filteredReceipts.length ? "Deselect All" : "Select All"}
            </button>
            <span className="text-xs text-slate-500">{selectedStudents} student{selectedStudents !== 1 ? "s" : ""} selected</span>
          </div>
          <button
            onClick={bulkPrint}
            disabled={selectedReceipts.length === 0}
            className="px-4 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <Printer size={12} /> Bulk Print ({new Set(selectedReceipts.map(baseNo)).size})
          </button>
        </div>
      )}

      {/* ═══ RECEIPTS TABLE ═══ */}
      {loading ? (
        <div className="text-center py-12 text-slate-400">
          <div className="animate-spin w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full mx-auto mb-2" />
          Loading receipts...
        </div>
      ) : filteredReceipts.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-12 text-center shadow-sm">
          <FileText size={48} className="mx-auto text-slate-300 dark:text-slate-600 mb-4" />
          <h3 className="text-lg font-semibold text-slate-600 dark:text-slate-400">No Receipts Found</h3>
          <p className="text-sm text-slate-400 mt-2">
            {viewMode === "day"
              ? `No payments recorded on ${formatDate(filterDate)}`
              : "No receipts match your filters"}
          </p>
        </div>
      ) : viewMode === "day" ? (
        /* ─── Day View: Single flat table ─── */
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-indigo-50 dark:bg-indigo-950/30 border-b border-slate-200 dark:border-slate-700">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
              <Calendar size={16} className="text-indigo-500" />
              {formatDate(filterDate)} — {studentRows.length} student{studentRows.length !== 1 ? "s" : ""} • {receiptCount} receipt{receiptCount !== 1 ? "s" : ""}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                {studentHead(<input type="checkbox" checked={selectedReceipts.length === filteredReceipts.length && filteredReceipts.length > 0} onChange={selectAll} className="rounded border-slate-300" />)}
              </thead>
              <tbody>
                {renderStudentRows(studentRows)}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ─── All View: Grouped by date (collapsible) ─── */
        <div className="space-y-3">
          {dateKeys.map((dateKey) => {
            const group = groupedByDate[dateKey];
            const isExpanded = expandedDates.has(dateKey);
            const groupTotal = group.reduce((s, r) => s + r.amount, 0);
            const groupRows = groupStudents(group);
            const groupReceipts = new Set(group.map((r) => baseNo(r.receiptNo))).size;

            return (
              <div key={dateKey} className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                {/* Date Group Header */}
                <button
                  onClick={() => toggleDateGroup(dateKey)}
                  className="w-full px-3 sm:px-4 py-3 flex flex-wrap gap-2 items-center justify-between bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-700/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Calendar size={16} className="text-indigo-500" />
                    <span className="text-sm font-bold text-slate-800 dark:text-white">{dateKey}</span>
                    <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300 rounded-full text-xs font-medium">
                      {groupRows.length} student{groupRows.length !== 1 ? "s" : ""} • {groupReceipts} receipt{groupReceipts !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-emerald-600">₹{groupTotal.toLocaleString("en-IN")}</span>
                    {isExpanded ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                  </div>
                </button>

                {/* Receipts Table (collapsible) */}
                {isExpanded && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        {studentHead(<input type="checkbox" onChange={() => {
                          const groupNos = group.map(r => r.receiptNo);
                          const allSelected = groupNos.every(n => selectedReceipts.includes(n));
                          if (allSelected) setSelectedReceipts(prev => prev.filter(n => !groupNos.includes(n)));
                          else setSelectedReceipts(prev => [...new Set([...prev, ...groupNos])]);
                        }} checked={group.every(r => selectedReceipts.includes(r.receiptNo))} className="rounded border-slate-300" />)}
                      </thead>
                      <tbody>
                        {renderStudentRows(groupRows)}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FeeReceiptsPage;
