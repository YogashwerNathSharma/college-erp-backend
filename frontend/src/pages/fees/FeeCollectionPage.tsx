import React, { useState, useEffect } from "react";





import { createPortal } from "react-dom";





import { API_BASE_URL } from "../../config/api";





import axios from "axios"; import { useNavigate as useNavigateTr } from "react-router-dom";





import toast from "react-hot-toast";





import { printDocument } from "../../utils/print";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import StudentNavBar from "../../components/common/StudentNavBar";











const API = `${API_BASE_URL}/api`;











interface StudentInfo {





  name: string;





  admissionNo: string;





  fatherName: string;





  phone: string;





  class: string;





  section: string;





  rollNumber: string;





  enrollmentId: string;





}











interface Payment {





  id: string;





  amount: number;





  method: string;





  reference: string | null;





  receiptNo: string;





  paymentDate: string;





}











interface FeeStructureItem {





  feeHeadId: string;





  amount: number;





  frequency: string;





  feeHead: { id: string; name: string; code: string };





}











interface StudentFeeItemRecord {





  id: string;





  feeHeadId: string;





  name: string;





  amount: number;

  concession?: number;

  frequency: string;

}

interface FeeRecord {





  id: string;





  feeStructureId: string;





  totalAmount: number;





  discountAmount: number;





  fineAmount: number;





  netAmount: number;





  paidAmount: number;





  balanceAmount: number;





  installmentNo: number;





  dueDate: string;





  status: "PENDING" | "PARTIAL" | "PAID" | "OVERDUE";





  payments: Payment[];





  feeStructure: {





    name: string;





    feeHead?: string;





    items?: FeeStructureItem[];





  };





  items?: StudentFeeItemRecord[];

  discounts?: { amount: number; feeDiscount?: { name?: string; applicableHeadIds?: string[] } }[];





}











interface FeeSummary {





  totalAmount: number;





  totalDiscount: number;





  totalFine: number;





  totalNet: number;





  totalPaid: number;





  totalBalance: number;





}











interface PaymentModalData {





  studentFeeId: string;





  balance: number;





  feeHead: string;





  installmentNo: number;





  feeItems: { name: string; amount: number }[];





  paidAmount: number;





  totalAmount: number;





}











interface FeeDiscountOption {





  id: string;





  name: string;





  type: "PERCENTAGE" | "FIXED";





  value: number;





  description?: string;





}











const statusColors: Record<string, string> = {





  PENDING: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",





  PARTIAL: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",





  PAID: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",





  OVERDUE: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",





};











const FeeCollectionPage: React.FC = () => {





  const [searchQuery, setSearchQuery] = useState("");





  const [loading, setLoading] = useState(false);





  const goTo = useNavigateTr();
  const [student, setStudent] = useState<StudentInfo | null>(null);





  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);





  // Class / section / open student live in the URL (audit 3.1) — refresh or
  // Back keeps them; after collecting a payment, ▶ Next student is one click.
  const [urlFilters, setUrlFilter] = useUrlFilters({ classId: "", sectionId: "", enr: "" });
  const selectedClass = urlFilters.classId;
  const setSelectedClass = (v: string) => setUrlFilter("classId", v);
  // Students of the chosen class/section (for Prev/Next) + the open one.
  const [classStudents, setClassStudents] = useState<any[]>([]);
  const [currentEnr, setCurrentEnr] = useState("");
  const fromFilterRef = React.useRef(false);





  const selectedSection = urlFilters.sectionId;
  const setSelectedSection = (v: string) => setUrlFilter("sectionId", v);





  const [sections, setSections] = useState<{ id: string; name: string }[]>([]);





  const [fees, setFees] = useState<FeeRecord[]>([]);





  const [summary, setSummary] = useState<FeeSummary | null>(null);





  const [paymentModal, setPaymentModal] = useState<PaymentModalData | null>(null);





  const [paymentForm, setPaymentForm] = useState({





    amount: "",





    method: "CASH",





    reference: "",





    remarks: "",





    discountId: "",





    discountAmount: "",





    selectedItems: null as number[] | null,





    fineAmount: "",





  });





  const [submitting, setSubmitting] = useState(false);





  const [searchResults, setSearchResults] = useState<any[]>([]);





  const [lastReceipt, setLastReceipt] = useState<any>(null);





  const [assigning, setAssigning] = useState(false);





  const [discounts, setDiscounts] = useState<FeeDiscountOption[]>([]);





  const [academicYearId, setAcademicYearId] = useState("");











  useEffect(() => {





    fetchDiscounts();





    // Fetch active academic year first, then classes for that year





    (async () => {





      try {





        const res = await axios.get(`${API}/academic`);





        const years = res.data?.data || [];





        const active = years.find((y: any) => y.isActive) || years[0];





        if (active) {





          setAcademicYearId(active.id);





          fetchClasses(active.id);





        } else {





          fetchClasses();





        }





      } catch { fetchClasses(); }





    })();





    const params = new URLSearchParams(window.location.search);





    const studentParam = params.get("student");





    if (studentParam) {





      setSearchQuery(studentParam);





      setTimeout(() => {





        document.getElementById("fee-search-btn")?.click(); // → handleAdvancedSearch → handleSearch(q)





      }, 500);





    }





  }, []);











  useEffect(() => {





    if (selectedClass) fetchSections();





    else setSections([]);





  }, [selectedClass]);











  // Remember the class list from "Search by class" for Prev/Next.
  useEffect(() => {
    if (fromFilterRef.current && searchResults.length > 0) setClassStudents(searchResults);
  }, [searchResults]);

  // Step 2: as soon as the results list appears, jump focus straight into it (first row)
  // so the cashier can just press Enter to open that student — no mouse, no wandering Tabs.
  useEffect(() => {
    if (searchResults.length > 0) {
      setTimeout(() => firstResultRowRef.current?.focus(), 0);
    }
  }, [searchResults]);

  // Step 3: once a student's fee page is open, jump focus straight to the inline
  // Amount field (the one next to "Pay Selected") — no popup/modal, stays on this page.
  useEffect(() => {
    if (student) {
      setTimeout(() => payAmountInputRef.current?.focus(), 0);
    }
  }, [student]);

  // Refresh / Back: reload the class list, then the student that was open.
  useEffect(() => {
    const enr = urlFilters.enr;
    (async () => {
      if (urlFilters.classId) await handleAdvancedSearch(); // same fee-module endpoint as the Search button
      if (enr) await handleSearchByEnrollment(enr);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global search se "Collect Fee" (page pehle se khula ho): URL ka ?enr= badalta hai
  // lekin page dobara mount nahi hota — naya student yahan load karo.
  const enrFirstRun = React.useRef(true);
  useEffect(() => {
    if (enrFirstRun.current) { enrFirstRun.current = false; return; }
    const enr = urlFilters.enr;
    if (enr && enr !== currentEnr) handleSearchByEnrollment(enr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlFilters.enr]);

  const fetchClasses = async (yearId?: string) => {





    try {





      const res = await axios.get(`${API}/class`, { params: yearId ? { academicYearId: yearId } : {} });





      if (res.data.success) setClasses(res.data.data || []);





    } catch (e) { console.error(e); }





  };











  const fetchSections = async () => {





    try {





      const res = await axios.get(`${API}/section`, { params: { classId: selectedClass } });





      if (res.data.success) setSections((res.data.data || []).filter((s: any) => s.isActive !== false));





    } catch (e) { console.error(e); }





  };











  const handleFilterSearch = async () => {
    fromFilterRef.current = true;





    if (!selectedClass) {





      toast.error("Please select a class");





      return;





    }





    setSearchQuery("");





    setLoading(true);





    setStudent(null);





    setFees([]);





    setSummary(null);





    setSearchResults([]);





    try {





      const res = await axios.get(`${API}/students`, {





        params: { 





          classId: selectedClass, 





          ...(selectedSection && { sectionId: selectedSection }),





          limit: 500





        },





      });






      const students = res.data?.data?.students || res.data?.data || [];





      if (students.length > 0) {





        setSearchResults(students.map((s: any) => ({





          enrollmentId: s.enrollments?.[0]?.id || s.id,





          name: `${s.firstName || ""} ${s.lastName || ""}`.trim(),





          admissionNo: s.admissionNo || "",





          fatherName: s.fatherName || "",





          className: s.enrollments?.[0]?.class?.name || "",





          sectionName: s.enrollments?.[0]?.section?.name || "",





        })));





      } else {





        toast.error("No students found for selected class");





      }





    } catch (error: any) {





      toast.error(error.response?.data?.error || "Search failed");





    } finally {





      setLoading(false);





    }





  };











  const fetchDiscounts = async () => {





    try {





      const res = await axios.get(`${API}/fees/discounts`);





      const data = res.data.data || res.data;





      setDiscounts(Array.isArray(data) ? data.filter((d: any) => d.isActive !== false) : []);





    } catch (error) {





      console.error("Failed to fetch discounts:", error);





    }





  };











  // (free-text debounce search removed — search now runs from the filter form)











  const handleSearch = async () => {
    // Name/admission search — not a class list, so no Prev/Next.
    fromFilterRef.current = false;
    setClassStudents([]);
    setCurrentEnr("");
    setUrlFilter("enr", "");





    if (!searchQuery.trim()) {





      toast.error("Enter name, admission number, or class to search");





      return;





    }











    setSelectedClass("");





    setSelectedSection("");





    setLoading(true);





    setStudent(null);





    setFees([]);





    setSummary(null);





    setSearchResults([]);











    try {





      const res = await axios.get(`${API}/fees/collection/search`, {





        params: { q: searchQuery.trim() },





      });











      if (res.data.type === "single" && res.data.data) {





        setStudent(res.data.data.student);





        setFees(res.data.data.fees || []);





        setSummary(res.data.data.summary || null);





      } else if (res.data.type === "multiple" && res.data.results?.length > 0) {





        setSearchResults(res.data.results);





      } else if (res.data.student) {





        setStudent(res.data.student);





        setFees(res.data.fees || []);





        setSummary(res.data.summary || null);





      } else {





        toast.error("No students found");





      }





    } catch (error: any) {





      toast.error(error.response?.data?.error || "Student not found");





    } finally {





      setLoading(false);





    }





  };











  const handleSearchByEnrollment = async (enrollmentId: string) => {
    setCurrentEnr(enrollmentId);
    setUrlFilter("enr", enrollmentId);





    setLoading(true);





    setSearchResults([]);





    try {





      const res = await axios.get(`${API}/fees/collection/student/${enrollmentId}`);





      setStudent(res.data.student);





      setFees(res.data.fees);





      setSummary(res.data.summary);





      setSearchQuery("");





    } catch (error: any) {





      toast.error(error.response?.data?.error || "Failed to load fees");





    } finally {





      setLoading(false);





    }





  };











  const handleAssignFees = async () => {





    if (!student?.enrollmentId) return;





    setAssigning(true);





    try {





      await axios.post(`${API}/fees/collection/assign/student`, {





        enrollmentId: student.enrollmentId,





      });





      toast.success("Fees assigned successfully");





      handleSearchByEnrollment(student.enrollmentId);





    } catch (error: any) {





      toast.error(error.response?.data?.error || "Failed to assign fees");





    } finally {





      setAssigning(false);





    }





  };











  const openPaymentModal = (fee: FeeRecord) => {





    let feeItems: { name: string; amount: number }[] = [];











    if (fee.items && fee.items.length > 0) {





      feeItems = fee.items.map((item) => ({





        name: item.name || "Fee",





        amount: item.amount || 0,





      }));





    } else if (fee.feeStructure?.items && fee.feeStructure.items.length > 0) {





      feeItems = fee.feeStructure.items.map((item) => ({





        name: item.feeHead?.name || "Fee",





        amount: item.amount || 0,





      }));





    }











    setPaymentModal({





      studentFeeId: fee.id,





      balance: fee.balanceAmount,





      feeHead: fee.feeStructure?.name || "Fee",





      installmentNo: fee.installmentNo,





      feeItems,





      paidAmount: fee.paidAmount,





      totalAmount: fee.netAmount,





    });





    setPaymentForm({





      amount: fee.balanceAmount.toString(),





      method: "CASH",





      reference: "",





      remarks: "",





      discountId: "",





      discountAmount: "",





      selectedItems: feeItems.map((_, i) => i),





      fineAmount: "",





    });





  };











  const handleDiscountSelect = (discountId: string) => {





    if (!discountId || !paymentModal) {





      setPaymentForm((prev) => ({ ...prev, discountId: "", discountAmount: "", amount: paymentModal?.balance.toString() || "" }));





      return;





    }











    const selectedDiscount = discounts.find((d) => d.id === discountId);





    if (!selectedDiscount) return;











    let discountAmt = 0;





    if (selectedDiscount.type === "FIXED") {





      discountAmt = selectedDiscount.value;





    } else if (selectedDiscount.type === "PERCENTAGE") {





      discountAmt = Math.round((paymentModal.balance * selectedDiscount.value) / 100);





    }











    if (discountAmt > paymentModal.balance) discountAmt = paymentModal.balance;











    const newPayAmount = paymentModal.balance - discountAmt;











    setPaymentForm((prev) => ({





      ...prev,





      discountId,





      discountAmount: discountAmt.toString(),





      amount: newPayAmount.toString(),





    }));





  };











  const handleCollectPayment = async () => {





    if (!paymentModal) return;





    const amount = parseFloat(paymentForm.amount) || 0;





    const discount = parseFloat(paymentForm.discountAmount) || 0;











    if (amount + discount <= 0) {





      toast.error("Enter a valid amount or apply a discount");





      return;





    }





    if (amount < 0) {





      toast.error("Amount cannot be negative");





      return;





    }





    if (amount + discount > paymentModal.balance + 0.01) {





      // More than this installment's balance, no discount/fine → split it over
      // the following months automatically (same as "Any Amount Pay").
      if (discount <= 0 && !(parseFloat(paymentForm.fineAmount) > 0)) {
        setPaymentModal(null);
        setAutoPay({ amount: String(amount), method: paymentForm.method || "CASH", reference: paymentForm.reference || "", remarks: paymentForm.remarks || "" });
        setAutoPreview(null); setAutoPreviewErr("");
        toast("Amount is more than this installment — it will be spread over the next months automatically. Check the preview and click Collect.", { icon: "💰" });
        return;
      }
      toast.error("Amount + Discount cannot exceed balance");





      return;





    }











    setSubmitting(true);





    try {





      const res = await axios.post(`${API}/fees/collection/collect`, {





        studentFeeId: paymentModal.studentFeeId,





        amount,





        method: paymentForm.method,





        reference: paymentForm.reference || undefined,





        remarks: paymentForm.remarks || undefined,





        discountAmount: discount || undefined,





        discountId: paymentForm.discountId || undefined,





        fineAmount: parseFloat(paymentForm.fineAmount) || undefined,





        selectedItems: paymentForm.selectedItems || undefined,





      });











      toast.success(`Payment collected! Receipt: ${res.data.receiptNo}`);





      const selectedIdxs = paymentForm.selectedItems || paymentModal.feeItems.map((_, i) => i);





      const selectedFeeItems = selectedIdxs.map((i: number) => paymentModal.feeItems[i]).filter(Boolean);





      setLastReceipt({





        ...res.data,





        _selectedFeeItems: selectedFeeItems,





        _fineAmount: parseFloat(paymentForm.fineAmount) || 0,





      });





      setPaymentModal(null);











      if (student?.enrollmentId) {





        handleSearchByEnrollment(student.enrollmentId);





      }





    } catch (error: any) {





      toast.error(error.response?.data?.error || "Payment failed");





    } finally {





      setSubmitting(false);





    }





  };











  // ═══ AUTO-SPLIT PAYMENT: any amount → oldest unpaid months first ═══
  const [autoPay, setAutoPay] = useState<{ amount: string; method: string; reference: string; remarks: string } | null>(null);
  // Keyboard-only collection flow: Tab order is Search -> Amount -> Collect/Print.
  // The ref always points at the latest handlePrintReceipt closure (updated every render)
  // so it can be called safely from inside handleAutoPay without a stale "lastReceipt".
  const collectBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const handlePrintReceiptRef = React.useRef<() => void>(() => {});
  // Full keyboard flow refs: Name -> (search) -> first result row -> (select) -> Any Amount button.
  const nameInputRef = React.useRef<HTMLInputElement | null>(null);
  const firstResultRowRef = React.useRef<HTMLTableRowElement | null>(null);
  const anyAmountBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const payAmountInputRef = React.useRef<HTMLInputElement | null>(null);
  const payNowBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const [autoPreview, setAutoPreview] = useState<any>(null);
  const [autoPreviewErr, setAutoPreviewErr] = useState("");
  const [autoSaving, setAutoSaving] = useState(false);
  const saveLockRef = React.useRef(false); // double-click guard: ek payment = ek hi save
  // Receipt design (Classic / Modern) — Fee Settings se, print ke liye cache
  useEffect(() => {
    axios.get(`${API}/fees/settings`).then((r) => { if (r.data?.data) localStorage.setItem("feeSettings", JSON.stringify(r.data.data)); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!autoPay || !student?.enrollmentId) return;
    const amt = parseFloat(autoPay.amount) || 0;
    if (amt <= 0) { setAutoPreview(null); setAutoPreviewErr(""); return; }
    const t = setTimeout(() => {
      axios.post(`${API}/fees/collection/collect-auto`, { enrollmentId: student.enrollmentId, amount: amt, dryRun: true })
        .then((r) => { setAutoPreview(r.data); setAutoPreviewErr(""); })
        .catch((e) => { setAutoPreview(null); setAutoPreviewErr(e?.response?.data?.error || "Preview failed"); });
    }, 400);
    return () => clearTimeout(t);
  }, [autoPay?.amount, student?.enrollmentId]);

  // Keep the ref pointed at the freshest handlePrintReceipt closure every render,
  // so handleAutoPay can call it right after collecting without a stale lastReceipt.
  useEffect(() => { handlePrintReceiptRef.current = handlePrintReceipt; });

  const handleAutoPay = async () => {
    if (!autoPay || !student?.enrollmentId) return;
    const amt = parseFloat(autoPay.amount) || 0;
    if (amt <= 0) { toast.error("Enter a valid amount"); return; }
    if ((autoPay.method === "CHEQUE" || autoPay.method === "UPI" || autoPay.method === "BANK_TRANSFER" || autoPay.method === "ONLINE") && !autoPay.reference.trim()) {
      toast.error("Reference / Transaction no. is required for this payment mode"); return;
    }
    if (saveLockRef.current) return;
    // Open the receipt window synchronously, inside this click/Enter handler — once we're
    // past an "await", the browser's popup blocker silently blocks window.open(). Same
    // pattern collectNow already uses.
    const win = window.open("", "_blank", "width=900,height=700");
    win?.document.write("<p style='font-family:sans-serif;padding:24px'>Saving payment, opening receipt...</p>");
    saveLockRef.current = true;
    setAutoSaving(true);
    try {
      const res = await axios.post(`${API}/fees/collection/collect-auto`, {
        enrollmentId: student.enrollmentId, amount: amt, method: autoPay.method,
        reference: autoPay.reference || undefined, remarks: autoPay.remarks || undefined,
      });
      const d = res.data;
      const sm = d.allocationSummary || {};
      const parts: string[] = [];
      if (sm.fullCount > 0) parts.push(sm.fullFrom === sm.fullTo ? `${sm.fullFrom} (Full)` : `${sm.fullFrom} to ${sm.fullTo} (Full)`);
      if (sm.partialMonth) parts.push(`${sm.partialMonth} Partial - Paid Rs ${Number(sm.partialPaid).toLocaleString("en-IN")}, Due Rs ${Number(sm.partialBalance).toLocaleString("en-IN")}`);
      setLastReceipt({ ...d, _selectedFeeItems: d.feeInfo?.feeItems || [], _feePeriod: parts.join(" | ") });
      toast.success(`Payment collected! Receipt: ${d.receiptNo}`);
      setAutoPay(null); setAutoPreview(null);
      handleSearchByEnrollment(student.enrollmentId);
      // Auto-print using the window we already opened above (synchronously, at click
      // time) — lets a cashier do the whole "search -> amount -> collect" flow with no
      // extra click to separately hit "Print Receipt" afterwards.
      await printCombinedReceipt(d.receiptNo, win);
    } catch (e: any) {
      win?.close();
      toast.error(e?.response?.data?.error || "Payment failed");
    } finally {
      setAutoSaving(false);
      saveLockRef.current = false;
    }
  };

  // Reprint ONE combined receipt for an auto-split payment (e.g. Rs 5000 spread over months)
  // silent = true: error par window band / toast nahi (caller purani receipt dikha dega)
  const printCombinedReceipt = async (receiptNo: string, win?: Window | null, silent = false): Promise<boolean> => {
    try {
      const res = await axios.get(`${API}/fees/collection/combined-receipt`, { params: { receiptNo } });
      const d = res.data?.data;
      if (!d) { if (!silent) { win?.close(); toast.error("Receipt not found"); } return false; }
      printDocument("fee_receipt", {
        receiptNo: d.receiptNo, paymentDate: d.paymentDate,
        studentName: d.studentName, admissionNo: d.admissionNo, fatherName: d.fatherName,
        className: d.className, section: d.section, rollNumber: d.rollNumber, session: d.session,
        feeHead: d.feeHead, feeItems: d.feeItems, amount: d.amount, method: d.method,
        installmentNet: d.amount, balance: d.balance,
        annualFee: d.annualFee, annualDiscount: d.annualDiscount,
        totalPaidTillDate: d.totalPaidTillDate, annualBalance: d.annualBalance,
        feePeriod: d.feePeriod, monthLines: d.monthLines, photoUrl: d.photoUrl,
      }, win);
      return true;
    } catch (e: any) {
      if (!silent) { win?.close(); toast.error(e?.response?.data?.error || "Could not load combined receipt"); }
      return false;
    }
  };
  const isSplitReceipt = (p: any) =>
    /-\d+$/.test(p?.receiptNo || "") || String(p?.remarks || "").includes("[Auto-split receipt");

  const handlePrintReceipt = async () => {





    if (!lastReceipt || !student) return;
    // Server se poora hisaab (fee, discount, payable, jama, baki) — na mile to purani receipt
    const win = window.open("", "_blank", "width=900,height=700");
    win?.document.write("<p style='font-family:sans-serif;padding:24px'>Loading receipt...</p>");
    if (lastReceipt.receiptNo && (await printCombinedReceipt(String(lastReceipt.receiptNo), win, true))) return;





    const feeItems = (lastReceipt._selectedFeeItems?.length > 0





      ? lastReceipt._selectedFeeItems





      : (lastReceipt.feeInfo?.feeItems || [])





    ).map((item: any) => ({





      name: item.name || item.feeHead?.name || "Fee",





      amount: item.amount || 0,





    })).filter((item: any) => item.name && item.amount > 0);











    printDocument("fee_receipt", {





      receiptNo: lastReceipt.receiptNo,





      paymentDate: lastReceipt.payment.paymentDate,





      studentName: student.name,





      admissionNo: student.admissionNo,





      fatherName: student.fatherName,





      className: student.class,





      section: student.section,





      feeHead: feeItems.map((f: any) => f.name).join(", ") || lastReceipt.feeInfo.feeHead || "Fee",





      feeItems: feeItems,





      amount: lastReceipt.payment.amount,











      method: lastReceipt.payment.method,





      rollNumber: student.rollNumber,





      balance: lastReceipt.feeInfo.balanceAmount ?? 0,
      annualBalance: lastReceipt.remainingBalance ?? 0,
      // Only show discount on receipt if it was part of THIS payment (not previous ones)
      discountAmount: lastReceipt.payment?.discountAmount || 0,
      discountName: lastReceipt.payment?.discountName || "",
      discountType: lastReceipt.payment?.discountType || "",
      discountValue: lastReceipt.payment?.discountValue || 0,





      totalPaidTillDate: lastReceipt.totalPaidTillDate || lastReceipt.feeInfo.paidAmount || lastReceipt.payment.amount,





      installmentNo: lastReceipt.feeInfo.installmentNo,
      installmentAmount: lastReceipt.feeInfo.totalAmount || 0,
      installmentNet: lastReceipt.feeInfo.netAmount || 0,
      annualFee: lastReceipt.totalAnnualFee || summary?.totalAmount || 0,
      annualDiscount: summary?.totalDiscount || 0,
      feePeriod: lastReceipt._feePeriod ? lastReceipt._feePeriod : lastReceipt.monthsCovered?.from && lastReceipt.monthsCovered?.to
        ? `${lastReceipt.monthsCovered.from} to ${lastReceipt.monthsCovered.to}`
        : "",
      session: lastReceipt.studentInfo?.session || "",





    }, win);





  };











  // ═══ NEW UI: multi-field search (Name / Sr No / Father Name / Class / Section) ═══
  const [filters, setFilters] = useState({ name: "", srNo: "", fatherName: "" });
  const [resultFilter, setResultFilter] = useState("");
  const [selectedFeeIds, setSelectedFeeIds] = useState<string[]>([]);
  const [expandedFeeId, setExpandedFeeId] = useState<string | null>(null);
  const keepExpandRef = React.useRef<string | null>(null);
  const [concDraft, setConcDraft] = useState<Record<string, string>>({});
  const [concSaving, setConcSaving] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const keepSelRef = React.useRef<{ ids: string[]; full: boolean; amount: string } | null>(null);
  const [payMode, setPayMode] = useState<{ method: string; reference: string }>({ method: "CASH", reference: "" });
  const [collecting, setCollecting] = useState(false);

  // New student / refreshed fees → clear month selection, open first unpaid installment
  useEffect(() => {
    const keep = keepSelRef.current;
    keepSelRef.current = null;
    if (keep) {
      // concession ke baad selection wahi rahe, amount naye baki ke hisaab se
      const ids = keep.ids.filter((id) => fees.some((f) => f.id === id && f.balanceAmount > 0));
      const sum = fees.filter((f) => ids.includes(f.id)).reduce((t, f) => t + (f.balanceAmount || 0), 0);
      setSelectedFeeIds(ids);
      setPayAmount(keep.full ? (ids.length ? String(Math.round(sum * 100) / 100) : "") : keep.amount);
    } else {
      setSelectedFeeIds([]);
      setPayAmount("");
    }
    setConcDraft({});
    if (keepExpandRef.current && fees.some((f) => f.id === keepExpandRef.current)) {
      setExpandedFeeId(keepExpandRef.current);
      keepExpandRef.current = null;
      return;
    }
    const firstDue = fees.find((f) => f.balanceAmount > 0);
    setExpandedFeeId(firstDue ? firstDue.id : null);
  }, [fees]);

  const handleAdvancedSearch = async () => {
    const name = filters.name.trim();
    const srNo = filters.srNo.trim();
    const fatherName = filters.fatherName.trim();
    if (!name && !srNo && !fatherName && !selectedClass) {
      if (searchQuery.trim()) { handleSearch(); return; }
      toast.error("Fill at least one of Name, Sr No, Father Name or Class");
      return;
    }
    fromFilterRef.current = true;
    setSearchQuery("");
    setLoading(true);
    setStudent(null);
    setFees([]);
    setSummary(null);
    setSearchResults([]);
    setResultFilter("");
    setCurrentEnr("");
    setUrlFilter("enr", "");
    try {
      const res = await axios.post(`${API}/fees/collection/search-advanced`, {
        name: name || undefined,
        srNo: srNo || undefined,
        fatherName: fatherName || undefined,
        classId: selectedClass || undefined,
        sectionId: selectedSection || undefined,
        academicYearId: academicYearId || undefined,
        limit: 500,
      });
      const mapped: any[] = res.data?.results || [];
      if (mapped.length === 1) {
        setClassStudents([]);
        await handleSearchByEnrollment(mapped[0].enrollmentId);
      } else if (mapped.length > 1) {
        setSearchResults(mapped);
      } else {
        toast.error("No student found for this filter");
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.response?.data?.error || "Search failed");
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = () => {
    setFilters({ name: "", srNo: "", fatherName: "" });
    setSelectedClass("");
    setSelectedSection("");
    setSearchQuery("");
    setSearchResults([]);
    setResultFilter("");
  };

  const closeStudent = () => {
    setStudent(null);
    setFees([]);
    setSummary(null);
    setCurrentEnr("");
    setUrlFilter("enr", "");
    if (classStudents.length > 0) setSearchResults(classStudents);
  };

  const getFeeItems = (fee: FeeRecord): { name: string; amount: number }[] => {
    if (fee.items && fee.items.length > 0) return fee.items.map((i) => ({ name: i.name || "Fee", amount: i.amount || 0 }));
    if (fee.feeStructure?.items && fee.feeStructure.items.length > 0)
      return fee.feeStructure.items.map((i) => ({ name: i.feeHead?.name || "Fee", amount: i.amount || 0 }));
    return [];
  };

  // Transport / bus wala fee head pehchanne ke liye
  const isTransportName = (n?: string) => /transport|bus|van|vehicle|conveyance/i.test(n || "");
  // Fee type ke hisaab se icon: Transport 🚌, Hostel 🏠, Library 📚, Lab 🔬, Exam 📝
  const feeIcon = (n?: string) => {
    const s = n || "";
    if (isTransportName(s)) return "🚌";
    if (/hostel|mess|boarding/i.test(s)) return "🏠";
    if (/librar/i.test(s)) return "📚";
    if (/lab|practical|science|computer/i.test(s)) return "🔬";
    if (/exam/i.test(s)) return "📝";
    return "";
  };
  const feeIcons = (fee: FeeRecord) => Array.from(new Set(getFeeItems(fee).map((i) => feeIcon(i.name)).filter(Boolean)));

  // Fee-type wise breakup: Amount | Concession | Amt Payable | Amt Paid | Due
  // Concession: discount ke applicable fee heads par (warna sab heads par proportion me)
  // Paid: pehle se jama + abhi jama (paidNow), fee-type order me adjust
  const getItemBreakup = (fee: FeeRecord, paidNow = 0) => {
    const raw: { name: string; amount: number; feeHeadId?: string }[] =
      fee.items && fee.items.length > 0
        ? fee.items.map((i) => ({ name: i.name || "Fee", amount: i.amount || 0, feeHeadId: i.feeHeadId, itemId: i.id, own: i.concession || 0 }))
        : fee.feeStructure?.items && fee.feeStructure.items.length > 0
          ? fee.feeStructure.items.map((i) => ({ name: i.feeHead?.name || "Fee", amount: i.amount || 0, feeHeadId: i.feeHeadId }))
          : [{ name: fee.feeStructure?.name || "Fee", amount: fee.totalAmount || 0 }];
    const rows = raw.map((r: any) => ({ ...r, itemId: r.itemId as string | undefined, own: (r.own || 0) as number, concession: Math.min(r.own || 0, r.amount), payable: 0, paid: 0, paidNow: 0, due: 0 }));
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const spread = (amt: number, idxs: number[]) => {
      let left = amt;
      const cap = (i: number) => Math.max(0, rows[i].amount - rows[i].concession);
      const base = idxs.reduce((s, i) => s + cap(i), 0);
      if (base <= 0) return left;
      idxs.forEach((i, k) => {
        const share = k === idxs.length - 1 ? left : r2((amt * cap(i)) / base);
        const put = Math.min(share, cap(i), left);
        rows[i].concession = r2(rows[i].concession + put);
        left = r2(left - put);
      });
      return left;
    };
    const all = rows.map((_, i) => i);
    let leftover = 0;
    (fee.discounts || []).forEach((d) => {
      const heads = d.feeDiscount?.applicableHeadIds || [];
      const idxs = heads.length ? all.filter((i) => rows[i].feeHeadId && heads.includes(rows[i].feeHeadId!)) : all;
      leftover += spread(d.amount || 0, idxs.length ? idxs : all);
    });
    const placed = rows.reduce((s, r) => s + r.concession, 0);
    const diff = r2((fee.discountAmount || 0) - placed);
    if (diff > 0.009) spread(diff, all);
    void leftover;
    rows.forEach((r) => (r.payable = r2(r.amount - r.concession)));
    let prev = fee.paidAmount || 0;
    let now = paidNow;
    rows.forEach((r) => {
      const p = Math.min(prev, r.payable);
      r.paid = r2(p);
      prev = r2(prev - p);
      const n = Math.min(now, r.payable - r.paid);
      r.paidNow = r2(Math.max(0, n));
      now = r2(now - r.paidNow);
      r.due = r2(Math.max(0, r.payable - r.paid - r.paidNow));
    });
    return rows;
  };

  // Fee type wise concession save (Enter / = dabane par)
  const saveItemConcession = async (fee: FeeRecord, itemId: string, current: number, amount: number) => {
    const raw = concDraft[itemId];
    if (raw === undefined) return;
    const val = Math.round((parseFloat(raw.replace("=", "")) || 0) * 100) / 100;
    if (Math.abs(val - current) < 0.001) { setConcDraft((d) => { const n = { ...d }; delete n[itemId]; return n; }); return; }
    if (val < 0 || val > amount) { toast.error(`Concession must be between 0 and ${amount}`); return; }
    setConcSaving(itemId);
    try {
      const res = await axios.post(`${API}/fees/collection/item-concession`, { studentFeeId: fee.id, items: [{ itemId, concession: val }] });
      toast.success(res.data?.message || "Concession saved");
      keepExpandRef.current = fee.id;
      keepSelRef.current = { ids: [...selectedFeeIds], full: Math.abs(payAmt - selectedTotal) < 0.01, amount: payAmount };
      if (currentEnr) await handleSearchByEnrollment(currentEnr);
    } catch (e: any) {
      toast.error(e.response?.data?.error || e.response?.data?.message || "Could not save concession");
    } finally {
      setConcSaving(null);
    }
  };

  // Unpaid installments, oldest first (same order the auto-split uses)
  const dueOrdered = [...fees]
    .filter((f) => f.balanceAmount > 0)
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime() || a.installmentNo - b.installmentNo);

  // Tick a month → all older unpaid months get ticked too (fee is always cleared oldest-first)
  const toggleFeeSelect = (fee: FeeRecord) => {
    const idx = dueOrdered.findIndex((f) => f.id === fee.id);
    if (idx < 0) return;
    const isLastSelected = selectedFeeIds.length === idx + 1 && selectedFeeIds.includes(fee.id);
    const next = dueOrdered.slice(0, isLastSelected ? idx : idx + 1);
    setSelectedFeeIds(next.map((f) => f.id));
    setPayAmount(next.length ? String(next.reduce((s, f) => s + f.balanceAmount, 0)) : "");
  };

  const selectedTotal = fees.filter((f) => selectedFeeIds.includes(f.id)).reduce((s, f) => s + f.balanceAmount, 0);

  // Live allocation preview: amount -> oldest unpaid months first (same rule as backend auto-split)
  const monthLabel = (d: string) => new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  const payAmt = Math.max(0, parseFloat(payAmount) || 0);
  const allocation: Record<string, { paidNow: number; after: number; full: boolean }> = {};
  let allocRemaining = payAmt;
  for (const f of dueOrdered) {
    if (allocRemaining <= 0.001) break;
    const p = Math.min(allocRemaining, f.balanceAmount);
    allocation[f.id] = { paidNow: p, after: Math.max(0, f.balanceAmount - p), full: p >= f.balanceAmount - 0.001 };
    allocRemaining -= p;
  }
  const allocIds = dueOrdered.filter((f) => allocation[f.id]).map((f) => f.id);
  const lastAllocId = allocIds[allocIds.length - 1] || null;
  const lastAllocFee = lastAllocId ? fees.find((f) => f.id === lastAllocId) || null : null;
  const fullAlloc = dueOrdered.filter((f) => allocation[f.id]?.full);
  const partialAlloc = dueOrdered.find((f) => allocation[f.id] && !allocation[f.id].full) || null;
  const excessAmount = allocRemaining > 0.001 ? allocRemaining : 0;

  // Final payment breakup: fee-head wise total of all selected months
  const headBreakdown: { name: string; count: number; amount: number }[] = [];
  const extraLines: { label: string; amount: number }[] = [];
  let sumFine = 0;
  let sumDiscount = 0;
  for (const f of dueOrdered) {
    const a = allocation[f.id];
    if (!a) continue;
    const its = getFeeItems(f);
    const itsSum = its.reduce((s, i) => s + i.amount, 0);
    const clean = a.full && f.paidAmount <= 0 && its.length > 0 &&
      Math.abs(itsSum + (f.fineAmount || 0) - (f.discountAmount || 0) - f.balanceAmount) < 0.01;
    if (clean) {
      its.forEach((i) => {
        const h = headBreakdown.find((x) => x.name === i.name);
        if (h) { h.count += 1; h.amount += i.amount; } else headBreakdown.push({ name: i.name, count: 1, amount: i.amount });
      });
      sumFine += f.fineAmount || 0;
      sumDiscount += f.discountAmount || 0;
    } else {
      extraLines.push({ label: `${monthLabel(f.dueDate)} ${a.full ? "(remaining amount)" : "(Partial)"}`, amount: a.paidNow });
    }
  }
  const firstAllocFee = allocIds.length ? fees.find((f) => f.id === allocIds[0]) || null : null;

  // Amount / Concession / Payable / Paid / Due — select kiye mahino ka total
  const allocFees = dueOrdered.filter((f) => allocation[f.id]);
  const sumAmount = allocFees.reduce((s, f) => s + (f.totalAmount || 0) + (f.fineAmount || 0), 0);
  // Live preview: while the admin is typing a concession (before pressing ENTER / =
  // and before the server saves it), use that draft value here instead of waiting for
  // the saved fee.discountAmount — so the Payment Summary updates instantly as you type.
  const sumConcession = allocFees.reduce((s, f) => {
    const items = f.items || [];
    if (items.length === 0) return s + (f.discountAmount || 0);
    const itemsTotal = items.reduce((si, it: any) => {
      const draft = concDraft[it.id];
      const val = draft !== undefined
        ? Math.round((parseFloat(String(draft).replace("=", "")) || 0) * 100) / 100
        : (it.concession || 0);
      return si + val;
    }, 0);
    return s + itemsTotal;
  }, 0);
  const sumPayable = sumAmount - sumConcession;
  const sumPrevPaid = allocFees.reduce((s, f) => s + (f.paidAmount || 0), 0);
  const sumDueAfter = Math.max(0, sumPayable - sumPrevPaid - payAmt);

  const onPayAmountChange = (v: string) => {
    setPayAmount(v);
    let r = Math.max(0, parseFloat(v) || 0);
    const ids: string[] = [];
    for (const f of dueOrdered) { if (r <= 0.001) break; ids.push(f.id); r -= f.balanceAmount; }
    setSelectedFeeIds(ids);
  };

  // NOTE: previously this auto-scrolled the page to the "payment yahan tak" row whenever
  // the amount changed. The row still gets highlighted (that logic lives elsewhere, keyed
  // off lastAllocId) — only the page-jumping scroll is removed, per explicit request.
  // useEffect(() => {
  //   if (!lastAllocId) return;
  //   document.getElementById(`fs-row-${lastAllocId}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  // }, [lastAllocId]);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const paySelected = () => {
    if (payAmt <= 0 || allocIds.length === 0) { toast.error("Select months or enter an amount"); return; }
    if (excessAmount > 0) { toast.error(`Amount exceeds total balance by ${formatCurrency(excessAmount)}`); return; }
    if (allocIds.length === 1 && allocation[allocIds[0]].full) {
      const fee = fees.find((f) => f.id === allocIds[0]);
      if (fee) { openPaymentModal(fee); return; }
    }
    setAutoPay({ amount: String(payAmt), method: "CASH", reference: "", remarks: "" });
    setAutoPreview(null);
    setAutoPreviewErr("");
  };

  // Bina save kiye concession (box me likha, Enter nahi dabaya) — Collect se pehle save karo
  const flushConcessions = async (): Promise<Record<string, number> | null> => {
    const byFee: Record<string, { itemId: string; concession: number }[]> = {};
    for (const [itemId, raw] of Object.entries(concDraft)) {
      const fee = fees.find((f: any) => (f.items || []).some((i: any) => i.id === itemId));
      if (!fee) continue;
      const item: any = (fee as any).items.find((i: any) => i.id === itemId);
      const val = Math.round((parseFloat(String(raw).replace("=", "")) || 0) * 100) / 100;
      if (Math.abs(val - (item.concession || 0)) < 0.001) continue;
      if (val < 0 || val > (item.amount || 0)) { toast.error(`${item.name}: concession must be between 0 and ${item.amount}`); return null; }
      (byFee[fee.id] ||= []).push({ itemId, concession: val });
    }
    try {
      const out: Record<string, number> = {};
      await Promise.all(Object.entries(byFee).map(async ([studentFeeId, items]) => {
        const r = await axios.post(`${API}/fees/collection/item-concession`, { studentFeeId, items });
        out[studentFeeId] = Number(r.data?.balanceAmount ?? 0);
      }));
      return out;
    } catch (e: any) {
      toast.error(e.response?.data?.error || e.response?.data?.message || "Could not save concession");
      return null;
    }
  };

  // Ek click: concession save -> payment -> seedha receipt (koi extra popup nahi)
  const collectNow = async () => {
    if (!student?.enrollmentId || collecting || saveLockRef.current) return;
    if (payAmt <= 0 || allocIds.length === 0) { toast.error("Select months or enter an amount"); return; }
    if (payMode.method !== "CASH" && !payMode.reference.trim()) { toast.error("Reference / Txn No. is required for this payment mode"); return; }
    const hasDraft = Object.keys(concDraft).length > 0;
    if (!hasDraft && excessAmount > 0) { toast.error(`Amount exceeds total balance by ${formatCurrency(excessAmount)}`); return; }
    // window click par hi kholo, warna browser popup block kar deta hai
    const win = window.open("", "_blank", "width=900,height=700");
    win?.document.write("<p style='font-family:sans-serif;padding:24px'>Saving payment, opening receipt...</p>");
    saveLockRef.current = true;
    setCollecting(true);
    try {
      let amt = payAmt;
      if (hasDraft) {
        const ids = [...selectedFeeIds];
        const newBal = await flushConcessions();
        if (!newBal) { win?.close(); return; }
        // Concession can reduce what's actually owed on the selected months — whether this
        // was meant to be a full or a partial payment, never collect more than the new
        // (post-concession) balance of the selected months.
        const newTotal = Math.round(fees.filter((f) => ids.includes(f.id)).reduce((t, f) => t + (newBal[f.id] ?? f.balanceAmount ?? 0), 0) * 100) / 100;
        if (amt > newTotal) amt = newTotal;
        if (amt <= 0) { win?.close(); toast.success("Concession applied — nothing left to pay"); handleSearchByEnrollment(student.enrollmentId); return; }
      }
      const res = await axios.post(`${API}/fees/collection/collect-auto`, {
        enrollmentId: student.enrollmentId, amount: amt, method: payMode.method,
        reference: payMode.reference || undefined,
      });
      const d = res.data;
      const sm = d.allocationSummary || {};
      const parts: string[] = [];
      if (sm.fullCount > 0) parts.push(sm.fullFrom === sm.fullTo ? `${sm.fullFrom} (Full)` : `${sm.fullFrom} to ${sm.fullTo} (Full)`);
      if (sm.partialMonth) parts.push(`${sm.partialMonth} Partial - Paid Rs ${Number(sm.partialPaid).toLocaleString("en-IN")}, Due Rs ${Number(sm.partialBalance).toLocaleString("en-IN")}`);
      setLastReceipt({ ...d, _selectedFeeItems: d.feeInfo?.feeItems || [], _feePeriod: parts.join(" | ") });
      toast.success(`Payment collected! Receipt: ${d.receiptNo}`);
      setPayMode((m) => ({ ...m, reference: "" }));
      const rc = d.receipt;
      if (rc) {
        printDocument("fee_receipt", {
          receiptNo: rc.receiptNo, paymentDate: rc.paymentDate,
          studentName: rc.studentName, admissionNo: rc.admissionNo, fatherName: rc.fatherName,
          className: rc.className, section: rc.section, rollNumber: rc.rollNumber || student.rollNumber, session: rc.session,
          feeHead: rc.feeHead, feeItems: rc.feeItems, amount: rc.amount, method: rc.method,
          installmentNet: rc.amount, balance: rc.balance,
          annualFee: rc.annualFee, annualDiscount: rc.annualDiscount,
          totalPaidTillDate: rc.totalPaidTillDate, annualBalance: rc.annualBalance,
          feePeriod: rc.feePeriod, monthLines: rc.monthLines, photoUrl: rc.photoUrl,
        }, win);
      } else {
        await printCombinedReceipt(d.receiptNo, win);
      }
      handleSearchByEnrollment(student.enrollmentId);
    } catch (e: any) {
      win?.close();
      toast.error(e?.response?.data?.error || "Payment failed");
    } finally {
      setCollecting(false);
      saveLockRef.current = false;
    }
  };

  // Fee Structure row se transport jodo / hatao
  const [transportBusy, setTransportBusy] = useState<string | null>(null);
  const hasTransport = (fee: FeeRecord) => getFeeItems(fee).some((i) => isTransportName(i.name));
  const toggleTransport = async (fee: FeeRecord) => {
    if (!student?.enrollmentId || transportBusy) return;
    const remove = hasTransport(fee);
    if (!window.confirm(remove ? "Remove transport fee from this month?" : "Add transport fee (as set on the route) to this month?")) return;
    setTransportBusy(fee.id);
    try {
      const res = await axios.post(`${API}/fees/collection/item-transport`, { studentFeeId: fee.id, action: remove ? "remove" : "add" });
      toast.success(res.data?.message || "Transport updated");
      keepExpandRef.current = fee.id;
      await handleSearchByEnrollment(student.enrollmentId);
    } catch (e: any) {
      toast.error(e.response?.data?.error || "Could not update transport");
    } finally {
      setTransportBusy(null);
    }
  };

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const currentDue = fees
    .filter((f) => f.balanceAmount > 0 && new Date(f.dueDate) <= endOfToday)
    .reduce((s, f) => s + f.balanceAmount, 0);

  const filteredResults = searchResults.filter((s: any) => {
    const q = resultFilter.trim().toLowerCase();
    if (!q) return true;
    return [s.name, s.admissionNo, s.fatherName, s.className, s.sectionName].some((v) => String(v || "").toLowerCase().includes(q));
  });

  const allPayments = fees
    .flatMap((f) => f.payments || [])
    .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());

  const reprintPayment = (p: Payment) => {
    const parentFee = fees.find((f: any) => f.payments?.some((pay: any) => pay.id === p.id)) || fees[0];
    const receiptItems = parentFee ? getFeeItems(parentFee) : [];
    setLastReceipt({
      receiptNo: p.receiptNo,
      payment: { ...p, discountAmount: 0 },
      feeInfo: {
        feeHead: parentFee?.feeStructure?.name || "Fee",
        feeItems: receiptItems,
        installmentNo: parentFee?.installmentNo || 1,
        totalAmount: parentFee?.totalAmount || 0,
        discountAmount: 0,
        netAmount: parentFee?.netAmount || 0,
        paidAmount: parentFee?.paidAmount || 0,
        balanceAmount: parentFee?.balanceAmount || 0,
      },
      _selectedFeeItems: receiptItems,
      monthsCovered: null,
      totalAnnualFee: summary?.totalAmount || 0,
      totalPaidTillDate: summary?.totalPaid || 0,
      remainingBalance: summary?.totalBalance || 0,
      studentInfo: { session: "" },
      nextDueMonth: null,
    });
    setTimeout(() => document.getElementById("print-receipt-btn")?.click(), 100);
  };

  const inputCls = "w-full px-2.5 py-1.5 border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-base text-gray-900 dark:text-white focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none disabled:opacity-50";
  const labelCls = "block text-[13px] font-semibold text-gray-600 dark:text-gray-300 mb-0.5";
  const panelCls = "bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700 shadow-sm min-w-0";
  const panelHead = "flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-700/50 rounded-t-lg";
  const rowTone: Record<string, string> = {
    PAID: "bg-green-50 dark:bg-green-950/20",
    PARTIAL: "bg-amber-50 dark:bg-amber-950/20",
    OVERDUE: "bg-red-50 dark:bg-red-950/20",
    PENDING: "",
  };

  const formatDate = (date: string) =>





    new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });











  const formatCurrency = (amount: number) =>





    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 }).format(amount);











  return (
    <div className="p-2 md:p-4 max-w-[1500px] mx-auto box-border overflow-x-hidden">
      {/* Title bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-sky-700 text-white rounded-lg px-4 py-2.5 mb-3 shadow-sm">
        <h1 className="text-4xl md:text-4xl font-bold">Fee Management <span className="font-Bold text-green-100 text-4xl md:text-4xl">/ Fee Collection</span></h1>
        {student && summary && (
          <span className="text-base md:text-base text-sky-50">
            {student.name} &middot; Sr No {student.admissionNo} &middot; Balance <strong>{formatCurrency(summary.totalBalance)}</strong>
          </span>
        )}
      </div>

      {/* Student search */}
      <div className={`${panelCls} mb-3`}>
        <div className={panelHead}>
          <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">Student Search</h2>
          <span className="text-[13px] text-gray-500 dark:text-gray-400">Search by any of Name, Sr No, Father Name, Class, Section</span>
        </div>
        <form
          onSubmit={(e) => { e.preventDefault(); handleAdvancedSearch(); }}
          className="p-3 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 items-end"
        >
          <div>
            <label className={labelCls}>Student Name</label>
            <input
              ref={nameInputRef}
              autoFocus
              className={inputCls} value={filters.name}
              onChange={(e) => setFilters({ ...filters, name: e.target.value })}
              onKeyDown={(e) => {
                // Step 1 -> Step 2: Enter searches AND moves straight into the results
                // list (handled by the useEffect below once results arrive) instead of
                // wandering off into the sidebar / topbar like a plain Tab would.
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAdvancedSearch();
                }
              }}
              placeholder="e.g. Rahul"
            />
          </div>
          <div>
            <label className={labelCls}>Sr No / Adm No</label>
            <input className={inputCls} value={filters.srNo} onChange={(e) => setFilters({ ...filters, srNo: e.target.value })} placeholder="e.g. 2045" />
          </div>
          <div>
            <label className={labelCls}>Father Name</label>
            <input className={inputCls} value={filters.fatherName} onChange={(e) => setFilters({ ...filters, fatherName: e.target.value })} placeholder="e.g. Ramesh" />
          </div>
          <div>
            <label className={labelCls}>Class</label>
            <select className={inputCls} value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection(""); }}>
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Section</label>
            <select className={inputCls} value={selectedSection} onChange={(e) => setSelectedSection(e.target.value)} disabled={!selectedClass}>
              <option value="">All Sections</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              id="fee-search-btn"
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-md text-base font-semibold disabled:opacity-50"
            >
              {loading ? "Searching..." : "Search"}
            </button>
            <button type="button" onClick={resetFilters} className="px-3 py-1.5 border border-gray-300 dark:border-slate-600 rounded-md text-base text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700">
              Reset
            </button>
          </div>
        </form>
      </div>

      {/* Search results */}
      {searchResults.length > 0 && !student && (
        <div className={`${panelCls} mb-3`}>
          <div className={panelHead}>
            <h3 className="text-base font-bold text-gray-800 dark:text-gray-100">
              {filteredResults.length === searchResults.length
                ? `${searchResults.length} students found — select one`
                : `${filteredResults.length} / ${searchResults.length} students`}
            </h3>
            <input
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              placeholder="Filter within results..."
              className={`${inputCls} sm:w-64`}
            />
          </div>
          <div className="max-h-[440px] overflow-auto">
            <table className="w-full min-w-[640px] text-base">
              <thead className="sticky top-0 bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-base text-left">
                <tr>
                  <th className="px-3 py-2">Sr No</th>
                  <th className="px-3 py-2">Student Name</th>
                  <th className="px-3 py-2">Father Name</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Section</th>
                  <th className="px-3 py-2 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                {filteredResults.map((s: any, idx: number) => (
                  <tr
                    key={s.enrollmentId}
                    ref={idx === 0 ? firstResultRowRef : undefined}
                    tabIndex={0}
                    onClick={() => { setSearchResults([]); handleSearchByEnrollment(s.enrollmentId); }}
                    onKeyDown={(e) => {
                      // Enter (or Space) on a focused row opens that student immediately —
                      // same as a mouse click, just from the keyboard.
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSearchResults([]);
                        handleSearchByEnrollment(s.enrollmentId);
                      }
                    }}
                    className="cursor-pointer hover:bg-sky-50 dark:hover:bg-slate-700/50 focus:bg-sky-100 dark:focus:bg-slate-600/60 outline-none"
                  >
                    <td className="px-3 py-2 font-mono text-base text-gray-800 dark:text-gray-200">{s.admissionNo}</td>
                    <td className="px-3 py-2 font-semibold text-gray-900 dark:text-white">{s.name}</td>
                    <td className="px-3 py-2 text-gray-600 dark:text-gray-400">{s.fatherName}</td>
                    <td className="px-3 py-2 text-gray-600 dark:text-gray-400">{s.className}</td>
                    <td className="px-3 py-2 text-gray-600 dark:text-gray-400">{s.sectionName}</td>
                    <td className="px-3 py-2 text-center">
                      <span className="px-3 py-1 bg-sky-600 text-white text-base font-bold rounded">Open</span>
                    </td>
                  </tr>
                ))}
                {filteredResults.length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">No match</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {student && currentEnr && classStudents.length > 1 && (
        <StudentNavBar
          className="mb-3"
          students={classStudents.map((s: any) => ({ id: s.enrollmentId, name: s.name, hint: s.admissionNo || undefined }))}
          currentId={currentEnr}
          onChange={(enr) => handleSearchByEnrollment(enr)}
        />
      )}

      {/* Success banner */}
      {lastReceipt && (
        <div className="bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 rounded-lg px-4 py-2.5 mb-3 flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
          <div>
            <p className="text-green-800 dark:text-green-300 font-bold text-base">Payment Successful &middot; Receipt No: {lastReceipt.receiptNo}</p>
            <p className="text-green-700 dark:text-green-400 text-base">Amount: {formatCurrency(lastReceipt.payment.amount)} via {lastReceipt.payment.method}</p>
          </div>
          <div className="flex gap-2">
            <button id="print-receipt-btn" onClick={handlePrintReceipt} className="px-4 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-md text-base font-bold">
              Print Receipt
            </button>
            <button onClick={() => setLastReceipt(null)} className="px-3 py-1.5 border border-green-300 text-green-800 dark:text-green-300 rounded-md text-base">Close</button>
          </div>
        </div>
      )}

      {!student && searchResults.length === 0 && !loading && (
        <div className="text-center text-base text-gray-500 dark:text-gray-400 py-10 border border-dashed border-gray-300 dark:border-slate-600 rounded-lg">
          Use the filters above to search for a student. If only one student matches, their fees open directly.
        </div>
      )}
      {loading && !student && (
        <div className="text-center text-base text-gray-500 py-10">Loading...</div>
      )}

      {student && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 mb-3">
          {/* ═════ LEFT: Fee Payment + Details ═════ */}
          <div className="lg:col-span-6 space-y-3 min-w-0">
            <div className={panelCls}>
              <div className={panelHead}>
                <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">Fee Payment</h2>
                <div className="flex gap-2">
                  {/* "Any Amount Pay" modal button removed — the inline Amount + Pay
                      field in the Details panel below already covers this, without
                      opening a separate popup. */}
                  <button type="button" onClick={() => goTo(`/transport?tab=assignments&assignSr=${encodeURIComponent(student.admissionNo || "")}&back=1`)} title="Assign a bus/van route to this student — fee is added automatically" className="px-3 py-1 border border-amber-400 text-amber-700 dark:text-amber-300 text-base rounded font-semibold hover:bg-amber-50 dark:hover:bg-amber-500/10">🚌 Transport</button>
                  <button type="button" onClick={closeStudent} className="px-3 py-1 border border-gray-300 dark:border-slate-600 text-base rounded text-gray-700 dark:text-gray-200">
                    Close
                  </button>
                </div>
              </div>
              <div className="p-3">
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-base mb-3">
                  <div><span className="text-gray-500">Name: </span><span className="font-bold text-gray-900 dark:text-white">{student.name}</span></div>
                  <div><span className="text-gray-500">Sr No: </span><span className="font-bold font-mono text-gray-900 dark:text-white">{student.admissionNo}</span></div>
                  <div><span className="text-gray-500">Father: </span><span className="font-semibold text-gray-900 dark:text-white">{student.fatherName}</span></div>
                  <div><span className="text-gray-500">Class: </span><span className="font-semibold text-gray-900 dark:text-white">{student.class}{student.section ? ` - ${student.section}` : ""}</span></div>
                  {student.rollNumber && <div><span className="text-gray-500">Roll No: </span><span className="font-semibold text-gray-900 dark:text-white">{student.rollNumber}</span></div>}
                  {student.phone && <div><span className="text-gray-500">Phone: </span><span className="font-semibold text-gray-900 dark:text-white">{student.phone}</span></div>}
                </div>
                {summary && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: "Total Fees", value: summary.totalNet, cls: "bg-green-600" },
                      { label: "Paid", value: summary.totalPaid, cls: "bg-teal-600" },
                      { label: "Current Due", value: currentDue, cls: "bg-sky-600" },
                      { label: "Discount", value: summary.totalDiscount, cls: "bg-purple-600" },
                      { label: "Fine", value: summary.totalFine, cls: "bg-orange-500" },
                      { label: "Total Balance", value: summary.totalBalance, cls: "bg-red-600" },
                    ].map((c) => (
                      <div key={c.label} className={`${c.cls} text-white rounded px-2 py-1.5`}>
                        <p className="text-[12px] opacity-90 leading-tight">{c.label}</p>
                        <p className="text-base font-bold leading-tight">{formatCurrency(c.value)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {fees.length > 0 && (
              <>
              {/* Pay Any Amount — its own bold, boxed bar, separate from "Details" below */}
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-white dark:bg-slate-800 border-2 border-gray-800 dark:border-slate-300 rounded-lg shadow-sm">
                <h2 className="text-lg font-extrabold text-gray-900 dark:text-white whitespace-nowrap mr-auto">Pay Any Amount</h2>
                <div className="flex items-center gap-2 flex-wrap">
                    {(selectedFeeIds.length > 0 || payAmount) && (
                      <button type="button" onClick={() => { setSelectedFeeIds([]); setPayAmount(""); }} className="text-base text-gray-500 hover:underline">Clear</button>
                    )}
                    <div className="flex items-center border border-gray-300 dark:border-slate-600 rounded overflow-hidden">
                      <span className="px-1.5 py-1 text-base text-gray-500 bg-gray-50 dark:bg-slate-700">Rs</span>
                      <input
                        ref={payAmountInputRef}
                        type="number"
                        min={0}
                        value={payAmount}
                        onChange={(e) => onPayAmountChange(e.target.value)}
                        onKeyDown={(e) => {
                          // Amount entered -> Enter jumps straight to the Pay button,
                          // staying on this page (no popup/modal).
                          if (e.key === "Enter") {
                            e.preventDefault();
                            payNowBtnRef.current?.focus();
                          }
                        }}
                        placeholder="Amount"
                        className="w-24 px-1.5 py-1 text-base font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white outline-none"
                      />
                    </div>
                    <button
                      ref={payNowBtnRef}
                      type="button"
                      onClick={collectNow}
                      disabled={collecting || payAmt <= 0 || allocIds.length === 0 || (excessAmount > 0 && Object.keys(concDraft).length === 0)}
                      className="px-3 py-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white text-base font-bold rounded"
                    >
                      {collecting ? "Saving..." : `Pay ${payAmt > 0 ? formatCurrency(payAmt) : "Selected"}`}
                    </button>
                  </div>
              </div>

              <div className={panelCls}>
                <div className={panelHead}>
                  <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">
                    Details <span className="ml-1 text-[13px] font-normal text-gray-500">{dueOrdered.length} pending installments</span>
                  </h2>
                </div>
                <p className="px-3 pt-2 text-[13px] text-gray-500 dark:text-gray-400">
                  Tick months or enter an amount — it is applied from the oldest pending month.
                </p>
                {payAmt > 0 && allocIds.length > 0 && (
                  <div className="mx-3 mt-2 rounded border border-orange-200 bg-orange-50 dark:bg-orange-950/20 dark:border-orange-900 px-3 py-2 text-base text-gray-800 dark:text-gray-100 space-y-0.5">
                    {fullAlloc.length > 0 && (
                      <p>
                        <span className="font-bold text-green-700 dark:text-green-400">Full paid: </span>
                        {monthLabel(fullAlloc[0].dueDate)}{fullAlloc.length > 1 ? ` to ${monthLabel(fullAlloc[fullAlloc.length - 1].dueDate)}` : ""} ({fullAlloc.length} months)
                      </p>
                    )}
                    {partialAlloc && (
                      <p>
                        <span className="font-bold text-amber-700 dark:text-amber-400">Partial: </span>
                        {monthLabel(partialAlloc.dueDate)} — {formatCurrency(allocation[partialAlloc.id].paidNow)} paid, {formatCurrency(allocation[partialAlloc.id].after)} will remain
                      </p>
                    )}
                    {lastAllocFee && (
                      <p className="text-gray-600 dark:text-gray-300">
                        Payment up to: <strong>{monthLabel(lastAllocFee.dueDate)}</strong> &middot; Total balance after this: {formatCurrency(Math.max(0, (summary?.totalBalance || 0) - payAmt))}
                      </p>
                    )}
                    {excessAmount > 0 && <p className="text-red-600 font-semibold">Amount exceeds total balance by {formatCurrency(excessAmount)}</p>}
                  </div>
                )}
                <div className="p-2">
                  <table className="w-full text-base">
                    <thead className="sticky top-0 bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-left">
                      <tr>
                        <th className="px-2 py-1.5 w-8"></th>
                        <th className="px-2 py-1.5 w-8">#</th>
                        <th className="px-2 py-1.5">Title</th>
                        <th className="px-2 py-1.5">Details</th>
                        <th className="px-2 py-1.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fees.map((fee) => {
                        const payable = fee.balanceAmount > 0;
                        const alloc = allocation[fee.id];
                        const checked = !!alloc;
                        return (
                          <tr
                            key={fee.id}
                            className={`border-b border-gray-100 dark:border-slate-700 text-gray-900 dark:text-gray-100 ${rowTone[fee.status] || ""} ${alloc ? (alloc.full ? "ring-1 ring-inset ring-green-500" : "ring-2 ring-inset ring-amber-500") : ""}`}
                          >
                            <td className="px-2 py-1.5">
                              <input
                                type="checkbox"
                                disabled={!payable}
                                checked={checked || fee.status === "PAID"}
                                onChange={() => toggleFeeSelect(fee)}
                                className="w-3.5 h-3.5 accent-orange-500"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-gray-500">{fee.installmentNo}</td>
                            <td className="px-2 py-1.5">
                              <button type="button" onClick={() => setExpandedFeeId(fee.id)} className="font-semibold text-left hover:underline">
                                {fee.feeStructure?.name || `Installment #${fee.installmentNo}`}
                                {feeIcons(fee).length > 0 && <span className="ml-1" title={getFeeItems(fee).map((i) => i.name).join(", ")}>{feeIcons(fee).join(" ")}</span>}
                              </button>
                              <span className="block text-[12px] text-gray-500">{formatDate(fee.dueDate)}</span>
                            </td>
                            <td className="px-2 py-1.5 whitespace-nowrap">
                              Payable = {fee.netAmount}
                              {getFeeItems(fee).length > 1 && (
                                <span className="block text-[12px] text-gray-500 dark:text-gray-400">
                                  {getFeeItems(fee).map((i) => `${feeIcon(i.name) ? feeIcon(i.name) + " " : ""}${i.name} ${i.amount}`).join(" + ")}
                                </span>
                              )}
                              {fee.paidAmount > 0 && <>, Paid = <span className="text-green-700 dark:text-green-400 font-semibold">{fee.paidAmount}</span></>}
                              {fee.balanceAmount > 0 && <>, Due = <span className="text-red-600 dark:text-red-400 font-semibold">{fee.balanceAmount}</span></>}
                              {alloc && (
                                <span className={`block mt-0.5 text-[12px] font-bold ${alloc.full ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
                                  {alloc.full ? `FULL — ${alloc.paidNow} paid` : `PARTIAL — ${alloc.paidNow} paid, ${alloc.after} remaining`}
                                  {fee.id === lastAllocId ? " · up to here" : ""}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <span className={`inline-flex px-1.5 py-0.5 text-[12px] font-bold rounded ${statusColors[fee.status]}`}>{fee.status}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              </>
            )}
          </div>

          {/* ═════ RIGHT: Fee Structure + History ═════ */}
          <div className="lg:col-span-6 space-y-3 min-w-0">
            {payAmt > 0 && allocIds.length > 0 && (
              <div className="bg-white dark:bg-slate-800 rounded-lg border-2 border-orange-400 shadow-sm min-w-0 lg:sticky lg:top-2 z-10">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-orange-500 text-white rounded-t-md">
                  <h2 className="text-base font-bold">Payment Summary</h2>
                  <span className="text-base">
                    {allocIds.length} months &middot; {firstAllocFee ? monthLabel(firstAllocFee.dueDate) : ""}
                    {lastAllocFee && lastAllocFee.id !== firstAllocFee?.id ? ` se ${monthLabel(lastAllocFee.dueDate)}` : ""}
                  </span>
                </div>
                <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="max-h-56 overflow-auto border border-gray-200 dark:border-slate-700 rounded">
                    <table className="w-full text-base">
                      <thead className="sticky top-0 bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300">
                        <tr>
                          <th className="text-left px-2 py-1">Month</th>
                          <th className="text-right px-2 py-1">Balance Before</th>
                          <th className="text-right px-2 py-1">Paying Now</th>
                          <th className="text-right px-2 py-1">Balance After</th>
                        </tr>
                      </thead>
                      <tbody className="text-gray-900 dark:text-gray-100">
                        {dueOrdered.filter((f) => allocation[f.id]).map((f) => {
                          const a = allocation[f.id];
                          return (
                            <tr key={f.id} className={`border-t border-gray-100 dark:border-slate-700 ${a.full ? "" : "bg-amber-50 dark:bg-amber-950/20"}`}>
                              <td className="px-2 py-1">
                                {monthLabel(f.dueDate)}
                                <span className={`ml-1 text-[9px] font-bold ${a.full ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>{a.full ? "FULL" : "PARTIAL"}</span>
                              </td>
                              <td className="px-2 py-1 text-right">{formatCurrency(f.balanceAmount)}</td>
                              <td className="px-2 py-1 text-right font-bold">{formatCurrency(a.paidNow)}</td>
                              <td className="px-2 py-1 text-right">{formatCurrency(a.after)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="text-base text-gray-800 dark:text-gray-100">
                    <div className="space-y-1">
                      {headBreakdown.map((h) => (
                        <div key={h.name} className="flex justify-between">
                          <span>{h.name} <span className="text-gray-500">({formatCurrency(h.amount / h.count)} &times; {h.count})</span></span>
                          <span className="font-semibold">{formatCurrency(h.amount)}</span>
                        </div>
                      ))}
                      {extraLines.map((l, i) => (
                        <div key={i} className="flex justify-between">
                          <span>{l.label}</span>
                          <span className="font-semibold">{formatCurrency(l.amount)}</span>
                        </div>
                      ))}
                      {sumFine > 0 && (
                        <div className="flex justify-between text-orange-600"><span>Late Fine</span><span>+ {formatCurrency(sumFine)}</span></div>
                      )}
                      {sumDiscount > 0 && (
                        <div className="flex justify-between text-purple-600"><span>Concession / Discount</span><span>- {formatCurrency(sumDiscount)}</span></div>
                      )}
                    </div>
                    <div className="mt-2 pt-2 border-t border-gray-200 dark:border-slate-700 space-y-0.5">
                      <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-300">Amount</span><span className="font-semibold">{formatCurrency(sumAmount)}</span></div>
                      <div className="flex justify-between text-purple-600"><span>Concession</span><span className="font-semibold">- {formatCurrency(sumConcession)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-300">Payable (Amount - Concession)</span><span className="font-bold">{formatCurrency(sumPayable)}</span></div>
                      {sumPrevPaid > 0 && (
                        <div className="flex justify-between text-green-700 dark:text-green-400"><span>Previously paid</span><span>{formatCurrency(sumPrevPaid)}</span></div>
                      )}
                      <div className="flex justify-between text-green-700 dark:text-green-400"><span>Paid (now)</span><span className="font-bold">{formatCurrency(payAmt)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-300">Due (Payable - Paid)</span><span className={`font-bold ${sumDueAfter > 0 ? "text-red-600 dark:text-red-400" : ""}`}>{formatCurrency(sumDueAfter)}</span></div>
                    </div>
                    <div className="mt-2 pt-2 border-t-2 border-gray-300 dark:border-slate-600 flex justify-between items-baseline">
                      <span className="text-base font-bold">Final Payable</span>
                      <span className="text-xl font-black text-orange-600">{formatCurrency(payAmt)}</span>
                    </div>
                    <div className="mt-1 flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Total balance (now)</span><span>{formatCurrency(summary?.totalBalance || 0)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600 dark:text-gray-300">
                      <span>Balance after payment</span>
                      <span className="font-semibold text-red-600 dark:text-red-400">{formatCurrency(Math.max(0, (summary?.totalBalance || 0) - payAmt))}</span>
                    </div>
                    {excessAmount > 0 && <p className="mt-1 text-red-600 font-semibold">Amount exceeds total balance by {formatCurrency(excessAmount)}</p>}
                    {Object.keys(concDraft).length > 0 && (
                      <p className="mt-2 px-2 py-1 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-semibold">
                        Concession entered — on Collect, the concession is applied first, then the remaining amount is paid.
                      </p>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <select value={payMode.method} onChange={(e) => setPayMode({ ...payMode, method: e.target.value })} className="px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-base bg-white dark:bg-slate-800">
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="ONLINE">Online</option>
                        <option value="CHEQUE">Cheque</option>
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                      </select>
                      <input value={payMode.reference} onChange={(e) => setPayMode({ ...payMode, reference: e.target.value })} placeholder={payMode.method === "CASH" ? "Reference (optional)" : "Txn / Cheque No. *"} className="px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-base bg-white dark:bg-slate-800" />
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => { setSelectedFeeIds([]); setPayAmount(""); }} className="px-3 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-base">Clear</button>
                      <button
                        type="button"
                        onClick={collectNow}
                        disabled={collecting || (excessAmount > 0 && Object.keys(concDraft).length === 0)}
                        className="flex-1 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white rounded text-base font-bold"
                      >
                        {collecting ? "Saving..." : `Collect ${formatCurrency(payAmt)}`}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {fees.length === 0 && !loading && (
              <div className="bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/60 rounded-lg p-6 text-center">
                <p className="text-yellow-800 dark:text-yellow-400 mb-3 font-medium">No fee is assigned to this student yet.</p>
                <button onClick={handleAssignFees} disabled={assigning} className="px-6 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-md disabled:opacity-50 font-bold text-base">
                  {assigning ? "Assigning..." : "Assign Fees"}
                </button>
              </div>
            )}

            {fees.length > 0 && (
              <div className={panelCls}>
                <div className={panelHead}>
                  <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">Fee Structure</h2>
                  <span className="text-[13px] text-gray-500">+ click to view fee details</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-base">
                    <thead className="bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-left">
                      <tr>
                        <th className="px-2 py-1.5 w-8"></th>
                        <th className="px-2 py-1.5">Title</th>
                        <th className="px-2 py-1.5 text-right">Payable</th>
                        <th className="px-2 py-1.5 text-right">Paid</th>
                        <th className="px-2 py-1.5 text-right">Due</th>
                        <th className="px-2 py-1.5 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fees.map((fee) => {
                        const open = expandedFeeId === fee.id;
                        const items = getFeeItems(fee);
                        const fsAlloc = allocation[fee.id];
                        return (
                          <React.Fragment key={fee.id}>
                            <tr id={`fs-row-${fee.id}`} className={`border-b border-gray-100 dark:border-slate-700 text-gray-900 dark:text-gray-100 ${fsAlloc ? (fsAlloc.full ? "bg-green-50 dark:bg-green-950/20" : "bg-amber-50 dark:bg-amber-950/20") : open ? "bg-sky-50/60 dark:bg-slate-700/40" : ""}`}>
                              <td className="px-2 py-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExpandedFeeId(open ? null : fee.id)}
                                  className={`w-6 h-6 rounded text-white font-bold leading-none ${open ? "bg-red-500" : "bg-green-600"}`}
                                  aria-label={open ? "Hide details" : "View details"}
                                >
                                  {open ? "−" : "+"}
                                </button>
                              </td>
                              <td className="px-2 py-1.5">
                                <span className="font-semibold">{fee.feeStructure?.name || `Installment #${fee.installmentNo}`}</span>
                                {feeIcons(fee).length > 0 && <span className="ml-1" title={getFeeItems(fee).map((i) => i.name).join(", ")}>{feeIcons(fee).join(" ")}</span>}
                                <span className={`ml-2 inline-flex px-1.5 py-0.5 text-[12px] font-bold rounded ${statusColors[fee.status]}`}>{fee.status}</span>
                                {fsAlloc && (
                                  <span className={`ml-1 inline-flex px-1.5 py-0.5 text-[12px] font-bold rounded text-white ${fsAlloc.full ? "bg-green-600" : "bg-amber-500"}`}>
                                    {fsAlloc.full ? "FULL" : "PARTIAL"}
                                  </span>
                                )}
                                <span className="block text-[12px] text-gray-500">
                                  Due date: {formatDate(fee.dueDate)}
                                  <button
                                    type="button"
                                    onClick={() => toggleTransport(fee)}
                                    disabled={transportBusy === fee.id}
                                    title={hasTransport(fee) ? "Remove transport fee from this month" : "Add transport fee to this month"}
                                    className={`ml-2 px-1.5 py-0.5 rounded text-[12px] font-bold border disabled:opacity-50 ${hasTransport(fee) ? "border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30" : "border-sky-300 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/30"}`}
                                  >
                                    {transportBusy === fee.id ? "..." : hasTransport(fee) ? "🚌 Remove Transport" : "🚌 + Transport"}
                                  </button>
                                </span>
                                {getFeeItems(fee).length > 1 && (
                                  <span className="block text-[12px] text-sky-700 dark:text-sky-300">
                                    {getFeeItems(fee).map((i) => `${feeIcon(i.name) ? feeIcon(i.name) + " " : ""}${i.name}: ₹${i.amount}`).join("  |  ")}
                                  </span>
                                )}
                              </td>
                              <td className="px-2 py-1.5 text-right font-semibold">{formatCurrency(fee.netAmount)}</td>
                              <td className="px-2 py-1.5 text-right text-green-700 dark:text-green-400">{formatCurrency(fee.paidAmount)}{fsAlloc && <span className="block text-[12px] font-bold">+{formatCurrency(fsAlloc.paidNow)} now</span>}</td>
                              <td className="px-2 py-1.5 text-right font-bold text-red-600 dark:text-red-400">{formatCurrency(fee.balanceAmount)}{fsAlloc && <span className={`block text-[12px] ${fsAlloc.full ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>{fsAlloc.full ? "0 balance" : `${formatCurrency(fsAlloc.after)} balance`}</span>}</td>
                              <td className="px-2 py-1.5 text-center">
                                {(fee.status === "PENDING" || fee.status === "PARTIAL" || fee.status === "OVERDUE") ? (
                                  <button onClick={() => openPaymentModal(fee)} className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-[13px] font-bold rounded">
                                    Pay
                                  </button>
                                ) : (
                                  <span className="text-[13px] text-green-700 dark:text-green-400 font-semibold">Paid</span>
                                )}
                              </td>
                            </tr>
                            {open && (
                              <tr className="bg-gray-50 dark:bg-slate-900/40">
                                <td></td>
                                <td colSpan={5} className="px-2 py-2">
                                  <table className="w-full text-base border border-gray-200 dark:border-slate-700 rounded">
                                    <thead className="bg-white dark:bg-slate-800 text-gray-500">
                                      <tr>
                                        <th className="text-left px-2 py-1">Fee Type</th>
                                        <th className="text-right px-2 py-1">Amount</th>
                                        <th className="text-right px-2 py-1">Concession</th>
                                        <th className="text-right px-2 py-1">Amt Payable</th>
                                        <th className="text-right px-2 py-1">Amt Paid</th>
                                        <th className="text-right px-2 py-1">Due</th>
                                      </tr>
                                    </thead>
                                    {(() => {
                                      const br = getItemBreakup(fee, fsAlloc?.paidNow || 0);
                                      const tot = br.reduce(
                                        (a, r) => ({ amount: a.amount + r.amount, concession: a.concession + r.concession, payable: a.payable + r.payable, paid: a.paid + r.paid + r.paidNow, now: a.now + r.paidNow, due: a.due + r.due }),
                                        { amount: 0, concession: 0, payable: 0, paid: 0, now: 0, due: 0 }
                                      );
                                      const fine = fee.fineAmount || 0;
                                      return (
                                        <tbody className="text-gray-800 dark:text-gray-200">
                                          {br.map((r, i) => (
                                            <tr key={i} className="border-t border-gray-100 dark:border-slate-700">
                                              <td className="px-2 py-1">
                                                {r.name}
                                                {feeIcon(r.name) && <span className="ml-1">{feeIcon(r.name)}</span>}
                                              </td>
                                              <td className="px-2 py-1 text-right">{formatCurrency(r.amount)}</td>
                                              <td className="px-2 py-1 text-right">
                                                {r.itemId && fee.status !== "PAID" ? (
                                                  <>
                                                    <input
                                                      type="text"
                                                      inputMode="decimal"
                                                      // Blank by default (not pre-filled with the already-applied concession) —
                                                      // after a discount is given and paid, this box is ready for a fresh entry
                                                      // instead of showing the old amount. The applied concession is still
                                                      // shown as a small note below, so nothing is hidden.
                                                      value={concDraft[r.itemId] ?? ""}
                                                      onChange={(e) => setConcDraft((d) => ({ ...d, [r.itemId!]: e.target.value }))}
                                                      onKeyDown={(e) => {
                                                        if (e.key === "Enter" || e.key === "=") { e.preventDefault(); saveItemConcession(fee, r.itemId!, r.own || 0, r.amount); }
                                                        if (e.key === "Escape") setConcDraft((d) => { const n = { ...d }; delete n[r.itemId!]; return n; });
                                                      }}
                                                      disabled={concSaving === r.itemId}
                                                      className={`w-20 px-1.5 py-0.5 text-right border rounded bg-white dark:bg-slate-700 text-gray-900 dark:text-white ${concDraft[r.itemId] !== undefined ? "border-orange-500 ring-1 ring-orange-400" : "border-gray-300 dark:border-slate-600"}`}
                                                      placeholder={r.own > 0 ? String(r.own) : "0"}
                                                      title="Type the NEW concession and press ENTER or =. Leave blank to keep the current one."
                                                    />
                                                    {concDraft[r.itemId] === undefined && (r.own || 0) > 0 && (
                                                      <span className="block text-[12px] text-gray-500">Applied: {formatCurrency(r.own || 0)}</span>
                                                    )}
                                                    {r.concession - (r.own || 0) > 0.009 && <span className="block text-[12px] text-purple-600">+ {formatCurrency(r.concession - (r.own || 0))} discount</span>}
                                                  </>
                                                ) : (
                                                  <span className={r.concession > 0 ? "text-purple-600 font-semibold" : "text-gray-400"}>{r.concession > 0 ? `- ${formatCurrency(r.concession)}` : formatCurrency(0)}</span>
                                                )}
                                              </td>
                                              <td className="px-2 py-1 text-right font-semibold">{formatCurrency(r.payable)}</td>
                                              <td className="px-2 py-1 text-right text-green-700 dark:text-green-400">
                                                {formatCurrency(r.paid + r.paidNow)}
                                                {r.paidNow > 0 && <span className="block text-[12px] font-bold">+{formatCurrency(r.paidNow)} now</span>}
                                              </td>
                                              <td className={`px-2 py-1 text-right font-bold ${r.due > 0 ? "text-red-600 dark:text-red-400" : "text-gray-500"}`}>{formatCurrency(r.due)}</td>
                                            </tr>
                                          ))}
                                          {fine > 0 && (
                                            <tr className="border-t border-gray-100 dark:border-slate-700 text-orange-600">
                                              <td className="px-2 py-1">Late Fine</td>
                                              <td className="px-2 py-1 text-right">{formatCurrency(fine)}</td>
                                              <td className="px-2 py-1 text-right">-</td>
                                              <td className="px-2 py-1 text-right font-semibold">{formatCurrency(fine)}</td>
                                              <td className="px-2 py-1 text-right" colSpan={2}>(Net payable me shamil)</td>
                                            </tr>
                                          )}
                                          <tr className="border-t-2 border-gray-300 dark:border-slate-600 font-bold bg-white/60 dark:bg-slate-800/60">
                                            <td className="px-2 py-1">Total</td>
                                            <td className="px-2 py-1 text-right">{formatCurrency(tot.amount + fine)}</td>
                                            <td className="px-2 py-1 text-right text-purple-600">- {formatCurrency(tot.concession)}</td>
                                            <td className="px-2 py-1 text-right">{formatCurrency(fee.netAmount)}</td>
                                            <td className="px-2 py-1 text-right text-green-700 dark:text-green-400">{formatCurrency((fee.paidAmount || 0) + tot.now)}</td>
                                            <td className="px-2 py-1 text-right text-red-600 dark:text-red-400">{formatCurrency(fsAlloc ? fsAlloc.after : fee.balanceAmount)}</td>
                                          </tr>
                                        </tbody>
                                      );
                                    })()}
                                  </table>
                                  {fee.status !== "PAID" && (fee.items?.length || 0) > 0 && (
                                    <p className="mt-1 text-[12px] text-gray-500">Type the amount in the concession box and press <strong>ENTER</strong> or <strong>=</strong> — the fee updates instantly. (Esc = cancel)</p>
                                  )}
                                </td>
                              </tr>
                            )}
                            {fee.id === lastAllocId && (
                              <tr>
                                <td colSpan={6} className="px-2 py-1 bg-orange-500 text-white text-[13px] font-bold text-center">
                                  Payment up to — {monthLabel(fee.dueDate)} {fsAlloc && !fsAlloc.full ? `(Partial, ${formatCurrency(fsAlloc.after)} remaining)` : "(Full)"}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                    {summary && (
                      <tfoot className="bg-gray-100 dark:bg-slate-700 font-bold text-gray-900 dark:text-white">
                        <tr>
                          <td></td>
                          <td className="px-2 py-1.5">Total</td>
                          <td className="px-2 py-1.5 text-right">{formatCurrency(summary.totalNet)}</td>
                          <td className="px-2 py-1.5 text-right text-green-700 dark:text-green-400">{formatCurrency(summary.totalPaid)}</td>
                          <td className="px-2 py-1.5 text-right text-red-600 dark:text-red-400">{formatCurrency(summary.totalBalance)}</td>
                          <td></td>
                        </tr>
                        {payAmt > 0 && (
                          <tr className="bg-orange-100 dark:bg-orange-950/30 text-orange-800 dark:text-orange-300">
                            <td></td>
                            <td className="px-2 py-1.5">Paying now ({allocIds.length} months)</td>
                            <td></td>
                            <td className="px-2 py-1.5 text-right">+{formatCurrency(payAmt)}</td>
                            <td className="px-2 py-1.5 text-right">{formatCurrency(Math.max(0, summary.totalBalance - payAmt))} balance</td>
                            <td></td>
                          </tr>
                        )}
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            )}

            {allPayments.length > 0 && (
              <div className={panelCls}>
                <div className={panelHead}>
                  <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">Payment History</h2>
                  <span className="text-[13px] text-gray-500">{allPayments.length} receipts</span>
                </div>
                <div className="max-h-[300px] overflow-auto">
                  <table className="w-full min-w-[480px] text-base">
                    <thead className="sticky top-0 bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-left">
                      <tr>
                        <th className="px-2 py-1.5">#</th>
                        <th className="px-2 py-1.5">Receipt No</th>
                        <th className="px-2 py-1.5">Date</th>
                        <th className="px-2 py-1.5 text-right">Amount</th>
                        <th className="px-2 py-1.5">Mode</th>
                        <th className="px-2 py-1.5 text-center">Print</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-700 text-gray-900 dark:text-gray-100">
                      {allPayments.map((p, idx) => (
                        <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-slate-700/30">
                          <td className="px-2 py-1.5 text-gray-500">{idx + 1}</td>
                          <td className="px-2 py-1.5 font-semibold">{p.receiptNo}</td>
                          <td className="px-2 py-1.5">{formatDate(p.paymentDate)}</td>
                          <td className="px-2 py-1.5 text-right font-bold text-green-700 dark:text-green-400">{formatCurrency(p.amount)}</td>
                          <td className="px-2 py-1.5">{p.method}</td>
                          <td className="px-2 py-1.5 text-center whitespace-nowrap">
                            <button onClick={() => (isSplitReceipt(p) ? printCombinedReceipt(p.receiptNo) : reprintPayment(p))} className="px-2 py-0.5 rounded border border-sky-300 text-sky-700 dark:text-sky-300 text-[12px] font-bold hover:bg-sky-50">Print</button>
                            
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {autoPay && (
        <div className="fixed inset-0 z-[1100] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => !autoSaving && setAutoPay(null)}>
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-800 rounded-t-2xl sm:rounded-2xl shadow-xl p-4 sm:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">💰 Any Amount Pay — {student?.name}</h3>
              <button type="button" onClick={() => !autoSaving && setAutoPay(null)} className="text-gray-500 text-xl leading-none px-2">×</button>
            </div>
            <p className="text-base text-gray-600 dark:text-gray-300 mb-3">
              Total balance: <strong>{formatCurrency(summary?.totalBalance || 0)}</strong>. Amount is applied starting from the oldest pending month. Use the normal "Collect" button for discount / fine.
            </p>
            <label className="block text-base font-semibold text-gray-800 dark:text-gray-200 mb-1">Amount (Rs)</label>
            <input
              type="number" min={1} max={summary?.totalBalance || undefined} autoFocus
              tabIndex={2}
              value={autoPay.amount}
              onChange={(e) => setAutoPay({ ...autoPay, amount: e.target.value })}
              className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-lg font-bold mb-3"
              onKeyDown={(e) => {
                // Step 2 -> Step 3: Enter jumps straight to the Collect/Print button
                // (skipping Mode/Reference/Remarks) without submitting anything yet.
                if (e.key === "Enter") {
                  e.preventDefault();
                  collectBtnRef.current?.focus();
                }
              }}
              placeholder="e.g. 5000"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-base font-semibold text-gray-800 dark:text-gray-200 mb-1">Mode</label>
                <select tabIndex={-1} value={autoPay.method} onChange={(e) => setAutoPay({ ...autoPay, method: e.target.value })} className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-base">
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="ONLINE">Online</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-base font-semibold text-gray-800 dark:text-gray-200 mb-1">Reference / Txn No.</label>
                <input tabIndex={-1} value={autoPay.reference} onChange={(e) => setAutoPay({ ...autoPay, reference: e.target.value })} className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-base" placeholder={autoPay.method === "CASH" ? "Optional" : "Required"} />
              </div>
            </div>
            <input tabIndex={-1} value={autoPay.remarks} onChange={(e) => setAutoPay({ ...autoPay, remarks: e.target.value })} className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-base mb-3" placeholder="Remarks (optional)" />

            {autoPreviewErr && <p className="text-base text-red-600 mb-3">{autoPreviewErr}</p>}
            {autoPreview?.allocation?.length > 0 && (
              <div className="mb-3 rounded-lg border border-gray-200 dark:border-slate-700 overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 dark:bg-slate-700 text-base font-bold text-gray-800 dark:text-gray-100">
                  {autoPreview.allocationSummary?.fullCount > 0 && (
                    <span className="text-green-700 dark:text-green-400">✅ Full: {autoPreview.allocationSummary.fullFrom}{autoPreview.allocationSummary.fullTo !== autoPreview.allocationSummary.fullFrom ? ` → ${autoPreview.allocationSummary.fullTo}` : ""} ({autoPreview.allocationSummary.fullCount}) </span>
                  )}
                  {autoPreview.allocationSummary?.partialMonth && (
                    <span className="text-amber-700 dark:text-amber-400"> ⚠️ Partial: {autoPreview.allocationSummary.partialMonth} (balance {formatCurrency(autoPreview.allocationSummary.partialBalance)})</span>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-base">
                    <thead><tr className="text-gray-600 dark:text-gray-300"><th className="text-left px-3 py-1.5">Month</th><th className="text-right px-2 py-1.5">Balance Before</th><th className="text-right px-2 py-1.5">Paying Now</th><th className="text-right px-3 py-1.5">Status</th></tr></thead>
                    <tbody>
                      {autoPreview.allocation.map((r: any) => (
                        <tr key={r.studentFeeId} className="border-t border-gray-100 dark:border-slate-700 text-gray-900 dark:text-gray-100">
                          <td className="px-3 py-1.5">{r.month}<span className="block text-[12px] text-gray-500">{r.feeName}</span></td>
                          <td className="text-right px-2 py-1.5">{formatCurrency(r.balanceBefore)}</td>
                          <td className="text-right px-2 py-1.5 font-bold">{formatCurrency(r.paidNow)}</td>
                          <td className={`text-right px-3 py-1.5 font-bold ${r.status === "PAID" ? "text-green-600" : "text-amber-600"}`}>{r.status === "PAID" ? "Full" : "Partial"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <button tabIndex={-1} type="button" onClick={() => setAutoPay(null)} disabled={autoSaving} className="flex-1 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-slate-600 text-base font-semibold text-gray-800 dark:text-gray-100">Cancel</button>
              <button
                ref={collectBtnRef}
                tabIndex={3}
                type="button"
                onClick={handleAutoPay}
                disabled={autoSaving || !autoPreview?.allocation?.length}
                className="flex-1 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-base font-bold"
              >
                {autoSaving ? "Saving..." : `Collect ${formatCurrency(parseFloat(autoPay.amount) || 0)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Banner */}





      {lastReceipt && (





        <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">





          <div>





            <p className="text-green-800 font-bold text-base">Payment Successful! Receipt No: {lastReceipt.receiptNo}</p>





            <p className="text-green-600 text-base mt-0.5">Amount: {formatCurrency(lastReceipt.payment.amount)} via {lastReceipt.payment.method}</p>





          </div>





          <button id="print-receipt-btn" onClick={handlePrintReceipt} className="w-full sm:w-auto px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-bold text-base uppercase tracking-wider transition-all">





            🖨️ Print Receipt





          </button>





        </div>





      )}











      {/* ===== PAYMENT MODAL ===== */}





      {paymentModal && (





        createPortal(<div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-2 sm:p-3 overflow-y-auto backdrop-blur-sm animate-fade-in">





          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-4 sm:p-5 my-auto max-h-[96vh] overflow-y-auto box-border">





            <h3 className="text-base font-bold text-gray-900 mb-0.5">Collect Payment</h3>





            <p className="text-base text-gray-500 mb-3">Installment #{paymentModal.installmentNo}</p>











            {/* Fee Particulars */}





            {paymentModal.feeItems.length > 0 && (





              <div className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 sm:p-3 mb-3">





                <p className="text-[12px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Fee Particulars:</p>





                <div className="space-y-1 max-h-[120px] overflow-y-auto pr-1">





                  {paymentModal.feeItems.map((item, idx) => (





                    <label key={idx} className="flex items-center justify-between text-base cursor-pointer hover:bg-white px-2 py-1 rounded-lg transition-all border border-transparent hover:border-gray-100">





                      <div className="flex items-center gap-2">





                        <input





                          type="checkbox"





                          checked={paymentForm.selectedItems?.includes(idx) ?? true}





                          onChange={(e) => {





                            const current = paymentForm.selectedItems || paymentModal.feeItems.map((_, i) => i);





                            const updated = e.target.checked





                              ? [...current, idx]





                              : current.filter((i: number) => i !== idx);





                            const selectedTotal = updated.reduce((sum: number, i: number) => sum + (paymentModal.feeItems[i]?.amount || 0), 0) + (parseFloat(paymentForm.fineAmount) || 0);





                            setPaymentForm((prev) => ({ ...prev, selectedItems: updated, amount: selectedTotal.toString() }));





                          }}





                          className="w-3.5 h-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"





                        />





                        <span className="text-gray-700 font-medium">{item.name}</span>





                      </div>





                      <span className="font-bold text-gray-900">{formatCurrency(item.amount)}</span>





                    </label>





                  ))}





                </div>





                {/* Fine Input */}





                <div className="border-t border-gray-200 mt-2 pt-2 flex items-center justify-between gap-2">





                  <div className="flex items-center gap-2">





                    <span className="text-base font-semibold text-gray-600">Add Fine:</span>





                    <input





                      type="number"





                      value={paymentForm.fineAmount || ""}





                      onChange={(e) => {





                        const fine = parseFloat(e.target.value) || 0;





                        const selectedIdxs = paymentForm.selectedItems || paymentModal.feeItems.map((_, i) => i);





                        const selectedTotal = selectedIdxs.reduce((sum: number, i: number) => sum + (paymentModal.feeItems[i]?.amount || 0), 0) + fine;





                        setPaymentForm((prev) => ({ ...prev, fineAmount: e.target.value, amount: selectedTotal.toString() }));





                      }}





                      min={0}





                      placeholder="₹0"





                      className="w-20 px-2 py-1 border border-gray-300 rounded-lg text-base font-bold outline-none"





                    />





                  </div>





                  <span className="text-base font-bold text-gray-900">





                    Selected Total: {formatCurrency(





                      (paymentForm.selectedItems || paymentModal.feeItems.map((_, i) => i)).reduce((sum: number, i: number) => sum + (paymentModal.feeItems[i]?.amount || 0), 0) + (parseFloat(paymentForm.fineAmount) || 0)





                    )}





                  </span>





                </div>





              </div>





            )}











            {/* Quick Metrics */}





            <div className="grid grid-cols-2 gap-2 mb-3">





              <div className="bg-green-50 border border-green-100 rounded-lg p-2 text-center">





                <p className="text-[12px] text-green-600 font-bold uppercase tracking-wide">Paid Till Date</p>





                <p className="text-base font-black text-green-800">{formatCurrency(paymentModal.paidAmount)}</p>





              </div>





              <div className="bg-red-50 border border-red-100 rounded-lg p-2 text-center">





                <p className="text-[12px] text-red-600 font-bold uppercase tracking-wide">Balance Due</p>





                <p className="text-base font-black text-red-800">{formatCurrency(paymentModal.balance)}</p>





              </div>





            </div>











            {/* Form Fields Stack */}





            <div className="space-y-2.5">





              <div>





                <label className="block text-[13px] font-bold text-gray-700 uppercase mb-0.5">Apply Discount</label>





                <select





                  value={paymentForm.discountId}





                  onChange={(e) => handleDiscountSelect(e.target.value)}





                  className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-base outline-none"





                >





                  <option value="">-- No Discount --</option>





                  {discounts.map((d) => (





                    <option key={d.id} value={d.id}>





                      {d.name} ({d.type === "PERCENTAGE" ? `${d.value}%` : `₹${d.value}`})





                    </option>





                  ))}





                </select>





              </div>











              {paymentForm.discountId && parseFloat(paymentForm.discountAmount) > 0 && (





                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">





                  <div className="flex items-center justify-between mb-2">





                    <span className="text-base font-bold text-purple-800">Discount Applied</span>





                    <span className="text-base font-black text-purple-900">- {formatCurrency(parseFloat(paymentForm.discountAmount))}</span>





                  </div>





                  <input





                    type="number"





                    value={paymentForm.discountAmount}





                    onChange={(e) => {





                      const newDiscount = parseFloat(e.target.value) || 0;





                      const newPay = Math.max(0, paymentModal.balance - newDiscount);





                      setPaymentForm((prev) => ({ ...prev, discountAmount: e.target.value, amount: newPay.toString() }));





                    }}





                    min={0}





                    max={paymentModal.balance}





                    className="w-full px-3 py-1.5 border border-purple-300 rounded-lg text-base outline-none"





                  />





                </div>





              )}











              <div>





                <label className="block text-[13px] font-bold text-gray-700 uppercase mb-0.5">Paying Amount <span className="text-red-500">*</span></label>





                <input





                  type="number"





                  value={paymentForm.amount}





                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}





                  className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-base font-bold outline-none focus:ring-2 focus:ring-primary-500"





                  min={0}





                />





              </div>











              <div className="grid grid-cols-2 gap-2.5">





                <div>





                  <label className="block text-[13px] font-bold text-gray-700 uppercase mb-0.5">Payment Method <span className="text-red-500">*</span></label>





                  <select





                    value={paymentForm.method}





                    onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}





                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-base outline-none"





                  >





                    <option value="CASH">Cash</option>





                    <option value="ONLINE">Online</option>





                    <option value="UPI">UPI</option>





                    <option value="CHEQUE">Cheque</option>





                    <option value="BANK_TRANSFER">Bank Transfer</option>





                  </select>





                </div>





                <div>





                  <label className="block text-[13px] font-bold text-gray-700 uppercase mb-0.5">Reference / Transaction ID</label>





                  <input





                    type="text"





                    value={paymentForm.reference}





                    onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}





                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-base outline-none"





                    placeholder="Txn ID, Cheque No..."





                  />





                </div>





              </div>











              <div>





                <label className="block text-[13px] font-bold text-gray-700 uppercase mb-0.5">Remarks</label>





                <textarea





                  value={paymentForm.remarks}





                  onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })}





                  className="w-full px-2.5 py-1 border border-gray-300 rounded-lg text-base outline-none resize-none"





                  rows={1}





                  placeholder="Optional remarks..."





                />





              </div>





            </div>











            {/* Summary */}





            <div className="mt-3 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">





              <div className="flex justify-between text-base">





                <span className="text-gray-600">Paying</span>





                <span className="font-bold text-gray-900">{formatCurrency(parseFloat(paymentForm.amount) || 0)}</span>





              </div>





              {parseFloat(paymentForm.discountAmount) > 0 && (





                <div className="flex justify-between text-base mt-1">





                  <span className="text-purple-600">Discount</span>





                  <span className="font-bold text-purple-700">{formatCurrency(parseFloat(paymentForm.discountAmount))}</span>





                </div>





              )}





              <div className="flex justify-between text-base mt-1 pt-1 border-t border-gray-200">





                <span className="text-gray-700 font-medium">Total Settled</span>





                <span className="font-bold text-green-700">





                  {formatCurrency((parseFloat(paymentForm.amount) || 0) + (parseFloat(paymentForm.discountAmount) || 0))}





                </span>





              </div>





            </div>











            {/* Buttons */}





            <div className="flex gap-3 mt-3">





              <button onClick={() => setPaymentModal(null)} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-base font-semibold">





                Cancel





              </button>





              <button





                onClick={handleCollectPayment}





                disabled={submitting}





                className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-base font-semibold shadow-sm"





              >





                {submitting ? "Processing..." : "Collect"}





              </button>





            </div>





          </div>





        </div>, document.body)





      )}





    </div>





  );





};











export default FeeCollectionPage;





