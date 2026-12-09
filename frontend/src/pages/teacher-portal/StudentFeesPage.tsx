import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import { FiDollarSign, FiSearch, FiAlertCircle, FiCheckCircle, FiPhoneCall } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import { useTeacherSection } from "../../context/TeacherSectionContext";

//////////////////////////////////////////////////////
// Teacher "Student Fees" page.
// Read-only: shows, for every student in the teacher's own class,
// how much total fee is due and how much has been paid so far.
// Backend: GET /api/section/my-class, GET /api/teacher/student-fees?sectionId=...
//////////////////////////////////////////////////////

interface SectionInfo {
  id: string;
  label: string;
}

interface FeeRow {
  enrollmentId: string;
  studentId: string;
  name: string;
  rollNumber: string | null;
  admissionNo: string | null;
  photoUrl: string | null;
  parentPhone: string | null;
  totalFee: number;
  paidAmount: number;
  dueAmount: number;
  status: "PAID" | "PARTIAL" | "DUE" | "NOT_ASSIGNED";
}

interface Totals {
  totalStudents: number;
  totalFee: number;
  totalPaid: number;
  totalDue: number;
  defaultersCount: number;
}

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

function formatINR(n: number) {
  return `\u20b9${(n || 0).toLocaleString("en-IN")}`;
}

// Normalize to a 10-digit Indian mobile number for tel:/wa.me links
function normalizePhone(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.length >= 10 ? digits.slice(-10) : null;
}

function dueReminderText(name: string, dueAmount: number, tenantName?: string) {
  const amount = `\u20b9${(dueAmount || 0).toLocaleString("en-IN")}`;
  return `Namaste, ${name} ki fee ${amount} abhi due hai. Kripya jald jama karayein. Dhanyavaad.${tenantName ? ` - ${tenantName}` : ""}`;
}

function StatusBadge({ status }: { status: FeeRow["status"] }) {
  const map: Record<FeeRow["status"], { label: string; cls: string }> = {
    PAID: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    PARTIAL: { label: "Partial", cls: "bg-amber-50 text-amber-700 border-amber-200" },
    DUE: { label: "Due", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    NOT_ASSIGNED: { label: "Not assigned", cls: "bg-gray-50 text-gray-500 border-gray-200" },
  };
  const s = map[status];
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold border ${s.cls}`}>{s.label}</span>
  );
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  tone: "blue" | "emerald" | "rose" | "amber";
}) {
  const TONE = {
    blue: "bg-blue-50 border-blue-200 text-blue-700",
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
    rose: "bg-rose-50 border-rose-200 text-rose-700",
    amber: "bg-amber-50 border-amber-200 text-amber-700",
  }[tone];
  return (
    <div className={`rounded-xl border p-4 flex items-center gap-3 ${TONE}`}>
      <Icon className="w-5 h-5 shrink-0" />
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</p>
        <p className="text-lg font-bold">{value}</p>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
    </div>
  );
}

export default function StudentFeesPage() {
  // Shared across the whole Teacher Portal \u2014 fetched once by TeacherLayout, not per page.
  const { section, loading: sectionLoading } = useTeacherSection();
  const [rows, setRows] = useState<FeeRow[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    if (!sectionLoading && !section) setLoading(false);
  }, [sectionLoading, section]);

  useEffect(() => {
    if (!section?.id) return;
    setLoading(true);
    setForbidden(false);
    setError(null);
    axios
      .get(getFullUrl("/api/teacher/student-fees"), { headers: getAuthHeaders(), params: { sectionId: section.id } })
      .then((res) => {
        const data = res.data?.data;
        setRows(Array.isArray(data?.students) ? data.students : []);
        setTotals(data?.totals || null);
      })
      .catch((err) => {
        if (err?.response?.status === 403) {
          setForbidden(true);
        } else {
          toast.error(err?.response?.data?.message || "Failed to load fee details");
          setError(err?.response?.data?.message || "Failed to load fee details");
        }
      })
      .finally(() => setLoading(false));
  }, [section]);

  const filteredRows = useMemo(() => {
    if (!searchTerm) return rows;
    const lower = searchTerm.toLowerCase();
    return rows.filter(
      (r) =>
        r.name?.toLowerCase().includes(lower) ||
        r.rollNumber?.toLowerCase().includes(lower) ||
        r.admissionNo?.toLowerCase().includes(lower)
    );
  }, [rows, searchTerm]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-800">Student Fees</h2>
        {section && <p className="text-sm text-gray-500">{section.label}</p>}
      </div>

      {loading ? (
        <Spinner />
      ) : !section ? (
        <div className="text-center py-12 text-gray-500 bg-white rounded-xl border border-gray-200">
          <FiDollarSign className="mx-auto text-4xl mb-3 text-gray-300" />
          <p>You are not set as a class teacher for any section.</p>
        </div>
      ) : forbidden ? (
        <div className="text-center py-12 text-amber-700 bg-amber-50 rounded-xl border border-amber-200 px-4">
          <FiAlertCircle className="mx-auto text-4xl mb-3 text-amber-400" />
          <p className="font-semibold">You don't have permission to view fee details.</p>
          <p className="text-sm text-amber-600 mt-1">Please ask your school admin to enable "View Fees" for your account.</p>
        </div>
      ) : error ? (
        <div className="text-center py-12 text-rose-600 bg-rose-50 rounded-xl border border-rose-200">{error}</div>
      ) : (
        <>
          {totals && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <SummaryTile icon={FiDollarSign} label="Total Fee" value={formatINR(totals.totalFee)} tone="blue" />
              <SummaryTile icon={FiCheckCircle} label="Collected" value={formatINR(totals.totalPaid)} tone="emerald" />
              <SummaryTile icon={FiAlertCircle} label="Due" value={formatINR(totals.totalDue)} tone="rose" />
              <SummaryTile icon={FiAlertCircle} label="Defaulters" value={totals.defaultersCount} tone="amber" />
            </div>
          )}

          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, roll no or admission no..."
                className="w-full pl-10 pr-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {filteredRows.length > 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Mobile: card list */}
              <div className="sm:hidden divide-y divide-gray-100">
                {filteredRows.map((r) => (
                  <div key={r.enrollmentId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 truncate">{r.name}</p>
                        <p className="text-xs text-gray-500">Roll {r.rollNumber || "-"}</p>
                      </div>
                      <div className="shrink-0"><StatusBadge status={r.status} /></div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div><p className="text-gray-500">Total</p><p className="font-medium text-gray-700">{formatINR(r.totalFee)}</p></div>
                      <div><p className="text-gray-500">Paid</p><p className="font-medium text-emerald-700">{formatINR(r.paidAmount)}</p></div>
                      <div><p className="text-gray-500">Due</p><p className={`font-medium ${r.dueAmount > 0 ? "text-rose-700" : "text-gray-500"}`}>{formatINR(r.dueAmount)}</p></div>
                    </div>
                    {r.dueAmount > 0 && normalizePhone(r.parentPhone) && (
                      <div className="flex gap-2">
                        <a
                          href={`tel:+91${normalizePhone(r.parentPhone)}`}
                          title="Parent ko call karein"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 text-emerald-700 py-2 text-xs font-medium"
                        >
                          <FiPhoneCall className="w-3.5 h-3.5" /> Call
                        </a>
                        <a
                          href={`https://wa.me/91${normalizePhone(r.parentPhone)}?text=${encodeURIComponent(dueReminderText(r.name, r.dueAmount))}`}
                          title="WhatsApp par message bhejein"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-green-50 text-green-700 py-2 text-xs font-medium"
                        >
                          <FaWhatsapp className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Tablet / desktop: table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="text-left px-5 py-3 font-medium text-gray-600">Name</th>
                      <th className="text-left px-5 py-3 font-medium text-gray-600 hidden sm:table-cell">Roll No</th>
                      <th className="text-right px-5 py-3 font-medium text-gray-600">Total Fee</th>
                      <th className="text-right px-5 py-3 font-medium text-gray-600">Paid</th>
                      <th className="text-right px-5 py-3 font-medium text-gray-600">Due</th>
                      <th className="text-right px-5 py-3 font-medium text-gray-600">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredRows.map((r) => (
                      <tr key={r.enrollmentId} className="hover:bg-gray-50">
                        <td className="px-5 py-3 font-medium text-gray-800">{r.name}</td>
                        <td className="px-5 py-3 text-gray-600 hidden sm:table-cell">{r.rollNumber || "-"}</td>
                        <td className="px-5 py-3 text-right text-gray-700">{formatINR(r.totalFee)}</td>
                        <td className="px-5 py-3 text-right text-emerald-700 font-medium">{formatINR(r.paidAmount)}</td>
                        <td className={`px-5 py-3 text-right font-medium ${r.dueAmount > 0 ? "text-rose-700" : "text-gray-500"}`}>
                          {formatINR(r.dueAmount)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <StatusBadge status={r.status} />
                            {r.dueAmount > 0 && normalizePhone(r.parentPhone) && (
                              <>
                                <a
                                  href={`tel:+91${normalizePhone(r.parentPhone)}`}
                                  title="Parent ko call karein"
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-7 h-7 flex items-center justify-center rounded-full bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                                >
                                  <FiPhoneCall className="w-3.5 h-3.5" />
                                </a>
                                <a
                                  href={`https://wa.me/91${normalizePhone(r.parentPhone)}?text=${encodeURIComponent(dueReminderText(r.name, r.dueAmount))}`}
                                  title="WhatsApp par message bhejein"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-7 h-7 flex items-center justify-center rounded-full bg-green-100 text-green-700 hover:bg-green-200"
                                >
                                  <FaWhatsapp className="w-3.5 h-3.5" />
                                </a>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500 bg-white rounded-xl border border-gray-200">
              <FiDollarSign className="mx-auto text-4xl mb-3 text-gray-300" />
              <p>No students found.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
