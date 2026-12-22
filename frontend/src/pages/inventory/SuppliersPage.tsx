import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2, X, Search, Printer, Download } from "lucide-react";
import { escapeHtml, exportRowsToExcel, printFinanceDocument, safeApiError } from "../finance/financeFormat";

interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  address: string | null;
  gstNumber: string | null;
  panNumber: string | null;
  isActive: boolean;
}

const emptyForm = { name: "", contactPerson: "", phone: "", email: "", address: "", gstNumber: "", panNumber: "" };

const SuppliersPage: React.FC = () => {
  const [rows, setRows] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = async (q = search) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/inventory/suppliers", { params: q.trim() ? { search: q.trim() } : undefined });
      setRows(res.data.data || []);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load suppliers"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      if (editingId) {
        await axios.put(`/api/inventory/suppliers/${editingId}`, form);
        toast.success("Supplier updated");
      } else {
        await axios.post("/api/inventory/suppliers", form);
        toast.success("Supplier added");
      }
      setOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      load();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to save supplier"));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (s: Supplier) => {
    setEditingId(s.id);
    setForm({ name: s.name, contactPerson: s.contactPerson, phone: s.phone, email: s.email || "", address: s.address || "", gstNumber: s.gstNumber || "", panNumber: s.panNumber || "" });
    setOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this supplier?")) return;
    try {
      await axios.delete(`/api/inventory/suppliers/${id}`);
      toast.success("Deleted");
      load();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to delete"));
    }
  };

  const handlePrint = async () => {
    const esc = escapeHtml;
    const html = `<table><thead><tr><th>Supplier</th><th>Contact Person</th><th>Phone</th><th>Email</th><th>GST No</th><th>PAN</th></tr></thead>
      <tbody>${rows.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.contactPerson)}</td><td>${esc(s.phone)}</td><td>${esc(s.email || "—")}</td><td>${esc(s.gstNumber || "—")}</td><td>${esc(s.panNumber || "—")}</td></tr>`).join("")}</tbody></table>`;
    await printFinanceDocument("Inventory Suppliers Directory", html, { orientation: "landscape" });
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Suppliers & Vendors</h1>
          <p className="text-sm text-slate-500">Vendor master with GST & PAN details for stock and asset procurement.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => exportRowsToExcel(rows.map((r) => ({ Name: r.name, Contact: r.contactPerson, Phone: r.phone, Email: r.email || "", Address: r.address || "", GST: r.gstNumber || "", PAN: r.panNumber || "" })), "suppliers.xlsx", "Suppliers")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-medium"><Download size={15} /> Excel</button>
          <button onClick={handlePrint} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium"><Printer size={15} /> Print</button>
          <button onClick={() => { setEditingId(null); setForm(emptyForm); setOpen(true); }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold"><Plus size={16} /> Add Supplier</button>
        </div>
      </div>

      <div className="flex gap-2 max-w-md">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load(search)} placeholder="Search vendor, phone, GST…" className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm bg-white" />
        </div>
        <button onClick={() => load(search)} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium">Search</button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3">Vendor Name</th>
              <th className="text-left px-4 py-3">Contact Person</th>
              <th className="text-left px-4 py-3">Phone / Email</th>
              <th className="text-left px-4 py-3">GST / PAN</th>
              <th className="text-left px-4 py-3">Address</th>
              <th className="text-right px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="text-center py-8 text-slate-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-8 text-slate-400">No suppliers added yet.</td></tr>
            ) : (
              rows.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                  <td className="px-4 py-3 text-slate-700">{s.contactPerson}</td>
                  <td className="px-4 py-3"><div>{s.phone}</div>{s.email && <div className="text-xs text-slate-400">{s.email}</div>}</td>
                  <td className="px-4 py-3 font-mono text-xs"><div>{s.gstNumber || "—"}</div>{s.panNumber && <div className="text-slate-400">{s.panNumber}</div>}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{s.address || "—"}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button onClick={() => handleEdit(s)} className="text-indigo-600 hover:text-indigo-800"><Pencil size={15} /></button>
                    <button onClick={() => handleDelete(s.id)} className="text-rose-500 hover:text-rose-700"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">{editingId ? "Edit Supplier" : "Add Supplier"}</h2>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Vendor / Company Name *" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} placeholder="Contact Person *" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <div className="grid grid-cols-2 gap-3">
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone *" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })} placeholder="GST Number" className="border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono" />
                <input value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })} placeholder="PAN Number" className="border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono" />
              </div>
              <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" rows={2} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-slate-900 text-white font-semibold disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuppliersPage;
