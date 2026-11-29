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
// One user card
//////////////////////////////////////////////////////
interface UserCardProps {
  user: TenantUser;
  teacher?: TeacherRow;
  currentSection?: SectionRow;
  allowedSections: SectionRow[];
  sectionLabel: (s: SectionRow) => string;
  sectionHolderName: (s: SectionRow) => string | null;
  onRefresh: () => Promise<void>;
}

function UserCard({
  user,
  teacher,
  currentSection,
  allowedSections,
  sectionLabel,
  sectionHolderName,
  onRefresh,
}: UserCardProps) {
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

  // Load this user's permissions
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingPerms(true);
        const res = await axios.get(getFullUrl(`/api/permissions/${user.id}`), { headers: authHeaders() });
        const data = res.data?.data || res.data || {};
        const next: Record<string, boolean> = {};
        PERMISSION_MODULES.forEach((m) =>
          m.permissions.forEach((p) => {
            next[p.key] = data[p.key] ?? p.defaultValue;
          })
        );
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
      await axios.patch(
        getFullUrl(`/api/permissions/${user.id}/status`),
        { isActive: next },
        { headers: authHeaders() }
      );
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
      await axios.put(
        getFullUrl(`/api/permissions/${user.id}`),
        payload,
        { headers: authHeaders() }
      );
      setOriginal({ ...perms });
      toast.success("Permissions saved");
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
      // Clear old section first, then set the new one
      if (currentSection && currentSection.id !== newSectionId) {
        await axios.put(
          getFullUrl(`/api/section/${currentSection.id}/class-teacher`),
          { classTeacherId: null },
          { headers: authHeaders() }
        );
      }
      if (newSectionId && newSectionId !== currentSection?.id) {
        await axios.put(
          getFullUrl(`/api/section/${newSectionId}/class-teacher`),
          { classTeacherId: teacher.id },
          { headers: authHeaders() }
        );
      }
      toast.success("Class teacher updated");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update class teacher");
    } finally {
      setClassBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-4">
      {/* Header: name, email, active toggle */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">{user.name}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`text-xs font-medium ${
              isActive ? "text-green-600 dark:text-green-400" : "text-gray-500"
            }`}
          >
            {isActive ? "Active" : "Inactive"}
          </span>
          <Switch checked={isActive} onChange={handleStatus} disabled={statusBusy} />
        </div>
      </div>

      {/* Class teacher (TEACHER only) */}
      {user.role === "TEACHER" && (
        <div className="space-y-1">
          <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Class Teacher of</label>
          {!teacher ? (
            <p className="text-xs text-amber-600">
              No Teacher profile matches this login email.
            </p>
          ) : teacher.classIds.length === 0 ? (
            <p className="text-xs text-amber-600">No class assigned to this teacher yet.</p>
          ) : (
            <select
              className="w-full rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1.5 text-sm"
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
                    {takenBy
                      ? ` (class teacher: ${sectionHolderName(s) || "another teacher"})`
                      : ""}
                  </option>
                );
              })}
            </select>
          )}
        </div>
      )}

      {/* Permission modules: all visible together, no inner scroll */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Permissions
        </p>
        {loadingPerms ? (
          <div className="flex justify-center py-4">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PERMISSION_MODULES.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-gray-200 dark:border-slate-700 p-3 space-y-2"
              >
                <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{m.label}</p>
                {m.permissions.map((p) => (
                  <div key={p.key} className="flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-600 dark:text-gray-400">{p.label}</span>
                    <Switch
                      checked={!!perms[p.key]}
                      onChange={(val) => setPerms((prev) => ({ ...prev, [p.key]: val }))}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Save */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSavePerms}
          disabled={savingPerms || changedKeys.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {savingPerms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save permissions
        </button>
      </div>
    </div>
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

  const grouped = useMemo(() => {
    const map: Record<string, TenantUser[]> = {};
    for (const u of users) (map[u.role] ||= []).push(u);
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [users]);

  const sectionLabel = (s: SectionRow) =>
    s.class?.name ? `${s.class.name} - ${s.name}` : s.name;

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="w-6 h-6 text-amber-600" />
        <div>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Roles &amp; Permissions</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Turn users on or off, set permissions, and assign class teachers from each card.
          </p>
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
        grouped.map(([role, roleUsers]) => (
          <section key={role} className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {role.replace(/_/g, " ")} ({roleUsers.length})
            </h2>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {roleUsers.map((u) => {
                const teacher = u.role === "TEACHER" ? teacherForUser(u) : undefined;
                const currentSection = teacher
                  ? sections.find((s) => s.classTeacherId === teacher.id)
                  : undefined;
                const allowedSections = teacher
                  ? sections.filter((s) => s.isActive && teacher.classIds.includes(s.classId))
                  : [];
                return (
                  <UserCard
                    key={u.id}
                    user={u}
                    teacher={teacher}
                    currentSection={currentSection}
                    allowedSections={allowedSections}
                    sectionLabel={sectionLabel}
                    sectionHolderName={(s) =>
                      teachers.find((t) => t.id === s.classTeacherId)?.name || null
                    }
                    onRefresh={fetchAll}
                  />
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
