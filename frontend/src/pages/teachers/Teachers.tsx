
import { useEffect, useState } from "react";
import { API_BASE_URL } from "../../config/api";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiRefreshCw, FiUserX, FiUserCheck } from "react-icons/fi";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

const API = `${API_BASE_URL}/api`;
const PAGE_SIZE = 50;

interface Subject {
  id: string;
  name: string;
}

interface ClassItem {
  id: string;
  name: string;
}

interface Teacher {
  id: string;
  name: string;
  email: string;
  phone: string;
  subjects: Subject[];
  classes: ClassItem[];
  createdAt: string;
  isActive?: boolean;
}

interface Meta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const Teachers = () => {
  const navigate = useNavigate();
  const term = useInstitutionTerminology();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(false);
  // Filters live in the URL (audit 6.x) — refresh / Back keep them.
  const [urlFilters, setUrlFilter] = useUrlFilters({ q: "", page: "1", status: "active" });
  const status = urlFilters.status || "active";
  const search = urlFilters.q;
  const setSearch = (v: string) => setUrlFilter("q", v);
  const page = Number(urlFilters.page);
  const setPage = (v: number) => setUrlFilter("page", String(v));
  const [migrating, setMigrating] = useState(false);

  const token = localStorage.getItem("token");

  const fetchTeachers = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/teacher`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { page, limit: PAGE_SIZE, search, status },
      });

      if (res.data.success) {
        setTeachers(res.data.data.data);
        setMeta(res.data.data.meta);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to fetch teachers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers();
  }, [page, status]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchTeachers();
  };

  // Old emails (…@noemail.local etc.) -> firstname+lastname+year@rms.com
  const downloadCsv = (rows: any[]) => {
    const cell = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Name", "Academic Year", "Old Email", "New Login ID", "Login Exists", "Status"];
    const body = rows.map((r) => [r.name, r.academicYear, r.oldEmail, r.newEmail, r.hasLogin ? "Yes" : "No", r.status].map(cell).join(","));
    const blob = new Blob(["\uFEFF" + [head.join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `teacher-login-ids-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleMigrateEmails = async () => {
    setMigrating(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const preview = await axios.post(`${API}/teacher/migrate-emails`, {}, { headers });
      const p = preview.data?.data;
      if (!p) throw new Error("Preview failed");
      if (!p.changed) {
        toast.success(`Sab ${p.alreadyOk} teachers pehle se sahi format mein hain`);
        return;
      }
      const sample = p.rows.filter((r: any) => r.status === "WILL_UPDATE").slice(0, 5)
        .map((r: any) => `${r.name}: ${r.oldEmail}  ->  ${r.newEmail}`).join("\n");
      const ok = confirm(
        `${p.changed} teachers ki email (login ID) badlegi. Password same rahega.\n\n` +
        `Example:\n${sample}\n\n` + (p.failed ? `${p.failed} mein error hai (skip honge).\n\n` : "") +
        `Update karein?`
      );
      if (!ok) return;
      const res = await axios.post(`${API}/teacher/migrate-emails?apply=1`, {}, { headers });
      const r = res.data?.data;
      toast.success(`${r.changed} teachers update ho gaye${r.failed ? `, ${r.failed} error` : ""}`);
      downloadCsv(r.rows);
      fetchTeachers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Email update failed");
    } finally {
      setMigrating(false);
    }
  };

  // Deactivate: teacher leaves the list, subjects / class-teacher / timetable become free, login is blocked
  const handleToggleActive = async (teacher: Teacher) => {
    const makeActive = status === "inactive";
    const msg = makeActive
      ? `Activate ${teacher.name} again?\n\nLogin will work again. Subjects and class must be assigned again.`
      : `Deactivate ${teacher.name}?\n\n• All subjects of this teacher will become FREE\n• If class teacher, that section will become FREE\n• Timetable periods will become FREE\n• Login will be blocked\n\nYou can then assign these to another teacher.`;
    if (!confirm(msg)) return;
    try {
      const res = await axios.patch(`${API}/teacher/${teacher.id}/active`, { active: makeActive }, { headers: { Authorization: `Bearer ${token}` } });
      const f = res.data?.data?.freed || {};
      if (makeActive) toast.success(`${teacher.name} is active again`);
      else toast.success(`${teacher.name} deactivated. Freed: ${f.subjects || 0} subject(s), ${f.classTeacherOf || 0} class-teacher section(s), ${f.periods || 0} period(s)`, { duration: 6000 });
      fetchTeachers();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not change teacher status");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this teacher?")) return;

    try {
      const res = await axios.delete(`${API}/teacher/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.data.success) {
        toast.success("Teacher deleted successfully");
        fetchTeachers();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete teacher");
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-gray-800">Teachers</h1>
          <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden text-sm font-semibold">
            {[{ v: "active", l: "Active" }, { v: "inactive", l: "Deactivated" }].map((x) => (
              <button key={x.v} onClick={() => { setUrlFilter("status", x.v); setPage(1); }}
                className={`px-3 py-1.5 ${status === x.v ? (x.v === "active" ? "bg-green-600 text-white" : "bg-gray-700 text-white") : "bg-white text-gray-700 hover:bg-gray-50"}`}>
                {x.l}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
        <button
          onClick={handleMigrateEmails}
          disabled={migrating}
          title="Purani email ko firstname+lastname+year@rms.com format mein badlo"
          className="flex items-center gap-2 border border-primary-600 text-primary-600 px-4 py-2 rounded-lg hover:bg-primary-50 transition disabled:opacity-50"
        >
          <FiRefreshCw size={16} className={migrating ? "animate-spin" : ""} />
          {migrating ? "Updating..." : "Update Login IDs"}
        </button>
        <button
          onClick={() => navigate("/teachers/add")}
          className="flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 transition"
        >
          <FiPlus size={18} />
          Add Teacher
        </button>
        </div>
      </div>

      {/* Search */}
      <form onSubmit={handleSearch} className="mb-6">
        <div className="relative max-w-md">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, email, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
          />
        </div>
      </form>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      ) : teachers.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <p className="text-lg">No teachers found</p>
          <p className="text-sm mt-1">Click "Add Teacher" to create one</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded-lg shadow">
          <table className="w-full table-auto">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">
                  #
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">
                  Email
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">
                  Phone
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">
                  {term.classTeacher}
                </th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-600">
                  Subject + Assigned Class
                </th>
                <th className="px-4 py-3 text-center text-sm font-semibold text-gray-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {teachers.map((teacher, index) => (
                <tr
                  key={teacher.id}
                  className="border-b hover:bg-gray-50 transition"
                >
                  <td className="px-4 py-3 text-sm text-gray-700">
                    {(page - 1) * PAGE_SIZE + index + 1}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-800">
                    {teacher.name}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {teacher.email}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {teacher.phone}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {(teacher as any).classTeacherOf ? (
                      <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-xs font-semibold">{(teacher as any).classTeacherOf}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    <div className="flex flex-wrap gap-1">
                      {teacher.subjects?.map((sub) => (
                        <span key={sub.id} className="bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full text-xs">
                          {sub.name}{(sub as any).assignedClassName ? ` - ${(sub as any).assignedClassName}` : ""}
                        </span>
                      ))}
                      {teacher.classes?.filter((cls) => !teacher.subjects?.some((sub) => (sub as any).assignedClassName === cls.name)).map((cls) => (
                        <span key={cls.id} title="Class assigned" className="bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-xs">{cls.name}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-2">
                      <button
                        onClick={() => navigate(`/teachers/edit/${teacher.id}`)}
                        className="p-2 text-primary-600 hover:bg-primary-50 rounded-lg transition"
                        title="Edit"
                      >
                        <FiEdit2 size={16} />
                      </button>
                      <button
                        onClick={() => handleToggleActive(teacher)}
                        className={`p-2 rounded-lg transition ${status === "inactive" ? "text-green-600 hover:bg-green-50" : "text-amber-600 hover:bg-amber-50"}`}
                        title={status === "inactive" ? "Activate again" : "Deactivate (free subjects & class)"}
                      >
                        {status === "inactive" ? <FiUserCheck size={16} /> : <FiUserX size={16} />}
                      </button>
                      <button
                        onClick={() => handleDelete(teacher.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete"
                      >
                        <FiTrash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="flex justify-between items-center px-4 py-3 border-t">
              <p className="text-sm text-gray-600">
                Showing {(page - 1) * PAGE_SIZE + 1} to{" "}
                {Math.min(page * PAGE_SIZE, meta.total)} of {meta.total} teachers
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1 border rounded-lg text-sm disabled:opacity-50 hover:bg-gray-50 transition"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                  disabled={page === meta.totalPages}
                  className="px-3 py-1 border rounded-lg text-sm disabled:opacity-50 hover:bg-gray-50 transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Teachers;

