import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { getFullUrl } from "../../utils/url";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";
import { Sparkles, CheckCircle2, ArrowRight, Loader2 } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════
// 🧩 Academic Setup Wizard — Multi-Tenant Multi-SaaS Phase T2.2
//
// Generalized version of the original CoachingSetupWizard: works for ANY
// non-school institution type (Coaching, College, University) by reading
// its vocabulary from useInstitutionTerminology() instead of hardcoding
// "Session"/"Batch". For School this component is never rendered at all
// (InstitutionSetupLanding only shows it for non-school types), so there
// is zero behavior change for School either way.
//
// Shown only inside InstitutionSetupLanding, only to the tenant ADMIN.
// Lets the admin create their first Academic Year + first Class themselves,
// using the SAME existing endpoints School already uses (POST /api/academic,
// POST /api/class) — no new backend model, no new route. Both calls are
// already correctly scoped: academic-year creation is tenantId-scoped
// (academic.service.ts::createAcademicYear), and class creation is scoped
// by BOTH tenantId AND academicYearId (class.controller.ts::createClass) —
// so tenant isolation + academic-year scoping both hold with zero new
// backend code.
//
// Module assignment itself stays Super-Admin-only, exactly as before —
// this wizard only ever touches Academic Year / Class rows for THIS
// tenant, nothing platform-level.
// ═══════════════════════════════════════════════════════════════════════

type Step = "year" | "class" | "done";

export default function AcademicSetupWizard() {
  const navigate = useNavigate();
  const term = useInstitutionTerminology();
  const [step, setStep] = useState<Step>("year");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [yearName, setYearName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [academicYearId, setAcademicYearId] = useState<string | null>(null);

  const [className, setClassName] = useState("");
  const [departmentName, setDepartmentName] = useState("");

  const createYear = async () => {
    if (!yearName || !startDate || !endDate) {
      setError(`${term.academicYear} name, start date and end date are all required.`);
      return;
    }
    setError("");
    setSaving(true);
    try {
      const res = await axios.post(
        getFullUrl("/api/academic"),
        { name: yearName, startDate, endDate },
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );
      const year = res.data?.data;
      if (!year?.id) throw new Error(`${term.academicYear} was not created — please try again.`);
      setAcademicYearId(year.id);
      setStep("class");
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || `Could not create the ${term.academicYear.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  };

  const createClass = async () => {
    if (!className) {
      setError(`${term.class} name is required.`);
      return;
    }
    if (!academicYearId) {
      // Shouldn't happen (year step gates this), but fail safe rather than
      // silently posting a class with no academic year.
      setError(`No ${term.academicYear.toLowerCase()} found — please go back and create one first.`);
      setStep("year");
      return;
    }
    setError("");
    setSaving(true);
    try {
      // College/University only: optionally create a Department on the fly
      // and attach it to the new class/semester. Best-effort — if it fails,
      // the class is still created without a department (never blocks setup).
      let departmentId: string | undefined;
      if (term.hasDepartmentLevel && departmentName.trim()) {
        try {
          const deptRes = await axios.post(
            getFullUrl("/api/departments"),
            { name: departmentName.trim() },
            { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
          );
          departmentId = deptRes.data?.data?.id;
        } catch (deptErr) {
          console.error("Department creation failed (non-blocking):", deptErr);
        }
      }
      await axios.post(
        getFullUrl("/api/class"),
        { name: className, academicYearId, ...(departmentId && { departmentId }) },
        { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
      );
      setStep("done");
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || `Could not create the ${term.class.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  };

  if (step === "done") {
    return (
      <div className="text-left">
        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-medium mb-4">
          <CheckCircle2 size={18} /> {term.academicYear} and first {term.class.toLowerCase()} created!
        </div>
        <button
          onClick={() => navigate("/dashboard")}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium transition-colors"
        >
          Go to my dashboard <ArrowRight size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="text-left">
      <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 mb-4">
        <Sparkles size={16} className="text-teal-500" />
        Step {step === "year" ? "1" : "2"} of 2 — let's set up your {term.academicYear.toLowerCase()} and first {term.class.toLowerCase()}
      </div>

      {error && (
        <div className="mb-4 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {step === "year" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{term.academicYear} name (e.g. "2025-26")</label>
            <input
              value={yearName}
              onChange={(e) => setYearName(e.target.value)}
              placeholder="2025-26"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Start date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">End date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <button
            onClick={createYear}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium transition-colors mt-2"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
            {saving ? "Creating..." : `Create ${term.academicYear.toLowerCase()} & continue`}
          </button>
        </div>
      )}

      {step === "class" && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">First {term.class.toLowerCase()} name</label>
            <input
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder={term.class}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>
          {term.hasDepartmentLevel && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Department (optional — e.g. "Computer Science")
              </label>
              <input
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                placeholder="Leave blank to skip for now"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}
          <button
            onClick={createClass}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium transition-colors mt-2"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
            {saving ? "Creating..." : `Create ${term.class.toLowerCase()} & finish`}
          </button>
        </div>
      )}
    </div>
  );
}
