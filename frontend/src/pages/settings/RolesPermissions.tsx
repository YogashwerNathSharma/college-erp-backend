import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { ShieldCheck, Loader2, Save } from "lucide-react";
import { getFullUrl } from "../../utils/url";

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
}: UserRowProps) {
  const [isActive, setIsActive] = useState<boolean>(user.isActive);
  const [perms, setPerms] = useState<Record<string, boolean>>({});
  const [original, setOriginal] = useState<Record<string, boolean>>({});
  const [loadingPerms, setLoadingPerms] = useState(true);
  const [savingPerms, setSavingPerms] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [classBusy, setClassBusy] = useState(false);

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
            <span className="text-[11px] text-amber-600">Teacher profile nahi mila</span>
          ) : allowedSections.length === 0 ? (
            <span className="text-[11px] text-amber-600">Koi section nahi</span>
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
        <button
          type="button"
          onClick={handleSavePerms}
          disabled={savingPerms || !dirty}
          title={dirty ? `${changedKeys.length} change save karo` : "Koi change nahi"}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-30"
        >
          {savingPerms ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save
        </button>
      </td>
    </tr>
  );
}

//////////////////////////////////////////////////////
// Page
//////////////////////////////////////////////////////
export default function RolesPermissions() {
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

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

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-amber-600" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Roles &amp; Permissions</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Har user ek line mein. Checkbox lagao, phir us line ka Save dabao. Class teacher dropdown se turant save hota hai.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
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
            placeholder="Naam / email se dhoondho"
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
                      {showClassTeacher && <th rowSpan={2} className="px-3 py-2">Class Teacher of</th>}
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
    </div>
  );
}
