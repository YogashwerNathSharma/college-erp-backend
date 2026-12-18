import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";

/**
 * ONE page for roles (super admin). Pick a school -> see the roles that school has
 * (built-in + custom) -> create / edit custom roles with plain-language permissions.
 * Custom roles are saved by /api/super-admin/iam/tenant-roles and the school admin can only choose them.
 */
type Perm = { key: string; label: string; opens: string };
const GROUPS: { group: string; items: Perm[] }[] = [
  { group: "Students", items: [
    { key: "students.view", label: "View students", opens: "Students menu" },
    { key: "students.create", label: "Add students / admission", opens: "New Admission" },
    { key: "students.edit", label: "Edit students", opens: "Student profile edit" } ] },
  { group: "Attendance", items: [
    { key: "attendance.view", label: "View attendance", opens: "Attendance reports" },
    { key: "attendance.mark", label: "Mark attendance", opens: "Mark Attendance" } ] },
  { group: "Exams & marks", items: [
    { key: "exams.view", label: "View exams", opens: "Exams menu" },
    { key: "marks.view", label: "View marks", opens: "Results & report cards" },
    { key: "marks.entry", label: "Enter marks", opens: "Enter Marks" } ] },
  { group: "Fees", items: [
    { key: "fees.view", label: "View fees", opens: "Fees menu" },
    { key: "fees.collect", label: "Collect fees", opens: "Fee Collection" },
    { key: "fees.reports", label: "Fee reports", opens: "Fee Reports" } ] },
  { group: "Transport", items: [
    { key: "transport.view", label: "View transport", opens: "Transport page (routes, vehicles, drivers)" },
    { key: "transport.manage", label: "Manage transport", opens: "Add / edit routes, vehicles, allocations" } ] },
  { group: "Library & Hostel", items: [
    { key: "library.view", label: "View library", opens: "Library page" },
    { key: "library.manage", label: "Manage library", opens: "Issue / return books" },
    { key: "hostel.view", label: "View hostel", opens: "Hostel menu" },
    { key: "hostel.manage", label: "Manage hostel", opens: "Room allocation, mess" } ] },
  { group: "Staff & leave", items: [
    { key: "staff.view", label: "View staff", opens: "HR > Staff List" },
    { key: "leave.view", label: "View leave", opens: "HR > Leave" },
    { key: "leave.apply", label: "Apply for leave", opens: "Own leave request" },
    { key: "leave.approve", label: "Approve leave", opens: "Leave approvals" } ] },
  { group: "Other", items: [
    { key: "communication.view", label: "Communication", opens: "Notices, SMS" },
    { key: "reports.view", label: "Reports", opens: "Reports menu" },
    { key: "timetable.view", label: "Time table", opens: "Time Table" } ] },
];
const BUILTIN: { code: string; name: string; sees: string }[] = [
  { code: "PRINCIPAL", name: "Principal", sees: "Dashboard, students, exams, fees reports, approvals" },
  { code: "FOUNDER", name: "Founder", sees: "View-only: dashboard, students, fees, attendance, exams, reports, audit" },
  { code: "TEACHER", name: "Teacher", sees: "Own classes: attendance, marks, timetable, leave" },
  { code: "ACCOUNTANT", name: "Accountant", sees: "Fees (collect, reports), students lookup" },
  { code: "LIBRARIAN", name: "Librarian", sees: "Library (issue / return)" },
  { code: "TRANSPORT_MANAGER", name: "Transport Manager", sees: "Transport (view + manage), students, reports" },
  { code: "DRIVER", name: "Driver", sees: "Transport (view), communication, leave" },
  { code: "HOSTEL_WARDEN", name: "Hostel Warden", sees: "Hostel (view + manage), students, attendance" },
  { code: "HR_MANAGER", name: "HR Manager", sees: "Staff, teachers, leave approval, salary" },
  { code: "RECEPTIONIST", name: "Receptionist", sees: "Admission, gate pass, communication" },
  { code: "STAFF", name: "Staff", sees: "Own attendance and leave" },
];
const TEMPLATES: { label: string; perms: string[] }[] = [
  { label: "Transport incharge", perms: ["transport.view", "transport.manage", "students.view", "reports.view", "leave.view", "leave.apply"] },
  { label: "Exam controller", perms: ["exams.view", "marks.view", "marks.entry", "students.view", "reports.view"] },
  { label: "Fee clerk", perms: ["fees.view", "fees.collect", "students.view"] },
  { label: "View-only", perms: ["students.view", "attendance.view", "exams.view", "marks.view", "reports.view"] },
];

export default function TenantRolesPage() {
  const [tenants, setTenants] = useState<any[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [roles, setRoles] = useState<any[]>([]);
  const empty = { code: "", name: "", description: "", permissions: [] as string[], isActive: true };
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    axios.get(getFullUrl("/api/super-admin/tenants")).then((r) => setTenants(r.data?.data || [])).catch(() => toast.error("Could not load schools"));
  }, []);
  const load = useCallback(() => {
    if (!tenantId) { setRoles([]); return; }
    axios.get(getFullUrl("/api/super-admin/iam/tenant-roles"), { params: { tenantId } }).then((r) => setRoles(r.data?.data || [])).catch(() => toast.error("Could not load roles"));
  }, [tenantId]);
  useEffect(() => { load(); setForm(empty); setEditing(false); setOpen(false); /* eslint-disable-next-line */ }, [tenantId]);

  const toggle = (p: string) => setForm((f: any) => ({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x: string) => x !== p) : [...f.permissions, p] }));
  const save = async () => {
    const code = (form.code || form.name).toUpperCase().trim().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    try {
      await axios.post(getFullUrl("/api/super-admin/iam/tenant-roles"), { ...form, tenantId, code });
      toast.success("Role saved. The school can now pick it when creating users."); setForm(empty); setEditing(false); setOpen(false); load();
    } catch (e: any) { toast.error(e?.response?.data?.message || "Could not save role"); }
  };
  const remove = async (code: string) => {
    if (!window.confirm(`Delete role ${code}?`)) return;
    try { await axios.delete(getFullUrl(`/api/super-admin/iam/tenant-roles/${code}`), { params: { tenantId } }); toast.success("Deleted"); load(); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Could not delete"); }
  };
  const input = "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white";
  const card = "rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900";

  return (
    <div className="p-4 space-y-4 max-w-5xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Roles & Access</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Choose a school, see which roles it can give to its users, and add a custom role if needed. The school cannot create or change roles itself.</p>
      </div>

      <div className={`${card} p-3`}>
        <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">Step 1 — Select school</p>
        <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className={input}>
          <option value="">Select school…</option>
          {tenants.map((t: any) => <option key={t.id || t._id} value={t.id || t._id}>{t.name}</option>)}
        </select>
      </div>

      {tenantId && (<>
        <div className={`${card}`}>
          <p className="p-3 text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Step 2 — Built-in roles (every school has these, cannot be changed)</p>
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {BUILTIN.map((r) => (
              <div key={r.code} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{r.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{r.sees}</p>
              </div>
            ))}
          </div>
        </div>

        <div className={`${card}`}>
          <div className="p-3 flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Step 3 — Custom roles for this school</p>
            {!open && <button onClick={() => { setForm(empty); setEditing(false); setOpen(true); }} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">+ New role</button>}
          </div>
          {roles.length === 0 && !open && <p className="px-3 pb-3 text-sm text-slate-500 dark:text-slate-400">No custom roles yet. Built-in roles above are usually enough.</p>}
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {roles.map((r: any) => (
              <div key={r.code} className="px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">{r.name} <span className="text-xs text-slate-500">({r.code}){r.isActive === false ? " • inactive" : ""}</span></p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Can: {(r.permissions || []).map((k: string) => GROUPS.flatMap((g) => g.items).find((i) => i.key === k)?.label || k).join(", ") || "nothing yet"}</p>
                </div>
                <div className="flex gap-3 flex-none">
                  <button onClick={() => { setForm({ code: r.code, name: r.name, description: r.description || "", permissions: r.permissions || [], isActive: r.isActive !== false }); setEditing(true); setOpen(true); }} className="text-sm text-indigo-600 dark:text-indigo-400 hover:underline">Edit</button>
                  <button onClick={() => remove(r.code)} className="text-sm text-red-600 dark:text-red-400 hover:underline">Delete</button>
                </div>
              </div>
            ))}
          </div>

          {open && (
            <div className="p-3 border-t border-slate-200 dark:border-slate-700 space-y-3">
              <h2 className="font-semibold text-slate-900 dark:text-white">{editing ? `Edit ${form.name}` : "New role"}</h2>
              <div className="grid sm:grid-cols-2 gap-2">
                <input className={input} placeholder="Role name (e.g. Transport Incharge)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <input className={input} placeholder="Short note (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              {!editing && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">Quick start:</span>
                  {TEMPLATES.map((t) => <button key={t.label} onClick={() => setForm({ ...form, name: form.name || t.label, permissions: t.perms })} className="px-2.5 py-1 rounded-full border border-slate-300 dark:border-slate-600 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">{t.label}</button>)}
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">Tick what this role may do. The grey text shows which screen it opens.</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {GROUPS.map((g) => (
                  <div key={g.group} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2">
                    <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">{g.group}</p>
                    {g.items.map((p) => (
                      <label key={p.key} className="flex items-start gap-2 py-1 text-sm text-slate-800 dark:text-slate-100 cursor-pointer">
                        <input type="checkbox" className="mt-0.5" checked={form.permissions.includes(p.key)} onChange={() => toggle(p.key)} />
                        <span>{p.label}<span className="block text-xs text-slate-500 dark:text-slate-400">{p.opens}</span></span>
                      </label>
                    ))}
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>
              <div className="flex gap-2">
                <button onClick={save} disabled={!form.name.trim() || !form.permissions.length} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold">Save role</button>
                <button onClick={() => { setForm(empty); setEditing(false); setOpen(false); }} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm text-slate-700 dark:text-slate-200">Cancel</button>
              </div>
            </div>
          )}
        </div>
      </>)}
    </div>
  );
}
