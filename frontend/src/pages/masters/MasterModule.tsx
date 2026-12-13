// MASTER MODULE - Dashboard Style Grid Navigation (FULLY RESPONSIVE)
// Flat Categories -> Child Grid Layout -> Data Matrix
// ═══════════════════════════════════════════════════════════════════

import { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { getFullUrl } from "../../utils/url";
import {
  Building2, GraduationCap, Users, UserCog, IndianRupee,
  ClipboardList, CalendarCheck, BookOpen, BedDouble, Bus,
  Package, Briefcase, MessageSquare, Award, Shield,
  FileCheck, CalendarHeart, UserRound, Brain, Settings,
  Search, Plus, Download, Upload, RefreshCw, Filter, Database, ArrowLeft, Grid, ChevronRight, X, History
} from "lucide-react";
import MasterTable from "./MasterTable";
import MasterForm from "./MasterForm";
import AssignHousePage from "../students/AssignHousePage";
import BulkAddForm from "./BulkAddForm";

const RECENT_COLORS = [
  { iconBg: "bg-blue-500", lightBg: "bg-blue-50 dark:bg-blue-950/50" },
  { iconBg: "bg-emerald-500", lightBg: "bg-emerald-50 dark:bg-emerald-950/50" },
  { iconBg: "bg-teal-500", lightBg: "bg-teal-950/50" },
  { iconBg: "bg-rose-500", lightBg: "bg-rose-50 dark:bg-rose-950/50" },
  { iconBg: "bg-indigo-500", lightBg: "bg-indigo-950/50" },
  { iconBg: "bg-purple-500", lightBg: "bg-purple-950/50" },
  { iconBg: "bg-amber-500", lightBg: "bg-amber-50 dark:bg-amber-950/50" },
  { iconBg: "bg-cyan-500", lightBg: "bg-cyan-50 dark:bg-cyan-950/50" },
  { iconBg: "bg-orange-500", lightBg: "bg-orange-50 dark:bg-orange-950/50" },
  { iconBg: "bg-sky-500", lightBg: "bg-sky-50 dark:bg-sky-950/50" },
  { iconBg: "bg-red-500", lightBg: "bg-red-50 dark:bg-red-950/50" },
  { iconBg: "bg-green-500", lightBg: "bg-green-950/50" },
  { iconBg: "bg-violet-500", lightBg: "bg-violet-50 dark:bg-violet-950/50" },
  { iconBg: "bg-fuchsia-500", lightBg: "bg-fuchsia-50 dark:bg-fuchsia-950/50" },
  { iconBg: "bg-lime-500", lightBg: "bg-lime-50 dark:bg-lime-950/50" },
  { iconBg: "bg-pink-500", lightBg: "bg-pink-50 dark:bg-pink-950/50" },
];

// Category card look (same idea as Attendance Reports cards)
const CARD_THEMES = [
  { head: "bg-blue-50 dark:bg-blue-500/10", border: "border-blue-200 dark:border-blue-500/30", icon: "text-blue-600 dark:text-blue-400", chip: "bg-blue-100 dark:bg-blue-500/15", badge: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300" },
  { head: "bg-emerald-50 dark:bg-emerald-500/10", border: "border-emerald-200 dark:border-emerald-500/30", icon: "text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-100 dark:bg-emerald-500/15", badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" },
  { head: "bg-teal-50 dark:bg-teal-500/10", border: "border-teal-200 dark:border-teal-500/30", icon: "text-teal-600 dark:text-teal-400", chip: "bg-teal-100 dark:bg-teal-500/15", badge: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300" },
  { head: "bg-rose-50 dark:bg-rose-500/10", border: "border-rose-200 dark:border-rose-500/30", icon: "text-rose-600 dark:text-rose-400", chip: "bg-rose-100 dark:bg-rose-500/15", badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" },
  { head: "bg-indigo-50 dark:bg-indigo-500/10", border: "border-indigo-200 dark:border-indigo-500/30", icon: "text-indigo-600 dark:text-indigo-400", chip: "bg-indigo-100 dark:bg-indigo-500/15", badge: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300" },
  { head: "bg-violet-50 dark:bg-violet-500/10", border: "border-violet-200 dark:border-violet-500/30", icon: "text-violet-600 dark:text-violet-400", chip: "bg-violet-100 dark:bg-violet-500/15", badge: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" },
  { head: "bg-amber-50 dark:bg-amber-500/10", border: "border-amber-200 dark:border-amber-500/30", icon: "text-amber-600 dark:text-amber-400", chip: "bg-amber-100 dark:bg-amber-500/15", badge: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300" },
  { head: "bg-cyan-50 dark:bg-cyan-500/10", border: "border-cyan-200 dark:border-cyan-500/30", icon: "text-cyan-600 dark:text-cyan-400", chip: "bg-cyan-100 dark:bg-cyan-500/15", badge: "bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300" },
  { head: "bg-orange-50 dark:bg-orange-500/10", border: "border-orange-200 dark:border-orange-500/30", icon: "text-orange-600 dark:text-orange-400", chip: "bg-orange-100 dark:bg-orange-500/15", badge: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300" },
  { head: "bg-pink-50 dark:bg-pink-500/10", border: "border-pink-200 dark:border-pink-500/30", icon: "text-pink-600 dark:text-pink-400", chip: "bg-pink-100 dark:bg-pink-500/15", badge: "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300" },
];
const RECENT_KEY = "masters:recent:v1";
const readRecent = (): { key: string; label: string; cat: string }[] => { try { const r = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(r) ? r : []; } catch { return []; } };

const CATEGORY_ICONS: Record<string, any> = {
  Building2, GraduationCap, Users, UserCog, IndianRupee,
  ClipboardList, CalendarCheck, BookOpen, BedDouble, Bus,
  Package, Briefcase, MessageSquare, Award, Shield,
  FileCheck, CalendarHeart, UserRound, Brain, Settings,
};

function getCategoryIcon(iconName: string, size = 22, colorClass = "text-white") {
  const Icon = CATEGORY_ICONS[iconName];
  return Icon ? <Icon size={size} className={colorClass} /> : <Database size={size} className={colorClass} />;
}

interface MasterModel { key: string; label: string; icon?: string; description?: string; }
interface MasterCategory { id: string; label: string; icon: string; description: string; modelCount: number; models: MasterModel[]; }
interface FieldConfig { name: string; label: string; type: string; required?: boolean; options?: { label: string; value: string }[]; lookupUrl?: string; lookupLabelField?: string; lookupValueField?: string; }
interface PaginationInfo { page: number; limit: number; total: number; totalPages: number; hasNext: boolean; hasPrev: boolean; }

function getEffectiveFields(modelKey: string, configuredFields: FieldConfig[]): FieldConfig[] {
  const libraryFallbacks: Record<string, FieldConfig[]> = {
    "language-master": [
      { name: "name", label: "Language", type: "text", required: true },
      { name: "code", label: "Code", type: "text", placeholder: "en, hi, mr" },
    ],
    "rack-master": [
      { name: "name", label: "Rack Name/Number", type: "text", required: true },
      { name: "location", label: "Location", type: "text", required: true },
      { name: "capacity", label: "Capacity (books)", type: "number", required: true },
    ],
    "shelf-master": [
      { name: "name", label: "Shelf Name", type: "text", required: true },
      { name: "rackId", label: "Rack No.", type: "lookup", required: true, lookupUrl: "/api/masters/rack-master/dropdown", lookupLabelField: "name", lookupValueField: "id" },
      { name: "level", label: "Level Number", type: "number", required: true },
    ],
  };

  if (libraryFallbacks[modelKey]) {
    const fallback = libraryFallbacks[modelKey];
    return fallback.map((fallbackField) => {
      const configured = configuredFields.find((field) => field.name === fallbackField.name);
      return configured ? { ...fallbackField, ...configured, ...(fallbackField.type === "lookup" ? fallbackField : {}) } : fallbackField;
    });
  }

  if (modelKey === "school-master") return configuredFields.filter((field) => field.name === "name" || field.name === "code");
  if (modelKey === "timetable-slot-master") {
    const timetableFields: FieldConfig[] = [
      { name: "dayOfWeek", label: "Day", type: "select", required: true, options: [
        { label: "Monday", value: "1" }, { label: "Tuesday", value: "2" }, { label: "Wednesday", value: "3" },
        { label: "Thursday", value: "4" }, { label: "Friday", value: "5" }, { label: "Saturday", value: "6" }, { label: "Sunday", value: "0" },
      ] },
      { name: "periodId", label: "Period", type: "lookup", lookupUrl: "/api/masters/period-master/dropdown", lookupLabelField: "name", lookupValueField: "id", required: true },
      { name: "classId", label: "Class", type: "lookup", lookupUrl: "/api/class", lookupLabelField: "name", lookupValueField: "id", required: true },
      { name: "sectionId", label: "Section", type: "lookup", lookupUrl: "/api/section", lookupLabelField: "name", lookupValueField: "id" },
      { name: "subjectId", label: "Subject", type: "lookup", lookupUrl: "/api/subject", lookupLabelField: "name", lookupValueField: "id" },
      { name: "teacherId", label: "Teacher", type: "lookup", lookupUrl: "/api/teacher", lookupLabelField: "name", lookupValueField: "id" },
      { name: "roomId", label: "Room", type: "lookup", lookupUrl: "/api/room", lookupLabelField: "name", lookupValueField: "id" },
    ];
    return timetableFields.map((fallback) => {
      const configured = configuredFields.find((field) => field.name === fallback.name);
      return configured ? { ...configured, ...fallback } : fallback;
    });
  }
  return configuredFields;
}

function getEntryId(entry: any): string | null {
  const id = entry?.id ?? entry?._id;
  return id === undefined || id === null || id === "" ? null : String(id);
}

export default function MasterModule() {
  const navigate = useNavigate();
  // URL = /masters, /masters/:category or /masters/:category/:model → refresh / browser Back keep the place
  const { category: catParam, model: modelParam } = useParams();
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState(readRecent);
  const [categories, setCategories] = useState<MasterCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<MasterCategory | null>(null);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [selectedModelLabel, setSelectedModelLabel] = useState<string>("");
  const [currentView, setCurrentView] = useState<"categories" | "child_grid" | "table_view">("categories");
  const [entries, setEntries] = useState<any[]>([]);
  const [fields, setFields] = useState<FieldConfig[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({ page: 1, limit: 25, total: 0, totalPages: 0, hasNext: false, hasPrev: false });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [yearFilter, setYearFilter] = useState("");
  const [yearOptions, setYearOptions] = useState<{ id: string; name: string }[]>([]);
  const [classFilter, setClassFilter] = useState("");
  const [classOptions, setClassOptions] = useState<{ id: string; name: string }[]>([]);
  const [showBulkForm, setShowBulkForm] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<any>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const fetchCategories = async () => { try { const res = await axios.get(getFullUrl("/api/masters/categories")); if (res.data.success) setCategories(res.data.data); } catch (err) { console.error("Failed to load master categories:", err); } };
  useEffect(() => { fetchCategories(); }, []);

  useEffect(() => {
    axios.get(getFullUrl(`/api/academic`))
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setYearOptions(Array.isArray(list) ? list.map((y: any) => ({ id: y.id, name: y.name })) : []);
      })
      .catch(() => setYearOptions([]));
  }, []);

  useEffect(() => {
    axios.get(getFullUrl(`/api/class`))
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setClassOptions(Array.isArray(list) ? list.map((c: any) => ({ id: c.id, name: c.name })) : []);
      })
      .catch(() => setClassOptions([]));
  }, []);

  const fetchEntries = useCallback(async (modelKey: string, page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: page.toString(), limit: "25", search, showInactive: showInactive.toString(), ...(yearFilter && { academicYearId: yearFilter }), ...(classFilter && { classId: classFilter }) });
      const res = await axios.get(getFullUrl(`/api/masters/${modelKey}?${params}`));
      if (res.data.success) {
        setEntries(res.data.data);
        setPagination(res.data.pagination);
        setFields(getEffectiveFields(modelKey, res.data.config?.fields || []));
      }
    } catch (err) { console.error("Failed to load entries:", err); } finally { setLoading(false); }
  }, [search, showInactive, yearFilter, classFilter]);

  useEffect(() => { if (selectedModel) fetchEntries(selectedModel); }, [selectedModel, search, showInactive, yearFilter, classFilter, fetchEntries]);
  const openModelState = (category: MasterCategory, model: MasterModel) => { setSelectedCategory(category); setFields(getEffectiveFields(model.key, [])); setSelectedModel(model.key); setSelectedModelLabel(model.label); setSearch(""); setYearFilter(""); setClassFilter(""); setPagination({ page: 1, limit: 25, total: 0, totalPages: 0, hasNext: false, hasPrev: false }); setCurrentView("table_view"); };
  // Sync view with the URL (after categories are loaded)
  useEffect(() => {
    if (!categories.length) return;
    const cat = catParam ? categories.find((c) => c.id === catParam) : null;
    const model = cat && modelParam ? cat.models.find((m) => m.key === modelParam) : null;
    if (cat && model) { if (selectedModel !== model.key) openModelState(cat, model); return; }
    if (cat && !modelParam) { setSelectedCategory(cat); setSelectedModel(null); setCurrentView("child_grid"); return; }
    setSelectedCategory(null); setSelectedModel(null); setCurrentView("categories");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, catParam, modelParam]);
  const handleCategoryClick = (category: MasterCategory) => navigate(`/masters/${category.id}`);
  const handleModelClick = (model: MasterModel, category: MasterCategory | null = selectedCategory) => {
    if (!category) return;
    const next = [{ key: model.key, label: model.label, cat: category.id }, ...readRecent().filter((r) => r.key !== model.key)].slice(0, 8);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
    setRecent(next);
    navigate(`/masters/${category.id}/${model.key}`);
  };
  const handleBackToCategories = () => navigate("/masters");
  const handleBackToChildGrid = () => navigate("/masters");
  // Search across all masters (name / description / category)
  const term = q.trim().toLowerCase();
  const visibleCats = useMemo(() => categories
    .map((c) => ({ ...c, models: !term || c.label.toLowerCase().includes(term) ? c.models : c.models.filter((m) => `${m.label} ${m.description || ""}`.toLowerCase().includes(term)) }))
    .filter((c) => c.models.length > 0), [categories, term]);
  const recentItems = recent.map((r) => { const c = categories.find((x) => x.id === r.cat); const m = c?.models.find((x) => x.key === r.key); return c && m ? { c, m } : null; }).filter(Boolean) as { c: MasterCategory; m: MasterModel }[];
  const handleCreate = () => { setEditingEntry(null); setShowForm(true); };
  const handleEdit = (entry: any) => { const id = getEntryId(entry); if (!id) { alert("This School Master record has no valid ID and cannot be edited."); return; } setEditingEntry({ ...entry, id }); setShowForm(true); };
  const handleDelete = async (id: string) => { if (!selectedModel || !window.confirm("Are you sure you want to deactivate this entry?")) return; try { await axios.delete(getFullUrl(`/api/masters/${selectedModel}/${id}`)); fetchEntries(selectedModel, pagination.page); } catch (err) { console.error("Delete failed:", err); } };
  const handleToggle = async (id: string) => { if (!selectedModel) return; try { await axios.put(getFullUrl(`/api/masters/${selectedModel}/${id}/toggle`)); fetchEntries(selectedModel, pagination.page); } catch (err) { console.error("Toggle failed:", err); } };
  const handleClone = async (id: string) => { if (!selectedModel) return; try { await axios.post(getFullUrl(`/api/masters/${selectedModel}/${id}/clone`)); fetchEntries(selectedModel, pagination.page); } catch (err) { console.error("Clone failed:", err); } };
  const handleExport = async () => { if (!selectedModel) return; try { const res = await axios.get(getFullUrl(`/api/masters/${selectedModel}/export`)); if (res.data.success) { const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${selectedModel}-export.json`; a.click(); URL.revokeObjectURL(url); } } catch (err) { console.error("Export failed:", err); } };
  const handleFormSubmit = async (data: any) => { if (!selectedModel) return; setFormLoading(true); try { if (editingEntry) { const id = getEntryId(editingEntry); if (!id) throw new Error("This record has no valid ID and cannot be updated."); await axios.put(getFullUrl(`/api/masters/${selectedModel}/${id}`), data); } else { await axios.post(getFullUrl(`/api/masters/${selectedModel}`), data); } setShowForm(false); setEditingEntry(null); fetchEntries(selectedModel, pagination.page); } catch (err: any) { alert(err.response?.data?.message || err.message || "Operation failed"); } finally { setFormLoading(false); } };
  const handleBulkSubmit = async (rows: Record<string, any>[]) => {
    if (!selectedModel) return;
    setBulkLoading(true);
    try {
      const res = await axios.post(getFullUrl(`/api/masters/${selectedModel}/bulk`), { entries: rows });
      const data = res.data?.data;
      const errorList: any[] = Array.isArray(data?.errors) ? data.errors : [];
      let message = res.data?.message || "Bulk add complete";
      if (errorList.length > 0) {
        const preview = errorList.slice(0, 5).map((e: any) => `Row ${e.row}: ${e.error}`).join("\n");
        message += `\n\n${preview}${errorList.length > 5 ? `\n...and ${errorList.length - 5} more` : ""}`;
      }
      alert(message);
      // Keep the modal open when nothing was created, so the admin can see
      // the error above and fix the form without re-typing everything.
      if ((data?.success || 0) > 0) {
        setShowBulkForm(false);
        fetchEntries(selectedModel, 1);
      }
    } catch (err: any) { alert(err.response?.data?.message || err.message || "Bulk add failed"); } finally { setBulkLoading(false); }
  };
  const bulkMultiField = fields.find((f) => f.name === "name" && f.type === "text") || fields.find((f) => f.required && f.type === "text");
  const showClassFilter = fields.some((f) => f.name === "classId");
  const showYearFilterGeneric = fields.some((f) => f.name === "academicYearId");

  return (
    <div className="h-[calc(100vh-64px)] w-full bg-gray-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-y-auto p-4 md:p-6 [scrollbar-gutter:stable]">
      {currentView === "categories" && (
        <div className="max-w-[1600px] mx-auto space-y-4 animate-fadeIn">
          {/* Header + search */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={() => navigate("/dashboard")} className="md:hidden p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 flex-shrink-0" aria-label="Back"><ArrowLeft size={18} /></button>
              <div className="min-w-0">
                <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2"><Grid className="text-indigo-500" size={24} />Master Setup</h1>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">School ki basic list yahan banti hai (class, fee head, category, route…). Kisi bhi naam par click karke usi master ko kholiye — wahan Add / Edit / Bulk Add / Export.</p>
              </div>
            </div>
            <label className="h-10 w-full md:w-80 px-3 inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex-none">
              <Search size={16} className="text-slate-400 flex-none" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Master dhoondhein… (jaise Fee Head, Route)" className="flex-1 min-w-0 bg-transparent outline-none text-[14px]" />
              {q && <button onClick={() => setQ("")} className="text-slate-400 hover:text-slate-600" aria-label="Clear"><X size={16} /></button>}
            </label>
          </div>

          {/* Recently opened */}
          {!term && recentItems.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="flex-none inline-flex items-center gap-1 text-[12px] font-semibold text-slate-500 dark:text-slate-400"><History size={14} />Haal hi me:</span>
              {recentItems.map(({ c, m }) => (
                <button key={m.key} onClick={() => handleModelClick(m, c)} className="flex-none h-8 px-3 rounded-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[13px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300">{m.label}</button>
              ))}
            </div>
          )}

          {/* Category cards — every master is clickable from inside its card */}
          {!categories.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-56 rounded-xl bg-slate-200/60 dark:bg-slate-800 animate-pulse" />)}
            </div>
          ) : !visibleCats.length ? (
            <div className="py-12 text-center text-[15px] text-slate-500 dark:text-slate-400">"{q}" naam ka koi master nahi mila</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
              {visibleCats.map((category) => {
                const idx = categories.findIndex((c) => c.id === category.id);
                const th = CARD_THEMES[idx % CARD_THEMES.length];
                return (
                  <div key={category.id} className={`rounded-xl border ${th.border} bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col`}>
                    <div className={`flex items-center justify-between gap-2 px-3 py-2.5 border-b ${th.border} ${th.head}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        {getCategoryIcon(category.icon, 18, th.icon)}
                        <h2 className="text-[15px] font-bold text-slate-900 dark:text-white truncate" title={category.description}>{category.label.replace(/ Masters?$/i, "")}</h2>
                      </div>
                      <span className={`flex-none text-[12px] font-bold min-w-[22px] h-[22px] px-1.5 rounded-full inline-flex items-center justify-center ${th.badge}`}>{category.models.length}</span>
                    </div>
                    {category.description && <p className="px-3 pt-2 text-[12px] text-slate-500 dark:text-slate-400 line-clamp-1" title={category.description}>{category.description}</p>}
                    <div className="p-1.5 space-y-0.5 max-h-[300px] overflow-y-auto">
                      {category.models.map((model) => (
                        <button key={model.key} onClick={() => handleModelClick(model, category)} title={model.description || model.label}
                          className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left hover:bg-slate-50 dark:hover:bg-slate-800 active:bg-slate-100 dark:active:bg-slate-700 group">
                          <span className={`w-8 h-8 flex-none rounded-lg flex items-center justify-center ${th.chip}`}>{getCategoryIcon(model.icon || category.icon, 15, th.icon)}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-[14px] font-semibold text-slate-800 dark:text-slate-100 truncate">{model.label}</span>
                            {model.description && <span className="block text-[12px] text-slate-500 dark:text-slate-400 truncate">{model.description}</span>}
                          </span>
                          <ChevronRight size={16} className="flex-none text-slate-300 group-hover:text-indigo-500" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {currentView === "child_grid" && selectedCategory && <div className="max-w-7xl mx-auto space-y-6 animate-fadeIn"><div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-4"><button onClick={handleBackToCategories} className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer flex items-center justify-center" title="Back to Main Menu"><ArrowLeft size={20} /></button><div><div className="flex items-center gap-2"><span>{getCategoryIcon(selectedCategory.icon, 20, "text-indigo-400")}</span><h1 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white">{selectedCategory.label}</h1></div><p className="text-xs text-slate-400 mt-0.5">Select a master target collection mapping below</p></div></div><div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-5 gap-1.5 sm:gap-3">{selectedCategory.models.map((model, idx) => <button key={model.key} onClick={() => handleModelClick(model)} className={`flex flex-col items-center gap-1 py-2 sm:py-3 px-1 sm:px-2 rounded-lg ${RECENT_COLORS[idx % RECENT_COLORS.length].lightBg} hover:scale-105 transition-all duration-200 active:scale-95 cursor-pointer`}><div className={`w-7 h-7 sm:w-9 sm:h-9 rounded-md sm:rounded-lg ${RECENT_COLORS[idx % RECENT_COLORS.length].iconBg} flex items-center justify-center`}>{getCategoryIcon(model.icon || selectedCategory.icon, 16)}</div><span className="text-[9px] sm:text-[10px] md:text-xs font-medium text-slate-600 dark:text-slate-300 truncate w-full text-center leading-tight">{model.label}</span></button>)}</div></div>}
      {currentView === "table_view" && selectedModel && <div className="max-w-7xl mx-auto animate-fadeIn">
        {(selectedModel === "level-master" || showYearFilterGeneric || showClassFilter) && (
          <div className="flex items-center gap-4 mb-3 flex-wrap">
            {(selectedModel === "level-master" || showYearFilterGeneric) && (
              <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500">Academic Year</label>
            <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white dark:bg-slate-900">
              <option value="">All years</option>
              {yearOptions.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
              </div>
            )}
            {showClassFilter && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-500">Class</label>
                <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white dark:bg-slate-900">
                  <option value="">All classes</option>
                  {classOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <button onClick={handleBackToChildGrid} className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-500 dark:text-slate-400"><ArrowLeft size={20} /></button>
            <div>
              <h1 className="text-lg md:text-xl font-bold">{selectedModelLabel}</h1>
              <p className="text-xs text-slate-400">{selectedCategory ? `${selectedCategory.label} › ` : ""}Add / Edit / Bulk Add / Export</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleCreate} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700"><Plus size={18} />Add</button>
            {bulkMultiField && <button onClick={() => setShowBulkForm(true)} className="flex items-center gap-2 px-4 py-2 border border-indigo-200 text-indigo-700 rounded-xl hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"><Upload size={18} />Bulk Add</button>}
            <button onClick={handleExport} className="hidden sm:flex items-center gap-2 px-4 py-2 border rounded-xl"><Download size={18} />Export</button>
          </div>
        </div>
        <MasterTable entries={entries} fields={fields} loading={loading} search={search} onSearch={setSearch} showInactive={showInactive} onShowInactive={setShowInactive} pagination={pagination} onPageChange={(page) => fetchEntries(selectedModel, page)} onEdit={handleEdit} onDelete={handleDelete} onToggle={handleToggle} onClone={handleClone} />
        {selectedModel === "house-master" && (
          <div className="mt-6 p-4 border border-slate-200 dark:border-slate-800 rounded-xl">
            <AssignHousePage embedded />
          </div>
        )}
      </div>}
      {showForm && selectedModel && <MasterForm modelKey={selectedModel} fields={fields} initialData={editingEntry} onSubmit={handleFormSubmit} onClose={() => { setShowForm(false); setEditingEntry(null); }} loading={formLoading} title={`${editingEntry ? "Edit" : "Add"} ${selectedModelLabel}`} />}
      {showBulkForm && selectedModel && <BulkAddForm fields={fields} onSubmit={handleBulkSubmit} onClose={() => setShowBulkForm(false)} loading={bulkLoading} title={`Bulk Add ${selectedModelLabel}`} />}
    </div>
  );
}
