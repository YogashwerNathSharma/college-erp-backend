import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import {
  Copy,
  Search,
  Merge,
  AlertTriangle,
  CheckCircle,
  Loader2,
  Eye,
  ArrowRight,
  RefreshCw,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../../config/api";
import { PageHeader, ConfirmDialog, LoadingSkeleton, EmptyState } from "../../components/enterprise";

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface DuplicateGroup {
  field: string;
  value: string;
  students: DuplicateStudent[];
}

interface DuplicateStudent {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  phone: string;
  email: string;
  aadharNo: string;
  fatherName: string;
  status: string;
  createdAt: string;
  enrollments: { class: { name: string }; section: { name: string } }[];
}

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

function authHeaders() {
  return { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } };
}

export default function DuplicateManager() {
  const navigate = useNavigate();

  const [scanning, setScanning] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeConfirm, setMergeConfirm] = useState<{ primaryId: string; duplicateId: string; primaryName: string } | null>(null);
  const [selectedPrimary, setSelectedPrimary] = useState<Record<string, string>>({});

  // Manual check fields
  // Search field/value + "already scanned/checked" live in the URL (audit 2.6)
  // — opening a student and pressing Back re-shows the same results instead
  // of having to Scan / Check again.
  const [urlFilters, setUrlFilter] = useUrlFilters({ field: "phone", value: "", scanned: "", checked: "" });
  const checkField = (["aadhaar", "phone", "email", "admissionNo"].includes(urlFilters.field) ? urlFilters.field : "phone") as "aadhaar" | "phone" | "email" | "admissionNo";
  const setCheckField = (v: "aadhaar" | "phone" | "email" | "admissionNo") => { setUrlFilter("field", v); setUrlFilter("checked", ""); setCheckResult(null); };
  const checkValue = urlFilters.value;
  const setCheckValue = (v: string) => { setUrlFilter("value", v); setUrlFilter("checked", ""); };
  const [checkResult, setCheckResult] = useState<DuplicateStudent[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [groupFilter, setGroupFilter] = useState("");

  // ─── Scan for Duplicates ───────────────────────────────────
  const handleScan = async () => {
    setScanning(true);
    setDuplicates([]);
    try {
      const res = await axios.get(
        `${API_BASE_URL}/api/students/search/check-duplicate?scan=true`,
        authHeaders()
      );
      if (res.data.success) {
        const list = Array.isArray(res.data.data) ? res.data.data : [];
        setDuplicates(list);
        setHasScanned(true);
        setUrlFilter("scanned", "1");
        if (list.length === 0) {
          toast.success("No duplicates found! Database is clean.");
        } else {
          toast(`Found ${list.length} potential duplicate group(s)`, { icon: "⚠️" });
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Scan failed");
    } finally {
      setScanning(false);
    }
  };

  // ─── Manual Check ──────────────────────────────────────────
  const handleManualCheck = async () => {
    const trimmed = checkValue.trim();
    if (!trimmed) {
      toast.error("Please enter a value to check");
      return;
    }
    setChecking(true);
    setCheckResult(null);
    try {
      const params = new URLSearchParams();
      params.append("manual", "1");
      if (checkField === "aadhaar") params.append("aadharNo", trimmed);
      if (checkField === "phone") params.append("phone", trimmed);
      if (checkField === "email") params.append("email", trimmed);
      if (checkField === "admissionNo") params.append("admissionNo", trimmed);

      const res = await axios.get(
        `${API_BASE_URL}/api/students/search/check-duplicate?${params.toString()}`,
        authHeaders()
      );
      const raw = res.data?.data;
      const list: DuplicateStudent[] = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.duplicates)
          ? raw.duplicates.map((d: any) => d.student).filter(Boolean)
          : [];
      setCheckResult(list);
      setUrlFilter("checked", "1");
      if (list.length === 0) {
        toast.success("No duplicates found for this value");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Check failed");
    } finally {
      setChecking(false);
    }
  };

  const filteredDuplicates = groupFilter.trim()
    ? duplicates.filter((g) => {
        const q = groupFilter.trim().toLowerCase();
        return (
          g.field.toLowerCase().includes(q) ||
          g.value.toLowerCase().includes(q) ||
          g.students.some((s) =>
            `${s.firstName || ""} ${s.lastName || ""} ${s.admissionNo || ""} ${s.fatherName || ""} ${s.phone || ""} ${s.email || ""}`
              .toLowerCase()
              .includes(q)
          )
        );
      })
    : duplicates;

  // Coming Back / refresh: re-run what was already shown (read-only GETs).
  useEffect(() => {
    if (urlFilters.scanned === "1") handleScan();
    if (urlFilters.checked === "1" && urlFilters.value.trim()) handleManualCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Merge Students ────────────────────────────────────────
  const handleMerge = async () => {
    if (!mergeConfirm) return;
    setMerging(true);
    try {
      await axios.post(
        `${API_BASE_URL}/api/students/operations/merge`,
        { primaryId: mergeConfirm.primaryId, duplicateId: mergeConfirm.duplicateId },
        authHeaders()
      );
      toast.success("Students merged successfully!");
      setMergeConfirm(null);
      // Re-scan
      handleScan();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Merge failed");
    } finally {
      setMerging(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <PageHeader
        title="Duplicate Manager"
        subtitle="Find and merge duplicate student records"
        icon={<Copy className="w-6 h-6" />}
      />

      <div className="mt-6 space-y-6">
        {/* Scan Button */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">Automatic Duplicate Scan</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Scan the entire student database for potential duplicates by Aadhaar, phone number, and email.
              </p>
            </div>
            <button
              onClick={handleScan}
              disabled={scanning}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Scanning...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  Scan for Duplicates
                </>
              )}
            </button>
          </div>
        </div>

        {/* Manual Check */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-3">Manual Check</h3>
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Field</label>
              <select
                value={checkField}
                onChange={(e) => setCheckField(e.target.value as any)}
                className="border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white"
              >
                <option value="phone">Phone Number</option>
                <option value="aadhaar">Aadhaar Number</option>
                <option value="email">Email</option>
                <option value="admissionNo">Admission / SR No</option>
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Value</label>
              <input
                type="text"
                value={checkValue}
                onChange={(e) => setCheckValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleManualCheck(); }}
                placeholder={
                  checkField === "phone"
                    ? "Enter phone number"
                    : checkField === "aadhaar"
                      ? "Enter 12-digit Aadhaar"
                      : checkField === "admissionNo"
                        ? "Enter Admission / SR No"
                        : "Enter email"
                }
                className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              onClick={handleManualCheck}
              disabled={checking}
              className="flex items-center gap-2 bg-slate-700 dark:bg-slate-600 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
            >
              {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Check
            </button>
            {(checkValue || checkResult !== null) && (
              <button
                onClick={() => { setCheckValue(""); setCheckResult(null); }}
                className="flex items-center gap-1 border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-lg text-sm transition-colors"
                title="Clear"
              >
                <X className="w-4 h-4" />
                Clear
              </button>
            )}
          </div>

          {/* Manual Check Results */}
          {checkResult !== null && (
            <div className="mt-4">
              {checkResult.length === 0 ? (
                <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-900/20 rounded-xl">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                  <span className="text-sm text-green-700 dark:text-green-400">No duplicates found</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" />
                    Found {checkResult.length} record(s) matching this value:
                  </p>
                  {checkResult.map((s) => (
                    <div key={s.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{s.firstName} {s.lastName}</p>
                        <p className="text-xs text-slate-500">
                          {s.admissionNo || "—"} | {s.enrollments?.[0]?.class?.name || "No class"}{s.enrollments?.[0]?.section?.name ? ` ${s.enrollments[0].section.name}` : ""} | {s.phone || s.email || s.aadharNo || "—"} | {s.status}
                        </p>
                      </div>
                      <button
                        onClick={() => navigate(`/students/${s.id}/profile`)}
                        className="p-2 rounded-lg text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/20"
                        title="View Profile"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scan Results */}
        {hasScanned && (
          <div className="space-y-4">
            {duplicates.length === 0 ? (
              <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">No Duplicates Found</h3>
                <p className="text-sm text-slate-500 mt-1">Your student database is clean!</p>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Showing <span className="font-bold text-indigo-600">{filteredDuplicates.length}</span> of {duplicates.length} duplicate group(s)
                  </p>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={groupFilter}
                      onChange={(e) => setGroupFilter(e.target.value)}
                      placeholder="Filter by name, adm no, phone, email..."
                      className="w-full pl-9 pr-8 py-1.5 text-sm border border-slate-200 dark:border-slate-600 rounded-lg bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white"
                    />
                    {groupFilter && (
                      <button
                        onClick={() => setGroupFilter("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {filteredDuplicates.length === 0 ? (
                  <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-500">
                    No duplicate groups match "{groupFilter}"
                  </div>
                ) : filteredDuplicates.map((group, idx) => (
                <div key={idx} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <AlertTriangle className="w-5 h-5 text-amber-500" />
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      Duplicate {group.field}: <span className="text-indigo-600">{group.value}</span>
                    </h4>
                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                      {group.students.length} records
                    </span>
                  </div>

                  {/* Comparison Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-700/50">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Primary</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Name</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Adm No</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Father</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Class</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Status</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-500">Created</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-slate-500">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {group.students.map((student) => {
                          const groupKey = `${group.field}-${group.value}`;
                          const isPrimary = selectedPrimary[groupKey] === student.id;
                          return (
                            <tr key={student.id} className={isPrimary ? "bg-green-50 dark:bg-green-900/10" : ""}>
                              <td className="px-3 py-2">
                                <input
                                  type="radio"
                                  name={groupKey}
                                  checked={isPrimary}
                                  onChange={() => setSelectedPrimary((prev) => ({ ...prev, [groupKey]: student.id }))}
                                  className="w-4 h-4 text-indigo-600"
                                />
                              </td>
                              <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">{student.firstName} {student.lastName}</td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400 font-mono text-xs">{student.admissionNo}</td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{student.fatherName}</td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{student.enrollments?.[0]?.class?.name || "—"}</td>
                              <td className="px-3 py-2">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${student.status === "active" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>
                                  {student.status}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-slate-400 text-xs">{new Date(student.createdAt).toLocaleDateString("en-IN")}</td>
                              <td className="px-3 py-2 text-center">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => navigate(`/students/${student.id}/profile`)}
                                    className="p-1 rounded text-slate-400 hover:text-indigo-500"
                                    title="View Profile"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  {group.students.length > 2 && selectedPrimary[groupKey] && !isPrimary && (
                                    <button
                                      onClick={() => {
                                        const primaryId = selectedPrimary[groupKey];
                                        const primaryStudent = group.students.find((s) => s.id === primaryId);
                                        if (primaryId && primaryStudent) {
                                          setMergeConfirm({
                                            primaryId,
                                            duplicateId: student.id,
                                            primaryName: `${primaryStudent.firstName} ${primaryStudent.lastName}`,
                                          });
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium"
                                      title="Merge this duplicate into selected primary"
                                    >
                                      <Merge className="w-3 h-3" />
                                      Merge
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Merge Button */}
                  {group.students.length === 2 && selectedPrimary[`${group.field}-${group.value}`] && (
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() => {
                          const groupKey = `${group.field}-${group.value}`;
                          const primaryId = selectedPrimary[groupKey];
                          const duplicateId = group.students.find((s) => s.id !== primaryId)?.id;
                          const primaryStudent = group.students.find((s) => s.id === primaryId);
                          if (primaryId && duplicateId && primaryStudent) {
                            setMergeConfirm({ primaryId, duplicateId, primaryName: `${primaryStudent.firstName} ${primaryStudent.lastName}` });
                          }
                        }}
                        className="flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                      >
                        <Merge className="w-4 h-4" />
                        Merge into Primary
                      </button>
                    </div>
                  )}
                </div>
              ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* Merge Confirmation */}
      {mergeConfirm && (
        <ConfirmDialog
          open={!!mergeConfirm}
          title="Merge Student Records"
          message={`This will merge the duplicate record into "${mergeConfirm.primaryName}" (primary). The duplicate will be permanently removed. All related data (enrollments, fees, attendance) will be transferred to the primary record. This action CANNOT be undone.`}
          confirmLabel={merging ? "Merging..." : "Yes, Merge"}
          variant="danger"
          onConfirm={handleMerge}
          onCancel={() => setMergeConfirm(null)}
        />
      )}
    </div>
  );
}
