import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Loader2, Save } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useBeforeUnloadWarning } from "../../hooks/useUrlFilters";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

//////////////////////////////////////////////////////
// Class Teacher Evaluation card (same format as admin Life Skills & Health)
//   - Student dropdown
//   - Skill table: Skill | TERM - 1st | TERM - 2nd (skills from admin master only)
//   - Health Status: Height, Weight, Blood Group, Dental Hygiene (free text),
//     Passed and Promoted to Class (dropdown, admin master, teacher picks),
//     Class Teacher's Remark (dropdown, admin master, teacher picks)
//   - School Reopen is NOT shown here: it's an admin-only, class+year-wide
//     setting (Masters -> School Reopen) and appears read-only on the
//     printed report card — the teacher never edits it per student.
// Backend:
//   GET  /api/exam/report-card-skills?classId=&academicYearId=
//   GET  /api/masters/promotion-status-master?classId=&academicYearId=
//   GET  /api/masters/class-teacher-remark-master?classId=&academicYearId=
//   GET  /api/exam/report-card-extras/:studentId?academicYearId=   (lifeSkills + health)
//   POST /api/exam/report-card-extras/:studentId/life-skills
//   POST /api/exam/report-card-extras/:studentId/health
//////////////////////////////////////////////////////

interface SkillItem {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

interface MasterOption {
  id: string;
  name: string;
}

interface StudentOption {
  id: string;
  name: string;
  admissionNo: string;
}

interface SkillValue {
  term1: string;
  term2: string;
}

interface HealthValue {
  height: string;
  weight: string;
  bloodGroup: string;
  dentalHygiene: string;
  passedPromotedToClass: string;
  totalWorkingDays: string;
  totalPresents: string;
  classTeacherRemark: string;
}

const emptyHealth: HealthValue = {
  height: "",
  weight: "",
  bloodGroup: "",
  dentalHygiene: "",
  passedPromotedToClass: "",
  totalWorkingDays: "",
  totalPresents: "",
  classTeacherRemark: "",
};

// Free-text health fields only — Passed and Promoted to Class / Class
// Teacher's Remark are rendered separately below as master-backed dropdowns.
const HEALTH_TEXT_FIELDS: [keyof HealthValue, string][] = [
  ["height", "Height"],
  ["weight", "Weight"],
  ["bloodGroup", "Blood Group"],
  ["dentalHygiene", "Dental Hygiene"],
  // Printed on the report card's Attendance block. Entered here once per
  // student per academic year, same as the other free-text health fields.
  ["totalWorkingDays", "Total Working Days"],
  ["totalPresents", "Total Presents"],
];

const inputClass =
  "w-full min-w-[60px] border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-gray-900 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const selectClass = inputClass;

export interface ClassTeacherSkillsProps {
  classId: string;
  academicYearId: string;
  students: StudentOption[];
  studentId?: string;
  /** Tells the page when there are unsaved changes (for Next/Prev warning). */
  onDirtyChange?: (dirty: boolean) => void;
}

export default function ClassTeacherSkills({ classId, academicYearId, students, studentId: controlledStudentId, onDirtyChange }: ClassTeacherSkillsProps) {
  const term = useInstitutionTerminology();
  // Unsaved-changes tracking (audit rule 4).
  const [isDirty, setIsDirtyState] = useState(false);
  const setIsDirty = (v: boolean) => {
    setIsDirtyState(v);
    onDirtyChange?.(v);
  };
  useBeforeUnloadWarning(isDirty);
  const token = localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [promotionOptions, setPromotionOptions] = useState<MasterOption[]>([]);
  const [remarkOptions, setRemarkOptions] = useState<MasterOption[]>([]);
  const [schoolReopenValue, setSchoolReopenValue] = useState<string>("");
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [localStudentId, setLocalStudentId] = useState("");
  // When the page passes a student, use it and hide the built-in dropdown (no duplicate)
  const studentId = controlledStudentId !== undefined ? controlledStudentId : localStudentId;
  const showDropdown = controlledStudentId === undefined;
  const [values, setValues] = useState<Record<string, SkillValue>>({});
  const [health, setHealth] = useState<HealthValue>(emptyHealth);
  // Admin-set names from the Exam Term Master (e.g. "SA-1"/"SA-2"), NOT
  // hard-coded — matches the printed report card and the bulk entry
  // screen. Comes from the same report-card-extras response fetched below.
  const [termNames, setTermNames] = useState<{ term1: string; term2: string }>({ term1: "Term-1", term2: "Term-2" });
  const [loadingValues, setLoadingValues] = useState(false);
  const [saving, setSaving] = useState(false);

  // Skill master + the two admin-managed dropdown masters, all for this
  // class + year (admin defined only).
  useEffect(() => {
    if (!classId || !academicYearId) return;
    setLoadingSkills(true);
    const safe = (p: Promise<any>) => p.then((r) => r).catch(() => null);
    Promise.all([
      safe(axios.get(getFullUrl(`/api/exam/report-card-skills?classId=${classId}&academicYearId=${academicYearId}`), { headers })),
      safe(axios.get(getFullUrl(`/api/masters/promotion-status-master?classId=${classId}&academicYearId=${academicYearId}&limit=200`), { headers })),
      safe(axios.get(getFullUrl(`/api/masters/class-teacher-remark-master?classId=${classId}&academicYearId=${academicYearId}&limit=200`), { headers })),
      safe(axios.get(getFullUrl(`/api/masters/school-reopen-master?classId=${classId}&academicYearId=${academicYearId}&limit=1`), { headers })),
    ])
      .then(([skillRes, promoRes, remarkRes, reopenRes]) => {
        const skillList = skillRes?.data?.data || [];
        setSkills(Array.isArray(skillList) ? skillList.filter((s: SkillItem) => s.isActive) : []);

        const promoList = promoRes?.data?.data || [];
        setPromotionOptions(Array.isArray(promoList) ? promoList.map((p: any) => ({ id: p.id, name: p.name })) : []);

        const remarkList = remarkRes?.data?.data || [];
        setRemarkOptions(Array.isArray(remarkList) ? remarkList.map((r: any) => ({ id: r.id, name: r.name })) : []);

        const reopenList = reopenRes?.data?.data || [];
        setSchoolReopenValue(Array.isArray(reopenList) && reopenList.length > 0 ? reopenList[0].name : "");

        if (!skillRes) toast.error("Skills load nahi hue");
      })
      .finally(() => setLoadingSkills(false));
  }, [classId, academicYearId]);

  // Saved skill values + health when a student is picked
  useEffect(() => {
    if (!studentId || !academicYearId) {
      setValues({});
      setHealth(emptyHealth);
      return;
    }
    setLoadingValues(true);
    axios
      .get(getFullUrl(`/api/exam/report-card-extras/${studentId}?academicYearId=${academicYearId}`), { headers })
      .then((res) => {
        const d = res.data?.data || {};
        const map: Record<string, SkillValue> = {};
        (d.lifeSkills || []).forEach((s: any) => {
          map[s.skillName] = { term1: s.term1Value || "", term2: s.term2Value || "" };
        });
        setValues(map);
        if (d.termNames?.term1 && d.termNames?.term2) {
          setTermNames({ term1: d.termNames.term1, term2: d.termNames.term2 });
        }
        const h = d.health;
        setHealth(
          h
            ? {
                height: h.height || "",
                weight: h.weight || "",
                bloodGroup: h.bloodGroup || "",
                dentalHygiene: h.dentalHygiene || "",
                passedPromotedToClass: h.passedPromotedToClass || "",
                totalWorkingDays: h.totalWorkingDays || "",
                totalPresents: h.totalPresents || "",
                classTeacherRemark: h.classTeacherRemark || "",
              }
            : emptyHealth
        );
      })
      .catch(() => toast.error("Student ka saved data load nahi hua"))
      .finally(() => setLoadingValues(false));
  }, [studentId, academicYearId]);

  // New student loaded → nothing unsaved.
  useEffect(() => {
    setIsDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const setSkillValue = (skillName: string, term: "term1" | "term2", value: string) => {
    setIsDirty(true);
    setValues((prev) => ({
      ...prev,
      [skillName]: { term1: prev[skillName]?.term1 || "", term2: prev[skillName]?.term2 || "", [term]: value },
    }));
  };

  const setHealthValue = (key: keyof HealthValue, value: string) => {
    setIsDirty(true);
    setHealth((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!studentId) {
      toast.error("Pehle student select karein");
      return;
    }
    setSaving(true);
    try {
      const skillsPayload = skills.map((s) => ({
        skillName: s.name,
        term1Value: values[s.name]?.term1 ?? "",
        term2Value: values[s.name]?.term2 ?? "",
      }));
      await axios.post(
        getFullUrl(`/api/exam/report-card-extras/${studentId}/life-skills`),
        { academicYearId, skills: skillsPayload },
        { headers }
      );
      // schoolReopen is admin-managed (School Reopen master), never saved from
      // this teacher screen — it is read into the printed report separately.
      await axios.post(
        getFullUrl(`/api/exam/report-card-extras/${studentId}/health`),
        { academicYearId, health },
        { headers }
      );
      toast.success(`${term.classTeacher} Evaluation saved`);
      setIsDirty(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-5">
      <h2 className="text-sm font-semibold text-gray-700">{term.classTeacher} Evaluation</h2>

      {showDropdown && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Student</label>
          <select
            value={studentId}
            onChange={(e) => setLocalStudentId(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm text-gray-900 bg-white"
          >
            <option value="">-- Select Student --</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.admissionNo ? `(${s.admissionNo})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {!studentId ? null : loadingSkills || loadingValues ? (
        <div className="flex justify-center py-6">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : (
        <>
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Skills</h3>
            {skills.length === 0 ? (
              <p className="text-sm text-amber-600">
                Admin ne abhi skills set nahi ki hain. Report Card Setup mein add karein.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="text-left px-2 py-2">Skill</th>
                      <th className="px-2 py-2 w-32">{termNames.term1}</th>
                      <th className="px-2 py-2 w-32">{termNames.term2}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {skills.map((s) => (
                      <tr key={s.id} className="border-t">
                        <td className="px-2 py-2 text-gray-800">{s.name}</td>
                        <td className="px-2 py-1">
                          <input
                            className={inputClass}
                            value={values[s.name]?.term1 || ""}
                            onChange={(e) => setSkillValue(s.name, "term1", e.target.value)}
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            className={inputClass}
                            value={values[s.name]?.term2 || ""}
                            onChange={(e) => setSkillValue(s.name, "term2", e.target.value)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Health Status</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {HEALTH_TEXT_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                  <input
                    className={inputClass}
                    value={health[key]}
                    onChange={(e) => setHealthValue(key, e.target.value)}
                  />
                </div>
              ))}

              {/* Passed and Promoted to Class — admin master, teacher picks one */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Passed and Promoted to Class</label>
                <select
                  className={selectClass}
                  value={health.passedPromotedToClass}
                  onChange={(e) => setHealthValue("passedPromotedToClass", e.target.value)}
                >
                  <option value="">-- Select --</option>
                  {promotionOptions.map((o) => (
                    <option key={o.id} value={o.name}>{o.name}</option>
                  ))}
                  {/* Keep a previously-saved value selectable even if it's no
                      longer an active master option, so it doesn't silently vanish. */}
                  {health.passedPromotedToClass && !promotionOptions.some((o) => o.name === health.passedPromotedToClass) && (
                    <option value={health.passedPromotedToClass}>{health.passedPromotedToClass}</option>
                  )}
                </select>
                {promotionOptions.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1">Admin ne abhi options set nahi ki hain (Masters → Promotion Status).</p>
                )}
              </div>

              {/* School Reopen — admin-managed, class+year wide, read-only here */}
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">School Reopen</label>
                <input
                  className={`${inputClass} bg-gray-100 text-gray-500 cursor-not-allowed`}
                  value={schoolReopenValue || "Admin ne set nahi kiya"}
                  readOnly
                  disabled
                  title="Admin-managed (Masters → School Reopen) — not editable here"
                />
              </div>
            </div>
          </div>

          {/* Class Teacher's Remark — admin master, teacher picks one */}
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-2">{term.classTeacher}'s Remark</h3>
            <select
              className={selectClass}
              value={health.classTeacherRemark}
              onChange={(e) => setHealthValue("classTeacherRemark", e.target.value)}
            >
              <option value="">-- Select Remark --</option>
              {remarkOptions.map((o) => (
                <option key={o.id} value={o.name}>{o.name}</option>
              ))}
              {health.classTeacherRemark && !remarkOptions.some((o) => o.name === health.classTeacherRemark) && (
                <option value={health.classTeacherRemark}>{health.classTeacherRemark}</option>
              )}
            </select>
            {remarkOptions.length === 0 && (
              <p className="text-xs text-amber-600 mt-1">Admin ne abhi remarks set nahi ki hain (Masters → Class Teacher Remark).</p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save evaluation
            </button>
          </div>
        </>
      )}
    </div>
  );
}
