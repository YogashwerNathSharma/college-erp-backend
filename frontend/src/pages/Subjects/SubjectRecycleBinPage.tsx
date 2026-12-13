import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-hot-toast";
import { API_BASE_URL } from "../../config/api";

const API_BASE = API_BASE_URL;

const getAuthHeaders = () => ({
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  },
});

interface DeletedSubject {
  id: string;
  name: string;
  deletedAt?: string;
  class?: { id: string; name: string };
  academicYearId: string;
}

export default function SubjectRecycleBinPage() {
  const navigate = useNavigate();
  const [subjects, setSubjects] = useState<DeletedSubject[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchDeletedSubjects();
  }, []);

  const fetchDeletedSubjects = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/api/subjects/recycle-bin`, getAuthHeaders());
      setSubjects(res.data.data || []);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load recycle bin");
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (id: string, name: string) => {
    if (!window.confirm(`Restore "${name}"?`)) return;
    try {
      await axios.patch(`${API_BASE}/api/subjects/${id}/restore`, {}, getAuthHeaders());
      toast.success("Subject restored!");
      fetchDeletedSubjects();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to restore");
    }
  };

  const handlePermanentDelete = async (id: string, name: string) => {
    if (!window.confirm(`Permanently delete "${name}"?\n\nThis cannot be undone.`)) return;
    try {
      await axios.delete(`${API_BASE}/api/subjects/${id}/permanent`, getAuthHeaders());
      toast.success("Subject deleted permanently");
      fetchDeletedSubjects();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete");
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "-";
    try {
      return new Date(dateStr).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "-";
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">🗑️ Subjects Recycle Bin</h1>
          <p className="text-sm text-gray-500 mt-1">Restore a subject, or delete it permanently if it is not used anywhere</p>
        </div>
        <button
          onClick={() => navigate("/subjects")}
          className="px-4 py-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50 text-sm"
        >
          ← Back to Subjects
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-red-50 border-b">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Subject</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Class</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Deleted On</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              <tr><td colSpan={4} className="text-center py-8 text-gray-400">Loading...</td></tr>
            ) : subjects.length === 0 ? (
              <tr><td colSpan={4} className="text-center py-12 text-gray-400">Recycle bin is empty</td></tr>
            ) : (
              subjects.map((subject) => (
                <tr key={subject.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium">{subject.name}</td>
                  <td className="px-4 py-3 text-sm">{subject.class?.name || "-"}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{formatDate(subject.deletedAt)}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleRestore(subject.id, subject.name)}
                      className="px-3 py-1.5 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 text-xs font-medium"
                    >
                      ♻️ Restore
                    </button>
                    <button
                      onClick={() => handlePermanentDelete(subject.id, subject.name)}
                      className="ml-2 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 text-xs font-medium"
                    >
                      🗑️ Delete Permanently
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
