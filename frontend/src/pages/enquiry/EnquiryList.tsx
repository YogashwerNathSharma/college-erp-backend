import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

import { getFullUrl } from "../../utils/url";
import { useUrlFilters } from "../../hooks/useUrlFilters";

//////////////////////////////////////////////////////
// 📋 ADMISSION ENQUIRY — LIST PAGE
// Same conventions as pages/admission/AdmissionList.tsx (axios + getFullUrl,
// useUrlFilters for the status filter, Tailwind table/badge styling).
//////////////////////////////////////////////////////

interface Enquiry {
  id: string;
  childName: string;
  parentName: string;
  parentPhone: string;
  source: string;
  status: "NEW" | "CONTACTED" | "FOLLOW_UP" | "VISIT_SCHEDULED" | "ADMITTED" | "LOST";
  nextFollowUpAt: string | null;
  interestedClass?: { name: string } | null;
  createdAt: string;
}

interface Stats {
  counts: Record<string, number>;
  total: number;
  conversionRate: number | null;
}

const STATUS_COLORS: Record<string, string> = {
  NEW: "bg-blue-100 text-blue-700",
  CONTACTED: "bg-amber-100 text-amber-700",
  FOLLOW_UP: "bg-amber-100 text-amber-700",
  VISIT_SCHEDULED: "bg-purple-100 text-purple-700",
  ADMITTED: "bg-green-100 text-green-700",
  LOST: "bg-red-100 text-red-700",
};

export default function EnquiryList() {
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [urlFilters, setUrlFilter] = useUrlFilters({ status: "", q: "" });
  const statusFilter = urlFilters.status;
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        axios.get(getFullUrl("/api/enquiry"), { params: { status: statusFilter, q: urlFilters.q || undefined } }),
        axios.get(getFullUrl("/api/enquiry/stats")),
      ]);
      setRows(listRes.data?.data || []);
      setStats(statsRes.data?.data || null);
    } catch (error) {
      console.error("Error fetching enquiries:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Admission Enquiries</h1>
        <button
          onClick={() => setShowNew(true)}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition"
        >
          + New Enquiry
        </button>
      </div>

      {/* Funnel stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Total Enquiries" value={stats.total} />
          <StatCard label="In Progress" value={(stats.counts.NEW || 0) + (stats.counts.CONTACTED || 0) + (stats.counts.FOLLOW_UP || 0) + (stats.counts.VISIT_SCHEDULED || 0)} />
          <StatCard label="Admitted" value={stats.counts.ADMITTED || 0} accent="text-green-600" />
          <StatCard
            label="Conversion Rate"
            value={stats.conversionRate === null ? "—" : `${stats.conversionRate}%`}
            accent="text-indigo-600"
          />
        </div>
      )}

      <div className="flex gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setUrlFilter("status", e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        >
          <option value="">All Status</option>
          <option value="NEW">New</option>
          <option value="CONTACTED">Contacted</option>
          <option value="FOLLOW_UP">Follow-up</option>
          <option value="VISIT_SCHEDULED">Visit Scheduled</option>
          <option value="ADMITTED">Admitted</option>
          <option value="LOST">Lost</option>
        </select>
        <input
          value={urlFilters.q}
          onChange={(e) => setUrlFilter("q", e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load()}
          placeholder="Search child / parent / phone…"
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm flex-1 max-w-xs"
        />
      </div>

      <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Child</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Parent / Phone</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Interested Class</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Source</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Next Follow-up</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr><td colSpan={7} className="px-6 py-12 text-center"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-indigo-600 mx-auto"></div></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="px-6 py-12 text-center text-gray-500">No enquiries yet</td></tr>
            ) : rows.map((row) => (
              <tr key={row.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 text-sm font-medium">{row.childName}</td>
                <td className="px-6 py-4">
                  <p className="text-sm">{row.parentName}</p>
                  <p className="text-xs text-gray-500">{row.parentPhone}</p>
                </td>
                <td className="px-6 py-4 text-sm text-center">{row.interestedClass?.name || "—"}</td>
                <td className="px-6 py-4 text-sm text-center text-gray-500">{row.source.replace("_", " ")}</td>
                <td className="px-6 py-4 text-sm text-center text-gray-500">
                  {row.nextFollowUpAt ? new Date(row.nextFollowUpAt).toLocaleDateString() : "—"}
                </td>
                <td className="px-6 py-4 text-center">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[row.status]}`}>{row.status.replace("_", " ")}</span>
                </td>
                <td className="px-6 py-4 text-center">
                  <button onClick={() => navigate(`/enquiry/${row.id}`)} className="text-indigo-600 hover:text-indigo-800 text-sm">View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showNew && <NewEnquiryModal onClose={() => setShowNew(false)} onCreated={() => { setShowNew(false); load(); }} />}
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${accent || "text-gray-800"}`}>{value}</p>
    </div>
  );
}

function NewEnquiryModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [classes, setClasses] = useState<any[]>([]);
  const [academicYears, setAcademicYears] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    childName: "", childDob: "", parentName: "", parentPhone: "", parentEmail: "",
    interestedClassId: "", academicYearId: "", source: "WALK_IN", notes: "",
  });

  useEffect(() => {
    axios.get(getFullUrl("/api/class")).then((res) => setClasses(res.data?.data || res.data || [])).catch(() => {});
    axios.get(getFullUrl("/api/academic")).then((res) => {
      const years = res.data?.data || res.data || [];
      setAcademicYears(years);
      const active = years.find((y: any) => y.isCurrent || y.isActive);
      if (active) setForm((prev) => ({ ...prev, academicYearId: active.id }));
    }).catch(() => {});
  }, []);

  const submit = async () => {
    if (!form.childName || !form.parentName || !form.parentPhone || !form.academicYearId) {
      alert("Please fill Child Name, Parent Name, Parent Phone and Academic Year");
      return;
    }
    setSaving(true);
    try {
      await axios.post(getFullUrl("/api/enquiry"), form);
      onCreated();
    } catch (error: any) {
      alert(error?.response?.data?.message || "Could not save enquiry");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <h2 className="text-lg font-semibold text-gray-800">New Enquiry</h2>

        <Field label="Child Name *">
          <input className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.childName} onChange={(e) => setForm({ ...form, childName: e.target.value })} />
        </Field>
        <Field label="Child DOB">
          <input type="date" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.childDob} onChange={(e) => setForm({ ...form, childDob: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Parent Name *">
            <input className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.target.value })} />
          </Field>
          <Field label="Parent Phone *">
            <input className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.parentPhone} onChange={(e) => setForm({ ...form, parentPhone: e.target.value })} />
          </Field>
        </div>
        <Field label="Parent Email">
          <input className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.parentEmail} onChange={(e) => setForm({ ...form, parentEmail: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Interested Class">
            <select className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.interestedClassId} onChange={(e) => setForm({ ...form, interestedClassId: e.target.value })}>
              <option value="">— Select —</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Academic Year *">
            <select className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.academicYearId} onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}>
              <option value="">— Select —</option>
              {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Source">
          <select className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
            <option value="WALK_IN">Walk-in</option>
            <option value="PHONE">Phone</option>
            <option value="WEBSITE">Website</option>
            <option value="REFERRAL">Referral</option>
            <option value="SOCIAL_MEDIA">Social Media</option>
            <option value="ADVERTISEMENT">Advertisement</option>
            <option value="OTHER">Other</option>
          </select>
        </Field>
        <Field label="Notes">
          <textarea className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
          <button onClick={submit} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm disabled:opacity-50">
            {saving ? "Saving…" : "Save Enquiry"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-gray-600">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
