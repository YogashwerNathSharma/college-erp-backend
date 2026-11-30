import { useEffect, useState } from "react";
import { X, Loader2, ListPlus } from "lucide-react";
import axios from "axios";
import { getFullUrl } from "../../utils/url";

interface SelectOption { label: string; value: string; }
interface FieldConfig {
  name: string; label: string; type: string; required?: boolean;
  options?: SelectOption[]; lookupUrl?: string; lookupLabelField?: string; lookupValueField?: string;
}
interface BulkAddFormProps {
  fields: FieldConfig[];
  onSubmit: (rows: Record<string, any>[]) => Promise<void>;
  onClose: () => void;
  loading: boolean;
  title: string;
}

function extractArray(payload: any): any[] {
  const candidates = [payload?.data?.data, payload?.data?.items, payload?.data?.results, payload?.data?.options, payload?.data, payload?.items, payload?.results, payload?.options, payload];
  return candidates.find(Array.isArray) || [];
}

function normalizeOptions(payload: any, field: FieldConfig): SelectOption[] {
  const labelField = field.lookupLabelField || "name";
  const valueField = field.lookupValueField || "id";
  return extractArray(payload).map((item: any) => {
    if (item == null) return null;
    const value = item?.[valueField] ?? item?.id ?? item?._id;
    const label = item?.[labelField] ?? item?.name ?? item?.title ?? value;
    return value == null || value === "" ? null : { label: String(label ?? value), value: String(value) };
  }).filter(Boolean) as SelectOption[];
}

// One of the text fields becomes the "multi-line" field — one row created per
// non-empty line. Prefer a field literally named "name"; otherwise the first
// required plain-text field.
function pickMultiField(fields: FieldConfig[]): FieldConfig | null {
  const byName = fields.find((f) => f.name === "name" && f.type === "text");
  if (byName) return byName;
  return fields.find((f) => f.required && f.type === "text") || null;
}

export default function BulkAddForm({ fields, onSubmit, onClose, loading, title }: BulkAddFormProps) {
  const multiField = pickMultiField(fields);
  const commonFields = fields.filter((f) => f.name !== multiField?.name);

  const [lines, setLines] = useState("");
  const [common, setCommon] = useState<Record<string, any>>({});
  const [lookupOptions, setLookupOptions] = useState<Record<string, SelectOption[]>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = localStorage.getItem("token");
      const results: Record<string, SelectOption[]> = {};
      await Promise.all(
        commonFields
          .filter((f) => f.type === "lookup" && f.lookupUrl)
          .map(async (f) => {
            try {
              const res = await axios.get(getFullUrl(f.lookupUrl!), {
                headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                params: { limit: 500 },
              });
              results[f.name] = normalizeOptions(res.data, f);
            } catch {
              results[f.name] = [];
            }
          })
      );
      if (active) setLookupOptions(results);
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCommonChange = (name: string, value: any) => setCommon((prev) => ({ ...prev, [name]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const missingCommon = commonFields.filter((f) => f.required && !common[f.name]);
    if (missingCommon.length > 0) {
      setError(`Please set: ${missingCommon.map((f) => f.label).join(", ")}`);
      return;
    }

    const rowValues = lines.split("\n").map((l) => l.trim()).filter(Boolean);
    if (rowValues.length === 0) {
      setError(multiField ? `Enter at least one ${multiField.label}, one per line` : "Enter at least one row");
      return;
    }

    const rows = rowValues.map((value) => ({
      ...common,
      ...(multiField ? { [multiField.name]: value } : {}),
    }));
    await onSubmit(rows);
  };

  const renderCommonField = (field: FieldConfig) => {
    const value = common[field.name] ?? "";
    const cls = "w-full px-3 py-2.5 border rounded-lg text-sm border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-800 dark:text-gray-200";
    if (field.type === "lookup") {
      const options = lookupOptions[field.name] || [];
      return (
        <select value={value} onChange={(e) => handleCommonChange(field.name, e.target.value)} className={cls}>
          <option value="">Select {field.label}</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    if (field.type === "select") {
      return (
        <select value={value} onChange={(e) => handleCommonChange(field.name, e.target.value)} className={cls}>
          <option value="">Select {field.label}</option>
          {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    if (field.type === "number") {
      return <input type="number" value={value} onChange={(e) => handleCommonChange(field.name, e.target.value)} className={cls} />;
    }
    if (field.type === "boolean") {
      return <input type="checkbox" checked={Boolean(value)} onChange={(e) => handleCommonChange(field.name, e.target.checked)} className="w-4 h-4" />;
    }
    return <input type="text" value={value} onChange={(e) => handleCommonChange(field.name, e.target.value)} className={cls} />;
  };

  const lineCount = lines.split("\n").map((l) => l.trim()).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-semibold flex items-center gap-2"><ListPlus size={20} className="text-indigo-500" />{title}</h2>
          <button onClick={onClose} className="p-2"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="overflow-y-auto max-h-[calc(90vh-130px)]">
          <div className="p-6 space-y-4">
            <p className="text-xs text-gray-500">
              Set the shared fields once below, then list each {multiField?.label || "entry"} on its own line — every line becomes a separate record.
            </p>
            {commonFields.map((field) => (
              <div key={field.name}>
                <label className="block text-sm font-medium mb-1.5">
                  {field.label} {field.required && <span className="text-red-500">*</span>}
                </label>
                {renderCommonField(field)}
              </div>
            ))}
            {multiField && (
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  {multiField.label} (one per line) <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={lines}
                  onChange={(e) => setLines(e.target.value)}
                  rows={8}
                  placeholder={`e.g.\nDiscipline\nPunctuality\nTeam Work`}
                  className="w-full px-3 py-2.5 border rounded-lg text-sm border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-800 dark:text-gray-200 font-mono"
                />
                <p className="text-xs text-gray-400 mt-1">{lineCount} row{lineCount === 1 ? "" : "s"} will be created.</p>
              </div>
            )}
            {error && <p className="text-xs text-red-500">{error}</p>}
          </div>
          <div className="flex justify-end gap-3 px-6 py-4 border-t">
            <button type="button" onClick={onClose} className="px-5 py-2.5 border rounded-xl">Cancel</button>
            <button type="submit" disabled={loading} className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl flex items-center gap-2">
              {loading ? <Loader2 size={18} className="animate-spin" /> : <ListPlus size={18} />}
              {loading ? "Adding..." : `Add ${lineCount || ""} ${multiField?.label || "Entries"}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
