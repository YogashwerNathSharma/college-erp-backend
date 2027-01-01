

import { useEffect, useState } from "react";
import { API_BASE_URL } from "../../config/api";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import StudentNavBar from "../../components/common/StudentNavBar";
import axios from "axios";
import toast from "react-hot-toast";
import { FiDollarSign, FiDownload } from "react-icons/fi";
import PrintSignature from "../../components/PrintSignature";

const API = `${API_BASE_URL}/api`;

interface SalaryRecord {
  id: string;
  teacherId: string;
  teacher?: { name: string; email: string };
  month: number;
  year: number;
  basicSalary: number;
  allowances: { name: string; amount: number }[];
  deductions: { name: string; amount: number }[];
  totalAllowances: number;
  totalDeductions: number;
  netSalary: number;
  status: string;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const TeacherSalary = () => {
  const [teachers, setTeachers] = useState<any[]>([]);
  // Filters live in the URL (audit 6.x) — refresh / Back keep them.
  const [urlFilters, setUrlFilter] = useUrlFilters({ teacher: "", month: String(new Date().getMonth() + 1), year: String(new Date().getFullYear()) });
  const selectedTeacher = urlFilters.teacher;
  const setSelectedTeacher = (v: string) => setUrlFilter("teacher", v);
  const selectedMonth = Number(urlFilters.month);
  const setSelectedMonth = (v: number) => setUrlFilter("month", String(v));
  const selectedYear = Number(urlFilters.year);
  const setSelectedYear = (v: number) => setUrlFilter("year", String(v));
  const [salary, setSalary] = useState<SalaryRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [bankFormatLoading, setBankFormatLoading] = useState(false);

  const token = localStorage.getItem("token");

  const fetchTeachers = async () => {
    try {
      const res = await axios.get(`${API}/teacher?all=1`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data.success) setTeachers(res.data.data?.data || []);
    } catch (err) {
      toast.error("Failed to load teachers");
    }
  };

  const fetchSalary = async () => {
    if (!selectedTeacher) return;
    setLoading(true);
    try {
      const res = await axios.get(
        `${API}/teacher-salary/${selectedTeacher}/slip?month=${selectedMonth}&year=${selectedYear}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data.success) {
        setSalary(res.data.data);
      }
    } catch (err: any) {
      setSalary(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, []);

  useEffect(() => {
    fetchSalary();
  }, [selectedTeacher, selectedMonth, selectedYear]);

  const handlePrint = () => {
    window.print();
  };

  // Bank Transfer (NEFT/RTGS) printable format — one printable sheet
  // listing every teacher's salary for the selected month/year, ready
  // to hand to the bank or upload via the bank's NEFT portal.
  const handleBankFormat = async () => {
    setBankFormatLoading(true);
    try {
      const res = await axios.get(`${API}/teacher-salary/bank-format`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { month: selectedMonth, year: selectedYear },
      });
      if (!res.data.success) throw new Error("Failed to load bank format");
      const { rows, monthAbbr, totalAmount, incompleteCount } = res.data.data;

      const schoolAccount = window.prompt(
        "School's debit / source Account Number (printed in the Account Number column):",
        localStorage.getItem("schoolDebitAccountNo") || ""
      );
      if (schoolAccount === null) { setBankFormatLoading(false); return; }
      localStorage.setItem("schoolDebitAccountNo", schoolAccount);

      if (incompleteCount > 0) {
        toast.error(`${incompleteCount} teacher(s) are missing bank account/IFSC details — update their profile first`);
      }

      const rowsHtml = rows
        .map(
          (r: any, i: number) => `
        <tr>
          <td>${i + 1}</td>
          <td>${schoolAccount || ""}</td>
          <td class="num">${(r.amount || 0).toFixed(2)}</td>
          <td>${r.tranParticulars}</td>
          <td>${r.ifscCode || "—"}</td>
          <td>${r.beneficiaryAccount || "—"}</td>
          <td>${r.beneficiaryName}</td>
          <td>${r.address || "—"}</td>
        </tr>`
        )
        .join("");

      const html = `<!DOCTYPE html><html><head><title>Teacher Salary Bank Transfer Format - ${monthAbbr} ${selectedYear}</title>
      <style>
        *{margin:0;padding:0;box-sizing:border-box}
        body{font-family:'Segoe UI',Arial,sans-serif;padding:10mm;font-size:11px;color:#1a1a1a}
        h1{font-size:15px;margin-bottom:2px}
        .sub{font-size:11px;color:#555;margin-bottom:10px}
        table{width:100%;border-collapse:collapse}
        th,td{border:1px solid #333;padding:5px 6px;text-align:left;font-size:10px}
        th{background:#dbeafe;font-weight:700;text-transform:uppercase}
        td.num{text-align:right}
        tfoot td{font-weight:700;background:#f3f4f6}
        @media print{@page{size:A4 landscape;margin:8mm} -webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
      </style></head><body>
      <h1>Teacher Salary — Bank Transfer (NEFT/RTGS) Format</h1>
      <div class="sub">Salary Month: ${monthAbbr} ${selectedYear} &nbsp;|&nbsp; Total Teachers: ${rows.length} &nbsp;|&nbsp; Total Amount: ₹${totalAmount.toLocaleString("en-IN")}</div>
      <table>
        <thead><tr>
          <th>S.No.</th><th>Account Number*</th><th>Amount*</th><th>Tran Particulars*</th>
          <th>IFSC Code*</th><th>Beneficiary Account*</th><th>Beneficiary Name*</th><th>Address*</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot><tr><td colspan="2">TOTAL</td><td class="num">${totalAmount.toFixed(2)}</td><td colspan="5"></td></tr></tfoot>
      </table>
      <script>window.onload = function(){ window.print(); };</script>
      </body></html>`;

      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err.message || "Failed to generate bank format");
    } finally {
      setBankFormatLoading(false);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Payroll / Salary</h1>
      <div className="flex justify-end mb-4 print:hidden">
        <button
          onClick={handleBankFormat}
          disabled={bankFormatLoading}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-60"
        >
          <FiDownload size={16} /> {bankFormatLoading ? "Preparing…" : `Bank Transfer Format (${MONTHS[selectedMonth - 1]} ${selectedYear})`}
        </button>
      </div>

      {teachers.length > 1 && selectedTeacher && (
        <StudentNavBar
          label="Teacher"
          className="mb-4"
          students={teachers.map((t: any) => ({ id: t.id, name: t.name || `${t.firstName || ""} ${t.lastName || ""}`.trim(), hint: t.employeeId || undefined }))}
          currentId={selectedTeacher}
          onChange={setSelectedTeacher}
          isDirty={false}
        />
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Teacher</label>
            <select
              value={selectedTeacher}
              onChange={(e) => setSelectedTeacher(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            >
              <option value="">Select Teacher</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            >
              {MONTHS.map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            >
              {[2024, 2025, 2026].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : salary ? (
        <>
          {/* Salary Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-primary-50 border border-primary-200 rounded-lg p-5">
              <p className="text-sm text-gray-500">Basic Salary</p>
              <p className="text-2xl font-bold text-primary-600">
                ₹{salary.basicSalary?.toLocaleString()}
              </p>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-lg p-5">
              <p className="text-sm text-gray-500">Allowances</p>
              <p className="text-2xl font-bold text-green-600">
                ₹{salary.totalAllowances?.toLocaleString()}
              </p>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-5">
              <p className="text-sm text-gray-500">Deductions</p>
              <p className="text-2xl font-bold text-red-600">
                ₹{salary.totalDeductions?.toLocaleString()}
              </p>
            </div>
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-5">
              <p className="text-sm text-gray-500">Net Salary</p>
              <p className="text-2xl font-bold text-purple-600">
                ₹{salary.netSalary?.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Salary Breakdown */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b flex justify-between items-center">
              <h2 className="text-lg font-semibold text-gray-800">
                Salary Breakdown - {MONTHS[selectedMonth - 1]} {selectedYear}
              </h2>
              <button
                onClick={handlePrint}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
              >
                <FiDownload size={16} /> Download Payslip
              </button>
            </div>

            <div className="p-6">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 text-sm font-semibold text-gray-600">Description</th>
                    <th className="text-right py-2 text-sm font-semibold text-gray-600">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b">
                    <td className="py-3 text-sm text-gray-700">Basic Salary</td>
                    <td className="py-3 text-sm text-gray-700 text-right">
                      ₹{salary.basicSalary?.toLocaleString()}
                    </td>
                  </tr>

                  {/* Allowances */}
                  {(salary.allowances as any[])?.map((item: any, i: number) => (
                    <tr key={`a-${i}`} className="border-b">
                      <td className="py-3 text-sm text-gray-700">{item.name} (Allowance)</td>
                      <td className="py-3 text-sm text-green-600 text-right">
                        +₹{item.amount?.toLocaleString()}
                      </td>
                    </tr>
                  ))}

                  <tr className="border-b bg-gray-50">
                    <td className="py-3 text-sm font-medium text-gray-700">Total Allowances</td>
                    <td className="py-3 text-sm font-medium text-green-600 text-right">
                      +₹{salary.totalAllowances?.toLocaleString()}
                    </td>
                  </tr>

                  {/* Deductions */}
                  {(salary.deductions as any[])?.map((item: any, i: number) => (
                    <tr key={`d-${i}`} className="border-b">
                      <td className="py-3 text-sm text-gray-700">{item.name} (Deduction)</td>
                      <td className="py-3 text-sm text-red-600 text-right">
                        -₹{item.amount?.toLocaleString()}
                      </td>
                    </tr>
                  ))}

                  <tr className="border-b bg-gray-50">
                    <td className="py-3 text-sm font-medium text-gray-700">Total Deductions</td>
                    <td className="py-3 text-sm font-medium text-red-600 text-right">
                      -₹{salary.totalDeductions?.toLocaleString()}
                    </td>
                  </tr>

                  <tr className="bg-primary-50">
                    <td className="py-4 text-base font-bold text-gray-800">Net Salary</td>
                    <td className="py-4 text-base font-bold text-primary-600 text-right">
                      ₹{salary.netSalary?.toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {/* Principal Signature — visible only on print */}
            <PrintSignature />
          </div>
        </>
      ) : selectedTeacher ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <FiDollarSign className="mx-auto text-gray-300 mb-4" size={48} />
          <p className="text-gray-500">No salary record found for this month</p>
        </div>
      ) : null}
    </div>
  );
};

export default TeacherSalary;

