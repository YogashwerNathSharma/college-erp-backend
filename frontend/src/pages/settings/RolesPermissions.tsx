import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { ShieldCheck, Loader2, Save, Printer, KeyRound, X, Download } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

//////////////////////////////////////////////////////
// Roles & Permissions page
// - Each user is a card. Card shows:
//     * Active / Inactive toggle (PATCH /api/permissions/:id/status)
//     * Class Teacher dropdown (TEACHER only, one section per teacher)
//     * All permission modules inline with toggles (PUT /api/permissions/:id)
// - No side panel / overlay. Modules are visible together on the card.
// Backend:
//   GET   /api/permissions/all-users        (ADMIN / SUPER_ADMIN)
//   GET   /api/permissions/:userId
//   PUT   /api/permissions/:userId          body: { permissions: {...} }
//   PATCH /api/permissions/:userId/status   body: { isActive }
//   GET   /api/teacher                      (current academic year)
//   GET   /api/section                      (valid classes, class name, classTeacherId)
//   PUT   /api/section/:id/class-teacher    (ADMIN)
//////////////////////////////////////////////////////

interface TenantUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  phone?: string | null;
}

interface TeacherRow {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  classIds: string[];
}

interface SectionRow {
  id: string;
  name: string;
  classId: string;
  isActive: boolean;
  classTeacherId?: string | null;
  class?: { name: string } | null;
}

interface PermDef {
  key: string;
  label: string;
  defaultValue: boolean;
}

interface PermModule {
  id: string;
  label: string;
  permissions: PermDef[];
}

// Same keys and defaults as PermissionManager (kept here so the page is self-contained)
const PERMISSION_MODULES: PermModule[] = [
  { id: "students", label: "Students", permissions: [
    { key: "canViewStudents", label: "View Students", defaultValue: true },
    { key: "canEditStudents", label: "Edit Students", defaultValue: false },
  ]},
  { id: "attendance", label: "Attendance", permissions: [
    { key: "canViewAttendance", label: "View Attendance", defaultValue: true },
    { key: "canMarkAttendance", label: "Mark Attendance", defaultValue: false },
  ]},
  { id: "exams", label: "Exams", permissions: [
    { key: "canViewResults", label: "View Results", defaultValue: true },
    { key: "canEnterMarks", label: "Enter Marks", defaultValue: false },
  ]},
  { id: "fees", label: "Fees", permissions: [
    { key: "canViewFees", label: "View Fees", defaultValue: false },
    { key: "canCollectFees", label: "Collect Fees", defaultValue: false },
  ]},
  { id: "library", label: "Library", permissions: [
    { key: "canManageLibrary", label: "Manage Library", defaultValue: false },
  ]},
  { id: "timetable", label: "Timetable", permissions: [
    { key: "canViewTimetable", label: "View Timetable", defaultValue: true },
    { key: "canManageTimetable", label: "Manage Timetable", defaultValue: false },
  ]},
  { id: "leave", label: "Leave", permissions: [
    { key: "canViewLeave", label: "View Leave", defaultValue: true },
    { key: "canApproveLeave", label: "Approve Leave", defaultValue: false },
  ]},
  { id: "salary", label: "Salary", permissions: [
    { key: "canViewSalary", label: "View Salary", defaultValue: false },
  ]},
  { id: "reports", label: "Reports", permissions: [
    { key: "canViewReports", label: "View Reports", defaultValue: true },
  ]},
];

const authHeaders = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Roles jinka password bulk reset mein NAHI badlega (admin khud lock-out na ho)
const PROTECTED_ROLES = ["ADMIN", "SUPER_ADMIN", "TENANT_ADMIN"];

interface ResetResult {
  name: string;
  email: string;
  role: string;
  phone?: string;
  status?: string;
  classTeacherOf?: string;
  password?: string;
  error?: string;
}

// POST /api/settings/users/:id/reset-password  -> { data: { newPassword } }
const resetOnePassword = async (userId: string): Promise<string> => {
  const res = await axios.post(getFullUrl(`/api/settings/users/${userId}/reset-password`), {}, { headers: authHeaders() });
  return res.data?.data?.newPassword;
};

//////////////////////////////////////////////////////
// Small switch
//////////////////////////////////////////////////////
function Switch({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? "bg-indigo-600" : "bg-gray-300 dark:bg-slate-600"
      } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

//////////////////////////////////////////////////////
// One user = one table row
//////////////////////////////////////////////////////
const ALL_PERMS = PERMISSION_MODULES.flatMap((m) => m.permissions.map((p) => ({ ...p, moduleId: m.id })));
const shortLabel = (label: string) => label.split(" ")[0];

interface UserRowProps {
  user: TenantUser;
  index: number;
  showClassTeacher: boolean;
  teacher?: TeacherRow;
  currentSection?: SectionRow;
  allowedSections: SectionRow[];
  sectionLabel: (s: SectionRow) => string;
  sectionHolderName: (s: SectionRow) => string | null;
  onRefresh: () => Promise<void>;
  onPasswordReset: (result: ResetResult) => void;
}

function UserRow({
  user,
  index,
  showClassTeacher,
  teacher,
  currentSection,
  allowedSections,
  sectionLabel,
  sectionHolderName,
  onRefresh,
  onPasswordReset,
}: UserRowProps) {
  const [isActive, setIsActive] = useState<boolean>(user.isActive);
  const [perms, setPerms] = useState<Record<string, boolean>>({});
  const [original, setOriginal] = useState<Record<string, boolean>>({});
  const [loadingPerms, setLoadingPerms] = useState(true);
  const [savingPerms, setSavingPerms] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [classBusy, setClassBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    setIsActive(user.isActive);
  }, [user.isActive]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingPerms(true);
        const res = await axios.get(getFullUrl(`/api/permissions/${user.id}`), { headers: authHeaders() });
        const data = res.data?.data || res.data || {};
        const next: Record<string, boolean> = {};
        ALL_PERMS.forEach((p) => {
          next[p.key] = data[p.key] ?? p.defaultValue;
        });
        if (!cancelled) {
          setPerms(next);
          setOriginal(next);
        }
      } catch {
        if (!cancelled) toast.error(`Could not load permissions for ${user.name}`);
      } finally {
        if (!cancelled) setLoadingPerms(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.name]);

  const changedKeys = useMemo(
    () => Object.keys(perms).filter((k) => perms[k] !== original[k]),
    [perms, original]
  );

  const handleStatus = async (next: boolean) => {
    try {
      setStatusBusy(true);
      await axios.patch(getFullUrl(`/api/permissions/${user.id}/status`), { isActive: next }, { headers: authHeaders() });
      setIsActive(next);
      toast.success(next ? `${user.name} activated` : `${user.name} deactivated`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setStatusBusy(false);
    }
  };

  const handleSavePerms = async () => {
    if (changedKeys.length === 0) return;
    const payload: Record<string, boolean> = {};
    changedKeys.forEach((k) => (payload[k] = perms[k]));
    try {
      setSavingPerms(true);
      await axios.put(getFullUrl(`/api/permissions/${user.id}`), payload, { headers: authHeaders() });
      setOriginal({ ...perms });
      toast.success(`${user.name}: permissions saved`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save permissions");
    } finally {
      setSavingPerms(false);
    }
  };

  const handleResetPassword = async () => {
    if (!window.confirm(`Reset password for ${user.name}? The new password will be shown only once.`)) return;
    try {
      setResetBusy(true);
      const pwd = await resetOnePassword(user.id);
      onPasswordReset({ name: user.name, email: user.email, role: user.role, password: pwd });
      toast.success(`${user.name}: password reset successfully`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Password reset failed");
    } finally {
      setResetBusy(false);
    }
  };

  const handleClassTeacher = async (newSectionId: string) => {
    if (!teacher) return;
    try {
      setClassBusy(true);
      if (currentSection && currentSection.id !== newSectionId) {
        await axios.put(getFullUrl(`/api/section/${currentSection.id}/class-teacher`), { classTeacherId: null }, { headers: authHeaders() });
      }
      if (newSectionId && newSectionId !== currentSection?.id) {
        await axios.put(getFullUrl(`/api/section/${newSectionId}/class-teacher`), { classTeacherId: teacher.id }, { headers: authHeaders() });
      }
      toast.success("Class teacher updated");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update class teacher");
    } finally {
      setClassBusy(false);
    }
  };

  const dirty = changedKeys.length > 0;

  return (
    <tr className={`border-b border-gray-100 dark:border-slate-700 ${dirty ? "bg-amber-50/60 dark:bg-amber-900/10" : "hover:bg-gray-50 dark:hover:bg-slate-700/40"}`}>
      <td className="px-2 py-2 text-xs text-gray-500">{index + 1}</td>
      <td className="px-3 py-2 sticky left-0 z-10 bg-white dark:bg-slate-800 min-w-[200px]">
        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{user.name}</p>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
      </td>
      <td className="px-3 py-2">
        <div className="flex items-center gap-2" title={isActive ? "Active" : "Inactive"}>
          <Switch checked={isActive} onChange={handleStatus} disabled={statusBusy} />
          <span className={`text-[11px] ${isActive ? "text-green-600 dark:text-green-400" : "text-gray-500"}`}>
            {isActive ? "Active" : "Off"}
          </span>
        </div>
      </td>
      {showClassTeacher && (
        <td className="px-3 py-2 min-w-[170px]">
          {!teacher ? (
            <span className="text-[11px] text-amber-600">Teacher profile not found</span>
          ) : allowedSections.length === 0 ? (
            <span className="text-[11px] text-amber-600">No section</span>
          ) : (
            <select
              className="w-full rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
              value={currentSection?.id || ""}
              disabled={classBusy}
              onChange={(e) => handleClassTeacher(e.target.value)}
            >
              <option value="">None</option>
              {allowedSections.map((s) => {
                const takenBy = !!s.classTeacherId && s.classTeacherId !== teacher.id;
                return (
                  <option key={s.id} value={s.id} disabled={takenBy}>
                    {sectionLabel(s)}
                    {takenBy ? ` (${sectionHolderName(s) || "another teacher"})` : ""}
                  </option>
                );
              })}
            </select>
          )}
        </td>
      )}
      {loadingPerms ? (
        <td colSpan={ALL_PERMS.length} className="px-3 py-2 text-center">
          <Loader2 className="w-4 h-4 animate-spin text-gray-400 inline" />
        </td>
      ) : (
        ALL_PERMS.map((p, i) => {
          const firstOfModule = i === 0 || ALL_PERMS[i - 1].moduleId !== p.moduleId;
          return (
            <td key={p.key} className={`px-1 py-2 text-center ${firstOfModule ? "border-l border-gray-200 dark:border-slate-700" : ""}`}>
              <input
                type="checkbox"
                title={p.label}
                className="h-4 w-4 accent-indigo-600 cursor-pointer"
                checked={!!perms[p.key]}
                onChange={(e) => setPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))}
              />
            </td>
          );
        })
      )}
      <td className="px-3 py-2 text-right border-l border-gray-200 dark:border-slate-700">
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSavePerms}
            disabled={savingPerms || !dirty}
            title={dirty ? `${changedKeys.length} unsaved change(s), click to save` : "No changes"}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-30"
          >
            {savingPerms ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </button>
          <button
            type="button"
            onClick={handleResetPassword}
            disabled={resetBusy}
            title="Reset password"
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40 whitespace-nowrap"
          >
            {resetBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
            Reset
          </button>
        </div>
      </td>
    </tr>
  );
}

//////////////////////////////////////////////////////
// Page
//////////////////////////////////////////////////////
export default function RolesPermissions() {
  const term = useInstitutionTerminology();
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [resetResults, setResetResults] = useState<ResetResult[] | null>(null);
  const [bulkResetting, setBulkResetting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [usersRes, teachersRes, sectionsRes] = await Promise.all([
        axios.get(getFullUrl("/api/permissions/all-users"), { headers: authHeaders() }),
        axios.get(getFullUrl("/api/teacher"), { headers: authHeaders(), params: { limit: 100 } }),
        axios.get(getFullUrl("/api/section"), { headers: authHeaders() }),
      ]);
      setUsers(usersRes.data?.data || []);
      const tList: any[] = teachersRes.data?.data?.data || [];
      setTeachers(
        tList.map((t: any) => ({
          id: t.id,
          email: t.email,
          name: t.name,
          phone: t.phone ?? t.mobile ?? null,
          classIds: (t.classes || []).map((c: any) => c.id),
        }))
      );
      setSections(sectionsRes.data?.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const teacherForUser = (u: TenantUser) =>
    teachers.find((t) => t.email?.toLowerCase() === u.email?.toLowerCase());

  const roles = useMemo(() => Array.from(new Set(users.map((u) => u.role))).sort(), [users]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map: Record<string, TenantUser[]> = {};
    for (const u of users) {
      if (roleFilter !== "ALL" && u.role !== roleFilter) continue;
      if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q)) continue;
      (map[u.role] ||= []).push(u);
    }
    Object.values(map).forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name)));
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [users, search, roleFilter]);

  const sectionLabel = (s: SectionRow) => (s.class?.name ? `${s.class.name} - ${s.name}` : s.name);

  //////////////////////////////////////////////////////
  // Print: Class Teacher list (logo + school name on top)
  //////////////////////////////////////////////////////
  const handlePrintClassTeachers = () => {
    const esc = (v: any) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const rows = sections
      .filter((s) => s.isActive && s.classTeacherId)
      .map((s) => ({
        teacher: teachers.find((t) => t.id === s.classTeacherId)?.name || "-",
        className: s.class?.name || "-",
        section: s.name || "-",
      }))
      .sort(
        (a, b) =>
          a.className.localeCompare(b.className, undefined, { numeric: true }) ||
          a.section.localeCompare(b.section)
      );

    if (rows.length === 0) {
      toast.error("No class teacher is assigned yet");
      return;
    }

    const tenant = JSON.parse(localStorage.getItem("tenant") || "{}");
    const schoolName = tenant?.name || "School";
    const logoUrl = tenant?.logoUrl ? getFullUrl(tenant.logoUrl) : "";
    const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>${term.classTeacher} List - ${esc(schoolName)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; }
  .head { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #111; padding-bottom: 10px; }
  .head img { width: 70px; height: 70px; object-fit: contain; }
  .head .txt { flex: 1; text-align: center; }
  .head h1 { margin: 0; font-size: 22px; text-transform: uppercase; letter-spacing: 1px; }
  .head h2 { margin: 6px 0 0; font-size: 15px; font-weight: 600; }
  .meta { display: flex; justify-content: space-between; font-size: 12px; margin: 10px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #444; padding: 7px 9px; text-align: left; }
  th { background: #eee; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  td.c { text-align: center; width: 50px; }
  .sign { margin-top: 60px; display: flex; justify-content: flex-end; font-size: 13px; }
  .sign div { border-top: 1px solid #111; padding-top: 4px; width: 180px; text-align: center; }
</style></head>
<body>
  <div class="head">
    ${logoUrl ? `<img src="${esc(logoUrl)}" alt="Logo" />` : ""}
    <div class="txt">
      <h1>${esc(schoolName)}</h1>
      <h2>${term.classTeacher} List</h2>
    </div>
    ${logoUrl ? `<div style="width:70px"></div>` : ""}
  </div>
  <div class="meta"><span>Total: ${rows.length}</span><span>Date: ${esc(today)}</span></div>
  <table>
    <thead><tr><th class="c">S.No.</th><th>${term.classTeacher} Name</th><th>Class</th><th>Section</th></tr></thead>
    <tbody>
      ${rows
        .map(
          (r, i) =>
            `<tr><td class="c">${i + 1}</td><td>${esc(r.teacher)}</td><td>${esc(r.className)}</td><td>${esc(r.section)}</td></tr>`
        )
        .join("")}
    </tbody>
  </table>
  <div class="sign"><div>Principal</div></div>
  <script>
    window.onload = function () {
      var img = document.querySelector("img");
      var go = function () { window.focus(); window.print(); };
      if (img && !img.complete) { img.onload = go; img.onerror = go; } else { go(); }
    };
  </script>
</body></html>`;

    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) {
      toast.error("Popup was blocked. Allow popups in your browser");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  //////////////////////////////////////////////////////
  // Password reset: single result add + bulk reset
  //////////////////////////////////////////////////////
  // User ki poori info (phone, status, class teacher of) + password
  const buildResult = (u: TenantUser, password?: string, error?: string): ResetResult => {
    const t = u.role === "TEACHER" ? teacherForUser(u) : undefined;
    const sec = t ? sections.find((s) => s.classTeacherId === t.id) : undefined;
    return {
      name: u.name,
      email: u.email,
      role: u.role.replace(/_/g, " "),
      phone: u.phone || t?.phone || "-",
      status: u.isActive ? "Active" : "Inactive",
      classTeacherOf: sec ? sectionLabel(sec) : "-",
      password,
      error,
    };
  };

  const addResetResult = (r: ResetResult) =>
    setResetResults((prev) => [...(prev || []).filter((p) => p.email !== r.email), r]);

  // Jo users abhi screen par dikh rahe hain (role filter + search), admin ko chhod kar
  const bulkTargets = useMemo(
    () =>
      roleFilter === "ALL"
        ? []
        : grouped
            .flatMap(([, list]) => list)
            .filter((u) => u.role === roleFilter && !PROTECTED_ROLES.includes(u.role)),
    [grouped, roleFilter]
  );

  const handleBulkReset = async () => {
    if (roleFilter === "ALL") {
      toast.error("Choose a role first (e.g. TEACHER). Bulk reset is not available for All Roles.");
      return;
    }
    if (bulkTargets.length === 0) {
      toast.error("No users found to reset");
      return;
    }
    const scope = `all ${roleFilter.replace(/_/g, " ")}`;
    const ok = window.confirm(
      `${scope} (${bulkTargets.length}) passwords will be reset together.\nOther roles (students, principal, admin) will not be affected.\n\nNew passwords will be shown only once — make sure to download or print them. Continue?`
    );
    if (!ok) return;

    setBulkResetting(true);
    setBulkProgress({ done: 0, total: bulkTargets.length });
    const results: ResetResult[] = new Array(bulkTargets.length);
    let next = 0;
    let done = 0;
    const worker = async () => {
      while (next < bulkTargets.length) {
        const i = next++;
        const u = bulkTargets[i];
        try {
          const pwd = await resetOnePassword(u.id);
          results[i] = buildResult(u, pwd);
        } catch (err: any) {
          results[i] = buildResult(u, undefined, err?.response?.data?.message || "Failed");
        }
        done++;
        setBulkProgress({ done, total: bulkTargets.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, bulkTargets.length) }, worker));
    setBulkResetting(false);
    setResetResults(results);
    const failed = results.filter((r) => r.error).length;
    if (failed) toast.error(`${failed} user(s) failed to reset`);
    else toast.success(`Passwords reset successfully for ${results.length} users`);
  };

  const downloadResetCsv = () => {
    if (!resetResults?.length) return;
    const q = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["S.No.", "Name", "Login (Email)", "New Password", "Phone", "Role", `${term.classTeacher} Of`, "Status"].map(q).join(","),
      ...resetResults.map((r, i) => [String(i + 1), r.name, r.email, r.password || `ERROR: ${r.error}`, r.phone || "-", r.role, r.classTeacherOf || "-", r.status || "-"].map(q).join(",")),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `reset-passwords-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const printResetList = () => {
    if (!resetResults?.length) return;
    const esc = (v: any) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const tenant = JSON.parse(localStorage.getItem("tenant") || "{}");
    const schoolName = tenant?.name || "School";
    const logoUrl = tenant?.logoUrl ? getFullUrl(tenant.logoUrl) : "";
    const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Login Credentials - ${esc(schoolName)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; } body { font-family: Arial, sans-serif; color:#111; margin:0; }
  .head { display:flex; align-items:center; gap:16px; border-bottom:2px solid #111; padding-bottom:10px; }
  .head img { width:70px; height:70px; object-fit:contain; } .head .txt { flex:1; text-align:center; }
  .head h1 { margin:0; font-size:22px; text-transform:uppercase; } .head h2 { margin:6px 0 0; font-size:15px; }
  .meta { display:flex; justify-content:space-between; font-size:12px; margin:10px 0; }
  table { width:100%; border-collapse:collapse; font-size:13px; } th, td { border:1px solid #444; padding:6px 8px; text-align:left; }
  th { background:#eee; -webkit-print-color-adjust:exact; print-color-adjust:exact; } td.pw { font-family: Consolas, monospace; font-weight:bold; }
  .note { font-size:11px; margin-top:10px; }
</style></head><body>
  <div class="head">${logoUrl ? `<img src="${esc(logoUrl)}" />` : ""}<div class="txt"><h1>${esc(schoolName)}</h1><h2>Login Credentials (Password Reset)</h2></div>${logoUrl ? `<div style="width:70px"></div>` : ""}</div>
  <div class="meta"><span>Total: ${resetResults.length}</span><span>Date: ${esc(today)}</span></div>
  <table><thead><tr><th>S.No.</th><th>Name</th><th>Login (Email)</th><th>New Password</th><th>Phone</th><th>Role</th><th>${term.classTeacher} Of</th><th>Status</th></tr></thead><tbody>
  ${resetResults.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td class="pw">${esc(r.password || "ERROR")}</td><td>${esc(r.phone)}</td><td>${esc(r.role)}</td><td>${esc(r.classTeacherOf)}</td><td>${esc(r.status)}</td></tr>`).join("")}
  </tbody></table>
  <p class="note">Users must change this password on first login. This list is confidential.</p>
  <script>window.onload=function(){var i=document.querySelector("img");var g=function(){window.focus();window.print();};if(i&&!i.complete){i.onload=g;i.onerror=g;}else{g();}};</script>
</body></html>`;
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) { toast.error("Popup was blocked. Allow popups in your browser"); return; }
    w.document.open(); w.document.write(html); w.document.close();
  };

  const closeResetModal = () => {
    if (resetResults?.some((r) => r.password) && !window.confirm("These passwords will not be shown again. Did you download or print them? Close anyway?")) return;
    setResetResults(null);
  };

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-amber-600" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Roles &amp; Permissions</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              One row per user. Tick the checkboxes, then click Save on that row. The class teacher dropdown saves instantly.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handlePrintClassTeachers}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            Print {term.classTeacher}s
          </button>
          <button
            type="button"
            onClick={handleBulkReset}
            disabled={loading || bulkResetting || roleFilter === "ALL"}
            title={roleFilter === "ALL" ? "Choose a role from the dropdown first" : `Reset passwords for ${roleFilter.replace(/_/g, " ")} users only`}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {bulkResetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            {bulkResetting
              ? `Resetting ${bulkProgress.done}/${bulkProgress.total}`
              : roleFilter === "ALL"
                ? "Choose a role first"
                : `Reset ${roleFilter.replace(/_/g, " ")} Passwords (${bulkTargets.length})`}
          </button>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="ALL">All Roles</option>
            {roles.map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
            ))}
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name / email"
            className="rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm w-56"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : grouped.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          No users found. Create users from User Management first.
        </p>
      ) : (
        grouped.map(([role, roleUsers]) => {
          const showClassTeacher = role === "TEACHER";
          return (
            <section key={role} className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {role.replace(/_/g, " ")} ({roleUsers.length})
              </h2>
              <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 dark:bg-slate-900/60 text-[11px] uppercase text-gray-500 dark:text-gray-400">
                    <tr>
                      <th rowSpan={2} className="px-2 py-2">#</th>
                      <th rowSpan={2} className="px-3 py-2 sticky left-0 z-10 bg-gray-50 dark:bg-slate-900">User</th>
                      <th rowSpan={2} className="px-3 py-2">Status</th>
                      {showClassTeacher && <th rowSpan={2} className="px-3 py-2">{term.classTeacher} of</th>}
                      {PERMISSION_MODULES.map((m) => (
                        <th key={m.id} colSpan={m.permissions.length} className="px-2 pt-2 pb-0 text-center border-l border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200">
                          {m.label}
                        </th>
                      ))}
                      <th rowSpan={2} className="px-3 py-2 border-l border-gray-200 dark:border-slate-700"></th>
                    </tr>
                    <tr>
                      {ALL_PERMS.map((p, i) => {
                        const firstOfModule = i === 0 || ALL_PERMS[i - 1].moduleId !== p.moduleId;
                        return (
                          <th key={p.key} title={p.label} className={`px-1 pb-2 text-center font-normal normal-case ${firstOfModule ? "border-l border-gray-200 dark:border-slate-700" : ""}`}>
                            {shortLabel(p.label)}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {roleUsers.map((u, idx) => {
                      const teacher = u.role === "TEACHER" ? teacherForUser(u) : undefined;
                      const currentSection = teacher ? sections.find((s) => s.classTeacherId === teacher.id) : undefined;
                      // All active sections; the teacher's own classes first.
                      const allowedSections = teacher
                        ? sections
                            .filter((s) => s.isActive)
                            .slice()
                            .sort((a, b) => Number(teacher.classIds.includes(b.classId)) - Number(teacher.classIds.includes(a.classId)))
                        : [];
                      return (
                        <UserRow
                          key={u.id}
                          index={idx}
                          user={u}
                          showClassTeacher={showClassTeacher}
                          teacher={teacher}
                          currentSection={currentSection}
                          allowedSections={allowedSections}
                          sectionLabel={sectionLabel}
                          sectionHolderName={(s) => teachers.find((t) => t.id === s.classTeacherId)?.name || null}
                          onRefresh={fetchAll}
                          onPasswordReset={(r) => addResetResult(buildResult(u, r.password))}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })
      )}

      {/* Reset ke baad: poori info + password, Print / CSV */}
      {resetResults && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-6xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-slate-800 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-700 px-5 py-3">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  New Login Credentials ({resetResults.length})
                </h3>
                <p className="text-xs text-rose-600">These passwords will be shown only now. Be sure to Print or download the CSV.</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={printResetList} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-sm font-medium text-white">
                  <Printer className="w-4 h-4" /> Print
                </button>
                <button type="button" onClick={downloadResetCsv} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white">
                  <Download className="w-4 h-4" /> CSV
                </button>
                <button type="button" onClick={closeResetModal} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700" title="Close">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-gray-50 dark:bg-slate-900 text-[11px] uppercase text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Login (Email)</th>
                    <th className="px-3 py-2">New Password</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">{term.classTeacher} Of</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {resetResults.map((r, i) => (
                    <tr key={`${r.email}-${i}`} className="border-b border-gray-100 dark:border-slate-700">
                      <td className="px-3 py-2 text-xs text-gray-500">{i + 1}</td>
                      <td className="px-3 py-2 font-medium text-gray-900 dark:text-gray-100">{r.name}</td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">{r.email}</td>
                      <td className="px-3 py-2">
                        {r.password ? (
                          <code className="rounded bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 font-mono font-semibold text-amber-800 dark:text-amber-300 select-all">{r.password}</code>
                        ) : (
                          <span className="text-xs text-rose-600">{r.error || "Failed"}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">{r.phone}</td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">{r.role}</td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">{r.classTeacherOf}</td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-300">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
