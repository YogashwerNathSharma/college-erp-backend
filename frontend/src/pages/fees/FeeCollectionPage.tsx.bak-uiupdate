import React, { useState, useEffect } from "react";





import { createPortal } from "react-dom";





import { API_BASE_URL } from "../../config/api";





import axios from "axios";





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





        document.getElementById("fee-search-btn")?.click();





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

  // Refresh / Back: reload the class list, then the student that was open.
  useEffect(() => {
    const enr = urlFilters.enr;
    (async () => {
      if (urlFilters.classId) await handleFilterSearch();
      if (enr) await handleSearchByEnrollment(enr);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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











  useEffect(() => {





    const timer = setTimeout(() => {





      if (searchQuery.trim().length >= 3) {





        handleSearch();





      }





      if (searchQuery.trim().length === 0) {





        setSearchResults([]);





      }





    }, 500);





    return () => clearTimeout(timer);





  }, [searchQuery]);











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
        toast("Amount is installment se zyada hai — agle mahino me apne aap baant raha hoon. Preview check karke Collect dabaiye.", { icon: "💰" });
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
  const [autoPreview, setAutoPreview] = useState<any>(null);
  const [autoPreviewErr, setAutoPreviewErr] = useState("");
  const [autoSaving, setAutoSaving] = useState(false);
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

  const handleAutoPay = async () => {
    if (!autoPay || !student?.enrollmentId) return;
    const amt = parseFloat(autoPay.amount) || 0;
    if (amt <= 0) { toast.error("Enter a valid amount"); return; }
    if ((autoPay.method === "CHEQUE" || autoPay.method === "UPI" || autoPay.method === "BANK_TRANSFER" || autoPay.method === "ONLINE") && !autoPay.reference.trim()) {
      toast.error("Reference / Transaction no. is required for this payment mode"); return;
    }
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
    } catch (e: any) {
      toast.error(e?.response?.data?.error || "Payment failed");
    } finally {
      setAutoSaving(false);
    }
  };

  // Reprint ONE combined receipt for an auto-split payment (e.g. Rs 5000 spread over months)
  const printCombinedReceipt = async (receiptNo: string) => {
    try {
      const res = await axios.get(`${API}/fees/collection/combined-receipt`, { params: { receiptNo } });
      const d = res.data?.data;
      if (!d) { toast.error("Receipt not found"); return; }
      printDocument("fee_receipt", {
        receiptNo: d.receiptNo, paymentDate: d.paymentDate,
        studentName: d.studentName, admissionNo: d.admissionNo, fatherName: d.fatherName,
        className: d.className, section: d.section, rollNumber: d.rollNumber, session: d.session,
        feeHead: d.feeHead, feeItems: d.feeItems, amount: d.amount, method: d.method,
        installmentNet: d.amount, balance: d.balance,
        annualFee: d.annualFee, annualDiscount: d.annualDiscount,
        totalPaidTillDate: d.totalPaidTillDate, annualBalance: d.annualBalance,
        feePeriod: d.feePeriod,
      });
    } catch (e: any) {
      toast.error(e?.response?.data?.error || "Could not load combined receipt");
    }
  };
  const isSplitReceipt = (p: any) =>
    /-\d+$/.test(p?.receiptNo || "") || String(p?.remarks || "").includes("[Auto-split receipt");

  const handlePrintReceipt = async () => {





    if (!lastReceipt || !student) return;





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





    });





  };











  const formatDate = (date: string) =>





    new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });











  const formatCurrency = (amount: number) =>





    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 }).format(amount);











  return (





    <div className="p-3 md:p-6 max-w-7xl mx-auto box-border overflow-x-hidden">





      {/* Header */}





      <div className="mb-6">





        <h1 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">Fee Collection</h1>





        <p className="text-xs md:text-sm text-gray-600 dark:text-gray-400 mt-1">Search by student name, admission number, or class</p>





      </div>











      {/* Search Bar / Filters */}





      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-4 mb-6">





        {/* Row 1: Text Search */}





        <div className="flex flex-col sm:flex-row gap-3 mb-4">





          <input





            type="text"





            value={searchQuery}





            onChange={(e) => setSearchQuery(e.target.value)}





            onKeyDown={(e) => e.key === "Enter" && handleSearch()}





            placeholder="Search by Name, Admission No..."





            className="flex-1 px-4 py-2.5 border border-gray-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-primary-500 outline-none"





          />





          <button





            id="fee-search-btn"





            onClick={handleSearch}





            disabled={loading}





            className="w-full sm:w-auto px-6 py-2.5 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 font-semibold text-sm transition-all shadow-sm"





          >





            {loading ? "Searching..." : "Search"}





          </button>





        </div>











        {/* Row 2: Dropdown Filters */}





        <div className="flex flex-col md:flex-row gap-3 items-start md:items-center pt-4 border-t border-gray-100 dark:border-slate-700">





          <span className="text-xs text-gray-500 dark:text-gray-400 font-semibold uppercase tracking-wider whitespace-nowrap">Or filter by:</span>





          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full md:flex-1">





            <select





              value={selectedClass}





              onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection(""); }}





              className="w-full px-3 py-2 border border-gray-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-sm text-gray-800 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"





            >





              <option value="">Select Class</option>





              {classes.map((c) => (





                <option key={c.id} value={c.id}>{c.name}</option>





              ))}





            </select>





            <select





              value={selectedSection}





              onChange={(e) => setSelectedSection(e.target.value)}





              disabled={!selectedClass}





              className="w-full px-3 py-2 border border-gray-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-sm text-gray-800 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none disabled:opacity-50"





            >





              <option value="">All Sections</option>





              {sections.map((s) => (





                <option key={s.id} value={s.id}>{s.name}</option>





              ))}





            </select>





          </div>





          <button





            onClick={handleFilterSearch}





            disabled={loading || !selectedClass}





            className="w-full md:w-auto px-6 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 disabled:opacity-50 text-sm font-semibold transition-all shadow-sm"





          >





            {loading ? "..." : "Go"}





          </button>





        </div>





      </div>











      {!loading && searchQuery.trim().length >= 3 && !student && searchResults.length === 0 && (





        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-xl p-3 text-center mb-6">





          <p className="text-red-600 dark:text-red-400 text-sm font-medium">❌ Student not found</p>





        </div>





      )}











      {/* Multiple Results Found */}





      {searchResults.length > 0 && !student && (





        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-4 mb-6">





          <h3 className="text-sm font-bold text-gray-700 dark:text-gray-300 mb-3">





            Found {searchResults.length} students — select one:





          </h3>





          <div className="w-full overflow-x-auto scrollbar-thin">





            <table className="w-full min-w-[600px] text-sm">





              <thead>





                <tr className="bg-gray-50 dark:bg-slate-700 text-gray-600 dark:text-gray-300 font-semibold text-left">





                  <th className="px-3 py-2">Adm No</th>





                  <th className="px-3 py-2">Student Name</th>





                  <th className="px-3 py-2">Father Name</th>





                  <th className="px-3 py-2">Class</th>





                  <th className="px-3 py-2">Section</th>





                  <th className="px-3 py-2 text-center">Action</th>





                </tr>





              </thead>





              <tbody className="divide-y divide-gray-100 dark:divide-slate-700">





                {searchResults.map((s: any) => (





                  <tr key={s.enrollmentId} className="hover:bg-primary-50 dark:hover:bg-slate-700/50">





                    <td className="px-3 py-2 font-mono text-xs dark:text-white">{s.admissionNo}</td>





                    <td className="px-3 py-2 font-semibold dark:text-white">{s.name}</td>





                    <td className="px-3 py-2 text-gray-600 dark:text-gray-400">{s.fatherName}</td>





                    <td className="px-3 py-2 dark:text-gray-400">{s.className}</td>





                    <td className="px-3 py-2 dark:text-gray-400">{s.sectionName}</td>





                    <td className="px-3 py-2 text-center">





                      <button





                        onClick={() => { setSearchResults([]); handleSearchByEnrollment(s.enrollmentId); }}





                        className="px-3 py-1 bg-primary-600 text-white text-xs font-bold rounded-lg hover:bg-primary-700"





                      >





                        View





                      </button>





                    </td>





                  </tr>





                ))}





              </tbody>





            </table>





          </div>





        </div>





      )}











      {student && currentEnr && classStudents.length > 1 && (
            <StudentNavBar
              className="mb-4"
              students={classStudents.map((s: any) => ({ id: s.enrollmentId, name: s.name, hint: s.admissionNo || undefined }))}
              currentId={currentEnr}
              onChange={(enr) => handleSearchByEnrollment(enr)}
            />
          )}
          {/* Student Info Card */}





      {student && (





        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-4 md:p-5 mb-6">





          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">





            <div>





              <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Student Name</p>





              <p className="font-bold text-gray-900 dark:text-white mt-0.5 text-sm md:text-base">{student.name}</p>





            </div>





            <div>





              <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Admission No</p>





              <p className="font-bold text-gray-900 dark:text-white mt-0.5 text-sm md:text-base font-mono">{student.admissionNo}</p>





            </div>





            <div>





              <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Class & Section</p>





              <p className="font-bold text-gray-900 dark:text-white mt-0.5 text-sm md:text-base">{student.class} - {student.section}</p>





            </div>





            <div>





              <p className="text-xs text-gray-400 uppercase font-semibold tracking-wider">Father's Name</p>





              <p className="font-bold text-gray-900 dark:text-white mt-0.5 text-sm md:text-base">{student.fatherName}</p>





            </div>





          </div>











          {summary && (





            <div className="mt-5 pt-4 border-t border-gray-100 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">





              <div className="text-center p-2.5 bg-gray-50 dark:bg-slate-700/40 rounded-xl">





                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Total</p>





                <p className="font-bold text-sm md:text-base text-gray-900 dark:text-white mt-0.5">{formatCurrency(summary.totalAmount)}</p>





              </div>





              <div className="text-center p-2.5 bg-gray-50 dark:bg-slate-700/40 rounded-xl">





                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Discount</p>





                <p className="font-bold text-sm md:text-base text-purple-600 dark:text-purple-400 mt-0.5">{formatCurrency(summary.totalDiscount)}</p>





              </div>





              <div className="text-center p-2.5 bg-gray-50 dark:bg-slate-700/40 rounded-xl">





                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Fine</p>





                <p className="font-bold text-sm md:text-base text-red-600 dark:text-red-400 mt-0.5">{formatCurrency(summary.totalFine)}</p>





              </div>





              <div className="text-center p-2.5 bg-gray-50 dark:bg-slate-700/40 rounded-xl">





                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Net</p>





                <p className="font-bold text-sm md:text-base text-gray-900 dark:text-white mt-0.5">{formatCurrency(summary.totalNet)}</p>





              </div>





              <div className="text-center p-2.5 bg-green-50 dark:bg-green-950/20 rounded-xl border border-green-100 dark:border-green-900/40">





                <p className="text-[11px] font-semibold text-green-600 dark:text-green-400">Paid</p>





                <p className="font-bold text-sm md:text-base text-green-700 dark:text-green-400 mt-0.5">{formatCurrency(summary.totalPaid)}</p>





              </div>





              <div className="text-center p-2.5 bg-red-50 dark:bg-red-950/20 rounded-xl border border-red-100 dark:border-red-900/40">





                <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">Balance</p>





                <p className="font-bold text-sm md:text-base text-red-700 dark:text-red-400 mt-0.5">{formatCurrency(summary.totalBalance)}</p>





              </div>





            </div>





          )}





        </div>





      )}











      {/* Assign Fees Empty Block */}





      {student && fees.length === 0 && !loading && (





        <div className="bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/60 rounded-xl p-6 text-center mb-6">





          <p className="text-yellow-800 dark:text-yellow-400 mb-3 font-medium">No fees assigned for this student yet.</p>





          <button onClick={handleAssignFees} disabled={assigning} className="px-6 py-2.5 bg-yellow-600 text-white rounded-xl hover:bg-yellow-700 disabled:opacity-50 font-bold text-sm">





            {assigning ? "Assigning..." : "Assign Fees"}





          </button>





        </div>





      )}











      {/* Fee Layout Table */}





      {/* Auto-split: pay any amount (e.g. Rs 5000 against Rs 500/month) */}
      {fees.length > 0 && student && (summary?.totalBalance || 0) > 0 && (
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center gap-2 justify-between rounded-xl border border-indigo-200 bg-indigo-50 dark:bg-indigo-950/30 dark:border-indigo-900 px-4 py-3">
          <p className="text-sm text-indigo-900 dark:text-indigo-200">
            <strong>Koi bhi amount jama karein</strong> — ERP use apne aap purane mahino se installment me baant dega.
          </p>
          <button
            type="button"
            onClick={() => { setAutoPay({ amount: "", method: "CASH", reference: "", remarks: "" }); setAutoPreview(null); setAutoPreviewErr(""); }}
            className="shrink-0 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-lg shadow-sm"
          >
            💰 Any Amount Pay
          </button>
        </div>
      )}

      {fees.length > 0 && (





        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 overflow-hidden mb-6">





          <div className="w-full overflow-x-auto scrollbar-thin">





            <table className="min-w-[1000px] w-full divide-y divide-gray-200 dark:divide-slate-700">





              <thead className="bg-gray-50 dark:bg-slate-700">





                <tr className="text-gray-500 dark:text-gray-300 text-xs font-semibold uppercase tracking-wider text-left">





                  <th className="px-4 py-3 w-[5%]">#</th>





                  <th className="px-4 py-3 w-[25%]">Fee Head</th>





                  <th className="px-4 py-3 w-[12%]">Due Date</th>





                  <th className="px-4 py-3 text-right w-[10%]">Total</th>





                  <th className="px-4 py-3 text-right w-[10%]">Discount</th>





                  <th className="px-4 py-3 text-right w-[8%]">Fine</th>





                  <th className="px-4 py-3 text-right w-[10%]">Net</th>





                  <th className="px-4 py-3 text-right w-[10%]">Paid</th>





                  <th className="px-4 py-3 text-right w-[10%]">Balance</th>





                  <th className="px-4 py-3 text-center w-[10%]">Status</th>





                  <th className="px-4 py-3 text-center w-[10%]">Action</th>





                </tr>





              </thead>





              <tbody className="divide-y divide-gray-200 dark:divide-slate-700">





                {fees.map((fee) => (





                  <tr key={fee.id} className="hover:bg-gray-50/80 dark:hover:bg-slate-700/40 text-sm text-gray-900 dark:text-white">





                    <td className="px-4 py-3.5 font-medium">{fee.installmentNo}</td>





                    <td className="px-4 py-3.5">





                      <div>





                        <span className="font-bold">{fee.feeStructure?.name || `Installment #${fee.installmentNo}`}</span>





                        {fee.items && fee.items.length > 0 && (





                          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 font-medium">





                            {fee.items.map((i) => i.name).join(" • ")}





                          </p>





                        )}





                      </div>





                    </td>





                    <td className="px-4 py-3.5 text-gray-600 dark:text-gray-400 font-medium">{formatDate(fee.dueDate)}</td>





                    <td className="px-4 py-3.5 text-right font-semibold">{formatCurrency(fee.totalAmount)}</td>





                    <td className="px-4 py-3.5 text-right font-semibold text-purple-600 dark:text-purple-400">





                      {fee.discountAmount > 0 ? formatCurrency(fee.discountAmount) : "-"}





                    </td>





                    <td className="px-4 py-3.5 text-right font-semibold text-red-600 dark:text-red-400">





                      {fee.fineAmount > 0 ? formatCurrency(fee.fineAmount) : "-"}





                    </td>





                    <td className="px-4 py-3.5 text-right font-bold">{formatCurrency(fee.netAmount)}</td>





                    <td className="px-4 py-3.5 text-right font-semibold text-green-600 dark:text-green-400">{formatCurrency(fee.paidAmount)}</td>





                    <td className="px-4 py-3.5 text-right font-bold text-red-600 dark:text-red-400">{formatCurrency(fee.balanceAmount)}</td>





                    <td className="px-4 py-3.5 text-center">





                      <span className={`inline-flex px-2 py-0.5 text-xs font-bold rounded-full ${statusColors[fee.status]}`}>





                        {fee.status}





                      </span>





                    </td>





                    <td className="px-4 py-3.5 text-center">





                      {(fee.status === "PENDING" || fee.status === "PARTIAL" || fee.status === "OVERDUE") && (





                        <button onClick={() => openPaymentModal(fee)} className="px-4 py-1 bg-primary-600 text-white text-xs font-bold rounded-lg hover:bg-primary-700 shadow-sm">





                          Pay





                        </button>





                      )}





                    </td>





                  </tr>





                ))}





              </tbody>





            </table>





          </div>





        </div>





      )}











      {/* Payment History Log */}





      {student && fees.some(f => f.payments?.length > 0) && (





        <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-4 mb-6">





          <h3 className="text-sm font-bold text-gray-800 dark:text-white mb-3">📋 Payment History</h3>





          <div className="w-full overflow-x-auto scrollbar-thin">





            <table className="w-full min-w-[500px] text-xs">





              <thead>





                <tr className="bg-gray-50 dark:bg-slate-700 text-gray-600 dark:text-gray-300 font-semibold text-left">





                  <th className="px-3 py-2">#</th>





                  <th className="px-3 py-2">Receipt No</th>





                  <th className="px-3 py-2">Date</th>





                  <th className="px-3 py-2 text-right">Amount</th>





                  <th className="px-3 py-2">Method</th>





                  <th className="px-3 py-2 text-center">Print</th>





                </tr>





              </thead>





              <tbody className="divide-y divide-gray-100 dark:divide-slate-700">





                {fees.flatMap(f => f.payments || []).sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime()).map((p, idx) => (





                  <tr key={p.id} className="hover:bg-gray-50/50 dark:hover:bg-slate-700/30">





                    <td className="px-3 py-2 text-gray-500">{idx + 1}</td>





                    <td className="px-3 py-2 font-bold dark:text-white">{p.receiptNo}</td>





                    <td className="px-3 py-2 text-gray-600 dark:text-gray-400">{new Date(p.paymentDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td>





                    <td className="px-3 py-2 text-right font-bold text-green-600 dark:text-green-400">{formatCurrency(p.amount)}</td>





                    <td className="px-3 py-2 text-gray-600 dark:text-gray-400 font-medium">{p.method}</td>





                    <td className="px-3 py-2 text-center">





                      <button onClick={() => {
                        // Find the specific installment this payment belongs to
                        const parentFee = fees.find((f: any) => f.payments?.some((pay: any) => pay.id === p.id)) || fees[0];
                        const receiptItems = parentFee?.items?.map((i: any) => ({ name: i.name, amount: i.amount }))
                          || parentFee?.feeStructure?.items?.map((i: any) => ({ name: i.feeHead?.name || "Fee", amount: i.amount || 0 }))
                          || [];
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




                      }} className="text-primary-600 hover:text-primary-800 font-bold text-sm">🖨️</button>
                      {isSplitReceipt(p) && (
                        <button onClick={() => printCombinedReceipt(p.receiptNo)} title="Ek saath jama poori payment ki ek receipt" className="ml-2 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold">Poori Receipt</button>
                      )}





                    </td>





                  </tr>





                ))}





              </tbody>





            </table>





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
            <p className="text-xs text-gray-600 dark:text-gray-300 mb-3">
              Kul baki: <strong>{formatCurrency(summary?.totalBalance || 0)}</strong>. Amount sabse purane baki mahine se shuru hokar aage ke mahino me lagega. Discount / fine ke liye normal "Collect" button use karein.
            </p>
            <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Amount (Rs)</label>
            <input
              type="number" min={1} max={summary?.totalBalance || undefined} autoFocus
              value={autoPay.amount}
              onChange={(e) => setAutoPay({ ...autoPay, amount: e.target.value })}
              className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-lg font-bold mb-3"
              placeholder="e.g. 5000"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Mode</label>
                <select value={autoPay.method} onChange={(e) => setAutoPay({ ...autoPay, method: e.target.value })} className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm">
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="ONLINE">Online</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Reference / Txn No.</label>
                <input value={autoPay.reference} onChange={(e) => setAutoPay({ ...autoPay, reference: e.target.value })} className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm" placeholder={autoPay.method === "CASH" ? "Optional" : "Required"} />
              </div>
            </div>
            <input value={autoPay.remarks} onChange={(e) => setAutoPay({ ...autoPay, remarks: e.target.value })} className="w-full border border-gray-300 dark:border-slate-600 rounded-lg px-3 py-2 text-sm mb-3" placeholder="Remarks (optional)" />

            {autoPreviewErr && <p className="text-sm text-red-600 mb-3">{autoPreviewErr}</p>}
            {autoPreview?.allocation?.length > 0 && (
              <div className="mb-3 rounded-lg border border-gray-200 dark:border-slate-700 overflow-hidden">
                <div className="px-3 py-2 bg-gray-50 dark:bg-slate-700 text-xs font-bold text-gray-800 dark:text-gray-100">
                  {autoPreview.allocationSummary?.fullCount > 0 && (
                    <span className="text-green-700 dark:text-green-400">✅ Full: {autoPreview.allocationSummary.fullFrom}{autoPreview.allocationSummary.fullTo !== autoPreview.allocationSummary.fullFrom ? ` → ${autoPreview.allocationSummary.fullTo}` : ""} ({autoPreview.allocationSummary.fullCount}) </span>
                  )}
                  {autoPreview.allocationSummary?.partialMonth && (
                    <span className="text-amber-700 dark:text-amber-400"> ⚠️ Partial: {autoPreview.allocationSummary.partialMonth} (baki {formatCurrency(autoPreview.allocationSummary.partialBalance)})</span>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-gray-600 dark:text-gray-300"><th className="text-left px-3 py-1.5">Month</th><th className="text-right px-2 py-1.5">Baki tha</th><th className="text-right px-2 py-1.5">Ab jama</th><th className="text-right px-3 py-1.5">Status</th></tr></thead>
                    <tbody>
                      {autoPreview.allocation.map((r: any) => (
                        <tr key={r.studentFeeId} className="border-t border-gray-100 dark:border-slate-700 text-gray-900 dark:text-gray-100">
                          <td className="px-3 py-1.5">{r.month}<span className="block text-[10px] text-gray-500">{r.feeName}</span></td>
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
              <button type="button" onClick={() => setAutoPay(null)} disabled={autoSaving} className="flex-1 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-slate-600 text-sm font-semibold text-gray-800 dark:text-gray-100">Cancel</button>
              <button type="button" onClick={handleAutoPay} disabled={autoSaving || !autoPreview?.allocation?.length} className="flex-1 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold">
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





            <p className="text-green-800 font-bold text-sm">Payment Successful! Receipt No: {lastReceipt.receiptNo}</p>





            <p className="text-green-600 text-xs mt-0.5">Amount: {formatCurrency(lastReceipt.payment.amount)} via {lastReceipt.payment.method}</p>





          </div>





          <button id="print-receipt-btn" onClick={handlePrintReceipt} className="w-full sm:w-auto px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-bold text-xs uppercase tracking-wider transition-all">





            🖨️ Print Receipt





          </button>





        </div>





      )}











      {/* ===== PAYMENT MODAL ===== */}





      {paymentModal && (





        createPortal(<div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-2 sm:p-3 overflow-y-auto backdrop-blur-sm animate-fade-in">





          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-4 sm:p-5 my-auto max-h-[96vh] overflow-y-auto box-border">





            <h3 className="text-base font-bold text-gray-900 mb-0.5">Collect Payment</h3>





            <p className="text-xs text-gray-500 mb-3">Installment #{paymentModal.installmentNo}</p>











            {/* Fee Particulars */}





            {paymentModal.feeItems.length > 0 && (





              <div className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 sm:p-3 mb-3">





                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">Fee Particulars:</p>





                <div className="space-y-1 max-h-[120px] overflow-y-auto pr-1">





                  {paymentModal.feeItems.map((item, idx) => (





                    <label key={idx} className="flex items-center justify-between text-xs cursor-pointer hover:bg-white px-2 py-1 rounded-lg transition-all border border-transparent hover:border-gray-100">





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





                    <span className="text-xs font-semibold text-gray-600">Add Fine:</span>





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





                      className="w-20 px-2 py-1 border border-gray-300 rounded-lg text-xs font-bold outline-none"





                    />





                  </div>





                  <span className="text-xs font-bold text-gray-900">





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





                <p className="text-[10px] text-green-600 font-bold uppercase tracking-wide">Paid Till Date</p>





                <p className="text-sm font-black text-green-800">{formatCurrency(paymentModal.paidAmount)}</p>





              </div>





              <div className="bg-red-50 border border-red-100 rounded-lg p-2 text-center">





                <p className="text-[10px] text-red-600 font-bold uppercase tracking-wide">Balance Due</p>





                <p className="text-sm font-black text-red-800">{formatCurrency(paymentModal.balance)}</p>





              </div>





            </div>











            {/* Form Fields Stack */}





            <div className="space-y-2.5">





              <div>





                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-0.5">Apply Discount</label>





                <select





                  value={paymentForm.discountId}





                  onChange={(e) => handleDiscountSelect(e.target.value)}





                  className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm outline-none"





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





                    <span className="text-xs font-bold text-purple-800">Discount Applied</span>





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





                    className="w-full px-3 py-1.5 border border-purple-300 rounded-lg text-xs outline-none"





                  />





                </div>





              )}











              <div>





                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-0.5">Paying Amount <span className="text-red-500">*</span></label>





                <input





                  type="number"





                  value={paymentForm.amount}





                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}





                  className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-primary-500"





                  min={0}





                />





              </div>











              <div className="grid grid-cols-2 gap-2.5">





                <div>





                  <label className="block text-[11px] font-bold text-gray-700 uppercase mb-0.5">Payment Method <span className="text-red-500">*</span></label>





                  <select





                    value={paymentForm.method}





                    onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}





                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm outline-none"





                  >





                    <option value="CASH">Cash</option>





                    <option value="ONLINE">Online</option>





                    <option value="UPI">UPI</option>





                    <option value="CHEQUE">Cheque</option>





                    <option value="BANK_TRANSFER">Bank Transfer</option>





                  </select>





                </div>





                <div>





                  <label className="block text-[11px] font-bold text-gray-700 uppercase mb-0.5">Reference / Transaction ID</label>





                  <input





                    type="text"





                    value={paymentForm.reference}





                    onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}





                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm outline-none"





                    placeholder="Txn ID, Cheque No..."





                  />





                </div>





              </div>











              <div>





                <label className="block text-[11px] font-bold text-gray-700 uppercase mb-0.5">Remarks</label>





                <textarea





                  value={paymentForm.remarks}





                  onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })}





                  className="w-full px-2.5 py-1 border border-gray-300 rounded-lg text-sm outline-none resize-none"





                  rows={1}





                  placeholder="Optional remarks..."





                />





              </div>





            </div>











            {/* Summary */}





            <div className="mt-3 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">





              <div className="flex justify-between text-sm">





                <span className="text-gray-600">Paying</span>





                <span className="font-bold text-gray-900">{formatCurrency(parseFloat(paymentForm.amount) || 0)}</span>





              </div>





              {parseFloat(paymentForm.discountAmount) > 0 && (





                <div className="flex justify-between text-sm mt-1">





                  <span className="text-purple-600">Discount</span>





                  <span className="font-bold text-purple-700">{formatCurrency(parseFloat(paymentForm.discountAmount))}</span>





                </div>





              )}





              <div className="flex justify-between text-sm mt-1 pt-1 border-t border-gray-200">





                <span className="text-gray-700 font-medium">Total Settled</span>





                <span className="font-bold text-green-700">





                  {formatCurrency((parseFloat(paymentForm.amount) || 0) + (parseFloat(paymentForm.discountAmount) || 0))}





                </span>





              </div>





            </div>











            {/* Buttons */}





            <div className="flex gap-3 mt-3">





              <button onClick={() => setPaymentModal(null)} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-semibold">





                Cancel





              </button>





              <button





                onClick={handleCollectPayment}





                disabled={submitting}





                className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm font-semibold shadow-sm"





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





