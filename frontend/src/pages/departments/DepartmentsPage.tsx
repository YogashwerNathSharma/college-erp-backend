import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import {
  Layers,
  Plus,
  Edit3,
  Trash2,
  X,
  CheckCircle,
  XCircle,
  Loader2,
  Search,
} from "lucide-react";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

// ─── Types ───────────────────────────────────────────────────────────────────

interface DepartmentClass {
  id: string;
  name: string;
  academicYearId: string;
}

interface Department {
  id: string;
  name: string;
  code: string | null;
  hodName: string | null;
  classes: DepartmentClass[];
  createdAt: string;
}

interface Toast {
  id: number;
  type: "success" | "error";
  message: string;
}

type ModalMode = "add" | "edit";

// ─── API Config ──────────────────────────────────────────────────────────────

const API_BASE = API_BASE_URL;

const getAuthHeaders = () => ({
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  },
});

// ─── Main Component ────────────────────────────────────────────────────────

const DepartmentsPage: React.FC = () => {
  const terminology = useInstitutionTerminology();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("add");
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [formName, setFormName] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formHodName, setFormHodName] = useState("");
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Action loading (per-row, used while a delete request is in flight)
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Toast state
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  // ─── Data Fetching ──────────────────────────────────────────────────────

  const fetchDepartments = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/departments`, getAuthHeaders());
      if (res.data.success) {
        setDepartments(Array.isArray(res.data.data) ? res.data.data : []);
      }
    } catch (err) {
      console.error("Failed to fetch departments:", err);
      showToast("error", "Failed to load departments.");
    }
  }, [showToast]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await fetchDepartments();
      setLoading(false);
    })();
  }, [fetchDepartments]);

  // ─── Filtering ──────────────────────────────────────────────────────────

  const filteredDepartments = departments.filter((d) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      d.name.toLowerCase().includes(q) ||
      (d.code || "").toLowerCase().includes(q) ||
      (d.hodName || "").toLowerCase().includes(q)
    );
  });

  // ─── Modal Actions ──────────────────────────────────────────────────────

  const openAddModal = () => {
    setModalMode("add");
    setEditingDept(null);
    setFormName("");
    setFormCode("");
    setFormHodName("");
    setModalOpen(true);
  };

  const openEditModal = (dept: Department) => {
    setModalMode("edit");
    setEditingDept(dept);
    setFormName(dept.name);
    setFormCode(dept.code || "");
    setFormHodName(dept.hodName || "");
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingDept(null);
    setFormName("");
    setFormCode("");
    setFormHodName("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast("error", "Department name is required.");
      return;
    }

    setFormSubmitting(true);

    try {
      if (modalMode === "add") {
        const res = await axios.post(
          `${API_BASE}/api/departments`,
          { name: formName.trim(), code: formCode.trim() || null, hodName: formHodName.trim() || null },
          getAuthHeaders()
        );
        if (res.data.success) {
          showToast("success", `Department "${formName.trim()}" created successfully.`);
          await fetchDepartments();
          closeModal();
        } else {
          showToast("error", res.data.message || "Failed to create department.");
        }
      } else {
        const res = await axios.put(
          `${API_BASE}/api/departments/${editingDept!.id}`,
          { name: formName.trim(), code: formCode.trim() || null, hodName: formHodName.trim() || null },
          getAuthHeaders()
        );
        if (res.data.success) {
          showToast("success", `Department updated to "${formName.trim()}".`);
          await fetchDepartments();
          closeModal();
        } else {
          showToast("error", res.data.message || "Failed to update department.");
        }
      }
    } catch (err: any) {
      showToast("error", err?.response?.data?.message || "Operation failed.");
    } finally {
      setFormSubmitting(false);
    }
  };

  // ─── Delete ─────────────────────────────────────────────────────────────

  const handleDelete = async (dept: Department) => {
    if (!confirm(`Delete "${dept.name}"? Classes assigned to it will be unassigned, not deleted.`)) return;

    try {
      setActionLoading(dept.id);
      const res = await axios.delete(`${API_BASE}/api/departments/${dept.id}`, getAuthHeaders());
      if (res.data.success) {
        showToast("success", `"${dept.name}" deleted.`);
        await fetchDepartments();
      } else {
        showToast("error", res.data.message || "Delete failed.");
      }
    } catch (err: any) {
      showToast("error", err?.response?.data?.message || "Delete failed.");
    } finally {
      setActionLoading(null);
    }
  };

  // ─── Render: Loading Skeleton ───────────────────────────────────────────

  if (loading) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="space-y-4 animate-pulse">
          <div className="flex items-center justify-between">
            <div>
              <div className="h-7 w-48 bg-gray-200 rounded-lg" />
              <div className="h-4 w-64 bg-gray-100 rounded mt-2" />
            </div>
            <div className="h-10 w-32 bg-gray-200 rounded-xl" />
          </div>
          <div className="bg-white rounded-2xl shadow-sm p-6 mt-6">
            <div className="space-y-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <div className="h-4 w-40 bg-gray-200 rounded" />
                  <div className="h-4 w-32 bg-gray-100 rounded" />
                  <div className="h-4 w-24 bg-gray-100 rounded" />
                  <div className="h-4 w-16 bg-gray-100 rounded ml-auto" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── Main Render ────────────────────────────────────────────────────────

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center">
              <Layers className="w-5 h-5 text-primary-600" />
            </div>
            Departments
          </h1>
          <p className="text-sm text-gray-500 mt-1 ml-[52px]">
            Group your {terminology.class.toLowerCase()}s under faculties/departments (e.g. Science, Commerce)
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          Add Department
        </button>
      </div>

      {/* Toast Messages */}
      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
              toast.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search departments..."
          className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {filteredDepartments.length === 0 ? (
          <div className="p-12 text-center">
            <Layers className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">
              {departments.length === 0
                ? "No departments created yet. Click \"Add Department\" to create one."
                : "No departments match your search."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 text-left text-gray-500 text-xs uppercase tracking-wide">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">HOD</th>
                  <th className="px-5 py-3 font-medium">{terminology.class}es</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredDepartments.map((dept) => (
                  <tr key={dept.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-gray-800">{dept.name}</td>
                    <td className="px-5 py-3.5 text-gray-500">{dept.code || "—"}</td>
                    <td className="px-5 py-3.5 text-gray-500">{dept.hodName || "—"}</td>
                    <td className="px-5 py-3.5 text-gray-500">{dept.classes?.length || 0}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEditModal(dept)}
                          className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(dept)}
                          disabled={actionLoading === dept.id}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                          title="Delete"
                        >
                          {actionLoading === dept.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-800">
                {modalMode === "add" ? "Add Department" : "Edit Department"}
              </h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Department Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Computer Science"
                  className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Code</label>
                <input
                  type="text"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="e.g. CSE"
                  className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Head of Department</label>
                <input
                  type="text"
                  value={formHodName}
                  onChange={(e) => setFormHodName(e.target.value)}
                  placeholder="e.g. Dr. A. Sharma"
                  className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 shadow-sm transition-all disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {formSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {modalMode === "add" ? "Create" : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DepartmentsPage;
