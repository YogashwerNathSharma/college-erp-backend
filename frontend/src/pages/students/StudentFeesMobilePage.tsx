import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student mobile "Fees" view — read-only summary + installments.
// New, additive page. Uses the existing, already-working
// GET /api/student-portal/fees/summary and /fees/details endpoints.
//////////////////////////////////////////////////////

interface FeeSummary {
  totalAmount: number;
  totalPaid: number;
  totalBalance: number;
  totalDiscount: number;
  totalFine: number;
  installmentStats: {
    total: number;
    paid: number;
    pending: number;
    overdue: number;
    partial: number;
  };
  nextDue: {
    installmentNo: number;
    amount: number;
    dueDate: string;
    status: string;
  } | null;
}

interface FeeDetail {
  id: string;
  installmentNo: number;
  structureName: string;
  totalAmount: number;
  discountAmount: number;
  fineAmount: number;
  netAmount: number;
  paidAmount: number;
  balanceAmount: number;
  dueDate: string;
  status: string;
}

function statusColor(status: string) {
  switch ((status || "").toUpperCase()) {
    case "PAID":
      return "bg-green-100 text-green-700";
    case "OVERDUE":
      return "bg-red-100 text-red-700";
    case "PARTIAL":
      return "bg-amber-100 text-amber-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
}

export default function StudentFeesMobilePage() {
  const [summary, setSummary] = useState<FeeSummary | null>(null);
  const [details, setDetails] = useState<FeeDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [summaryRes, detailsRes] = await Promise.all([
          axios.get(getFullUrl("/api/student-portal/fees/summary")),
          axios.get(getFullUrl("/api/student-portal/fees/details")),
        ]);
        if (!cancelled) {
          setSummary(summaryRes.data?.data || null);
          setDetails(detailsRes.data?.data || []);
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load fees");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal/home" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold">Fees</h1>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : !summary ? (
          <p className="text-center text-sm text-gray-500">No fee records found.</p>
        ) : (
          <>
            <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-gray-500">Total Fee</p>
                <p className="text-lg font-bold text-gray-800">₹{summary.totalAmount?.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Paid</p>
                <p className="text-lg font-bold text-green-600">₹{summary.totalPaid?.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Balance</p>
                <p className="text-lg font-bold text-red-600">₹{summary.totalBalance?.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Discount</p>
                <p className="text-lg font-bold text-gray-800">₹{summary.totalDiscount?.toLocaleString("en-IN")}</p>
              </div>
            </div>

            {summary.nextDue && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-amber-700">Next Due · Installment {summary.nextDue.installmentNo}</p>
                  <p className="text-sm font-semibold text-amber-900">
                    ₹{summary.nextDue.amount?.toLocaleString("en-IN")} by{" "}
                    {new Date(summary.nextDue.dueDate).toLocaleDateString("en-IN")}
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">Installments</h3>
              <div className="space-y-3">
                {details.map((d) => (
                  <div key={d.id} className="flex items-center justify-between border-b border-gray-100 last:border-0 pb-3 last:pb-0">
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        #{d.installmentNo} · {d.structureName}
                      </p>
                      <p className="text-xs text-gray-500">
                        Due {d.dueDate ? new Date(d.dueDate).toLocaleDateString("en-IN") : "-"} · Balance ₹
                        {d.balanceAmount?.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full ${statusColor(d.status)}`}>
                      {d.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
