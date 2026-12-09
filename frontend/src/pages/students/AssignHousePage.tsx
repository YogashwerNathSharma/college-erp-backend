import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters, useBeforeUnloadWarning, confirmDiscard } from "../../hooks/useUrlFilters";

// Assign House (Masters > House Master) to students, section-wise.
// The house name then shows on the report card's "House" field.

interface Opt { id: string; name?: string; label?: string }
interface Row { id: string; name: string; admissionNo: string; rollNumber: string; houseId: string }

const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

export default function AssignHousePage({ embedded = false }: { embedded?: boolean }) {
  const [houses, setHouses] = useState<Opt[]>([]);
  const [sections, setSections] = useState<Opt[]>([]);
  // Section in the URL (audit 2.5). Own key so it never clashes with the page
  // this is embedded in.
  const [urlFilters, setUrlFilter] = useUrlFilters({ houseSection: "" });
  const sectionId = urlFilters.houseSection;
  const [isDirty, setIsDirty] = useState(false);
  useBeforeUnloadWarning(isDirty);
  const setSectionId = (v: string) => {
    if (v === sectionId || !confirmDiscard(isDirty)) return;
    setIsDirty(false);
    setUrlFilter("houseSection", v);
  };
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkHouse, setBulkHouse] = useState("");

  useEffect(() => {
    const load = async () => {
      let h: Opt[] = [];
      let s: Opt[] = [];
      try {
        const r = await axios.get(getFullUrl("/api/students/house-assign/options"), { headers: headers() });
        h = r.data?.data?.houses || [];
        s = r.data?.data?.sections || [];
      } catch (e: any) {
        console.error("house-assign/options failed:", e?.response?.status, e?.response?.data || e?.message);
      }
      // Fallback: same APIs the House Master table and other pages already use.
      if (!h.length) {
        try {
          const r = await axios.get(getFullUrl("/api/masters/house-master?page=1&limit=500"));
          h = (r.data?.data || []).filter((x: any) => x.isActive !== false).map((x: any) => ({ id: x.id || x._id, name: x.name }));
        } catch { /* ignore */ }
      }
      if (!s.length) {
        try {
          const [secRes, clsRes] = await Promise.all([
            axios.get(getFullUrl("/api/section")),
            axios.get(getFullUrl("/api/class")),
          ]);
          const clsList = clsRes.data?.data?.classes || clsRes.data?.data || [];
          const clsName = new Map((Array.isArray(clsList) ? clsList : []).map((c: any) => [c.id || c._id, c.name]));
          const secList = secRes.data?.data?.sections || secRes.data?.data || [];
          s = (Array.isArray(secList) ? secList : [])
            .map((x: any) => ({
              id: x.id || x._id,
              label: `${x.class?.name || x.className || clsName.get(x.classId) || ""} ${x.name}`.trim(),
            }))
            .sort((a: any, b: any) => a.label.localeCompare(b.label, undefined, { numeric: true }));
        } catch { /* ignore */ }
      }
      setHouses(h);
      setSections(s);
      if (!s.length) toast.error("No class / section found. Please restart the backend and try again.");
    };
    load();
  }, []);

  useEffect(() => {
    if (!sectionId) { setRows([]); return; }
    setLoading(true);
    axios
      .get(getFullUrl("/api/students/house-assign"), { headers: headers(), params: { sectionId } })
      .then((r) => setRows(r.data?.data || []))
      .catch(() => toast.error("Failed to load students"))
      .finally(() => setLoading(false));
  }, [sectionId]);

  const setHouse = (id: string, houseId: string) => {
    setIsDirty(true);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, houseId } : r)));
  };

  const applyToAll = () => {
    if (!bulkHouse) return;
    setIsDirty(true);
    setRows((prev) => prev.map((r) => ({ ...r, houseId: bulkHouse === "__none" ? "" : bulkHouse })));
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await axios.put(
        getFullUrl("/api/students/house-assign"),
        { assignments: rows.map((r) => ({ studentId: r.id, houseId: r.houseId || null })) },
        { headers: headers() }
      );
      const updated = res.data?.data?.updated ?? 0;
      if (updated === 0) toast.error("Nothing was saved — please check the students and try again");
      else setIsDirty(false);
      if (updated > 0) toast.success(`House saved for ${updated} student(s). Reopen the report card to see it.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const sel = "px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-800";

  return (
    <div className={embedded ? "space-y-4" : "p-4 sm:p-6 space-y-4"}>
      <h1 className={embedded ? "text-base font-semibold text-gray-900 dark:text-gray-100" : "text-xl font-bold text-gray-900 dark:text-gray-100"}>Assign House to Students</h1>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Class / Section</label>
          <select className={sel} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            <option value="">-- Select --</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
        {rows.length > 0 && (
          <div className="flex items-end gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">Set for all</label>
              <select className={sel} value={bulkHouse} onChange={(e) => setBulkHouse(e.target.value)}>
                <option value="">-- House --</option>
                <option value="__none">No house</option>
                {houses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <button onClick={applyToAll} className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white text-gray-700">Apply</button>
          </div>
        )}
      </div>

      {houses.length === 0 && (
        <p className="text-sm text-amber-600">No active house found. Add houses in Masters → House Master first.</p>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : rows.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-700/50">
              <tr>
                <th className="px-3 py-2 text-left">#</th>
                <th className="px-3 py-2 text-left">Student</th>
                <th className="px-3 py-2 text-left">Adm. No.</th>
                <th className="px-3 py-2 text-left">House</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="px-3 py-2">{i + 1}</td>
                  <td className="px-3 py-2 font-medium">{r.name}</td>
                  <td className="px-3 py-2">{r.admissionNo}</td>
                  <td className="px-3 py-2">
                    <select className={sel} value={r.houseId} onChange={(e) => setHouse(r.id, e.target.value)}>
                      <option value="">No house</option>
                      {houses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : sectionId ? (
        <p className="text-sm text-gray-500">No students in this section.</p>
      ) : null}

      {rows.length > 0 && (
        <button
          onClick={save}
          disabled={saving}
          className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Houses"}
        </button>
      )}
    </div>
  );
}
