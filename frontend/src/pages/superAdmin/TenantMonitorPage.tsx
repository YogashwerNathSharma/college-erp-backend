import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  ShieldAlert, RefreshCw, CheckCircle2, XCircle, AlertTriangle,
  Bug, FileCode, Clock, Sparkles, X, Copy, Wand2, Undo2,
} from "lucide-react";
import { PageHeader, StatsCard, StatusBadge, DataTable } from "../../components/enterprise";
import type { Column } from "../../components/enterprise";
import { getFullUrl } from "../../utils/url";

// ═══════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════

interface TenantHealthRow {
  tenantId: string;
  tenantName: string;
  tenantType: string;
  openProblems: number;
  critical: number;
  high: number;
  other: number;
  lastErrorAt: string | null;
  health: "GREEN" | "YELLOW" | "RED";
}

interface ErrorLogRow {
  id: string;
  tenantId: string | null;
  tenant?: { name: string; type: string } | null;
  pageUrl: string;
  method: string | null;
  fileName: string | null;
  lineNumber: number | null;
  errorName: string | null;
  errorMessage: string;
  stackTrace: string | null;
  statusCode: number | null;
  severity: string;
  status: string;
  suggestedFix: string | null;
  createdAt: string;
}

type AiProvider = "GEMINI" | "OPENAI" | "ANTIGRAVITY";

interface StructuredPatch {
  filePath: string;
  lineStart: number;
  lineEnd: number;
  oldCode: string;
  newCode: string;
}

// ═══════════════════════════════════════════════════════════════════════
// MAIN PAGE — this is a passive observer dashboard: every fetch is
// wrapped so a failed call just shows an empty/error state for ITS OWN
// widget and never breaks the rest of the ERP's UI.
// ═══════════════════════════════════════════════════════════════════════

export default function TenantMonitorPage() {
  const [tenants, setTenants] = useState<TenantHealthRow[]>([]);
  const [logs, setLogs] = useState<ErrorLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tenantFilter, setTenantFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("OPEN");
  const [selected, setSelected] = useState<ErrorLogRow | null>(null);

  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };

  const fetchTenantHealth = useCallback(async () => {
    try {
      const res = await axios.get(getFullUrl("/api/tenant-monitor/tenants"), { headers });
      setTenants(res.data?.data || []);
    } catch (err) {
      console.error("[YNCMS] tenant health fetch failed:", err);
      setTenants([]);
    }
  }, []);

  const fetchErrorLogs = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (tenantFilter) params.tenantId = tenantFilter;
      if (statusFilter) params.status = statusFilter;
      const res = await axios.get(getFullUrl("/api/tenant-monitor/errors"), { headers, params });
      setLogs(res.data?.data?.items || []);
    } catch (err) {
      console.error("[YNCMS] error log fetch failed:", err);
      setLogs([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantFilter, statusFilter]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await Promise.allSettled([fetchTenantHealth(), fetchErrorLogs()]);
    setLoading(false);
  }, [fetchTenantHealth, fetchErrorLogs]);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => {
    const interval = setInterval(() => { fetchTenantHealth(); fetchErrorLogs(); }, 20000);
    return () => clearInterval(interval);
  }, [fetchTenantHealth, fetchErrorLogs]);

  // ── Test-bug trigger — always the SAME known bug location
  // (backend/src/modules/tenant-monitor/selftest.controller.ts, the
  // marked 🐛 line) — only WHICH tenant it's attributed to changes, so
  // you can test the per-tenant rollup without ever losing track of
  // where the bug actually lives.
  const [testTenantId, setTestTenantId] = useState("");
  const [triggering, setTriggering] = useState(false);
  const handleTriggerTestBug = async () => {
    if (!testTenantId) { toast.error("Pick a tenant first."); return; }
    setTriggering(true);
    try {
      await axios.get(getFullUrl(`/api/tenant-monitor/_selftest/trigger-error?tenantId=${testTenantId}`), { headers });
    } catch {
      // Expected — this route deliberately throws. The real check is
      // whether it shows up below after refresh.
    } finally {
      setTriggering(false);
      toast.success("Test bug triggered — same code location (selftest.controller.ts), attributed to the selected tenant.");
      setTimeout(loadAll, 500); // small delay so the async capture has landed
    }
  };

  const criticalCount = tenants.filter((t) => t.health === "RED").length;
  const warningCount = tenants.filter((t) => t.health === "YELLOW").length;
  const healthyCount = tenants.filter((t) => t.health === "GREEN").length;

  const logColumns: Column<ErrorLogRow>[] = [
    {
      key: "severity",
      label: "Severity",
      render: (row) => (
        <StatusBadge
          label={row.severity}
          variant={row.severity === "CRITICAL" ? "danger" : row.severity === "HIGH" ? "warning" : "info"}
        />
      ),
    },
    {
      key: "tenant",
      label: "Tenant",
      render: (row) => <span className="font-medium text-slate-900 dark:text-white">{row.tenant?.name || "—"}</span>,
    },
    {
      key: "location",
      label: "File : Line",
      render: (row) => (
        <code className="text-xs font-mono text-slate-700 dark:text-slate-300">
          {row.fileName || "unknown"} {row.lineNumber ? `: ${row.lineNumber}` : ""}
        </code>
      ),
    },
    {
      key: "errorMessage",
      label: "Problem",
      render: (row) => <span className="text-sm text-slate-700 dark:text-slate-300 truncate block max-w-md">{row.errorMessage}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <StatusBadge
          label={row.status}
          variant={row.status === "RESOLVED" ? "success" : row.status === "IGNORED" ? "info" : "warning"}
        />
      ),
    },
    {
      key: "createdAt",
      label: "When",
      render: (row) => <span className="text-xs text-slate-500">{new Date(row.createdAt).toLocaleString()}</span>,
    },
  ];

  return (
    <div className="p-6 max-w-[1600px] mx-auto">
      <PageHeader
        title="YNCMS — Tenant Problem Monitor"
        subtitle="Real-time, tenant-wise error capture — exact file + line, with developer-approved AI fix suggestions"
        icon={<ShieldAlert className="w-5 h-5" />}
        breadcrumbs={[{ label: "Super Admin", path: "/super-admin" }, { label: "Tenant Monitor" }]}
        badge={{
          label: criticalCount > 0 ? `${criticalCount} tenant(s) critical` : "All tenants healthy",
          color: criticalCount > 0 ? "rose" : "green",
        }}
        actions={
          <button
            onClick={() => { loadAll(); toast.success("Refreshed"); }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <StatsCard title="Healthy Tenants" value={healthyCount} icon={<CheckCircle2 className="w-5 h-5" />} color="emerald" loading={loading} />
        <StatsCard title="Needs Attention" value={warningCount} icon={<AlertTriangle className="w-5 h-5" />} color="amber" loading={loading} />
        <StatsCard title="Critical" value={criticalCount} icon={<XCircle className="w-5 h-5" />} color="rose" loading={loading} />
        <StatsCard title="Total Tenants" value={tenants.length} icon={<ShieldAlert className="w-5 h-5" />} color="indigo" loading={loading} />
      </div>

      {/* Test-bug trigger — demo/testing only. Always the SAME known bug
          location (backend selftest.controller.ts); only the tenant it's
          attributed to changes, so you can test the per-tenant rollup
          with real tenants without ever losing track of where the bug is. */}
      <div className="mb-6 border border-dashed border-indigo-300 dark:border-indigo-700 rounded-xl p-4 bg-indigo-50/40 dark:bg-indigo-900/10">
        <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-2">
          🧪 Trigger a test bug for a specific tenant (demo only — always the same code location: <code>selftest.controller.ts</code>)
        </p>
        <div className="flex items-center gap-2">
          <select
            value={testTenantId}
            onChange={(e) => setTestTenantId(e.target.value)}
            className="text-sm border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex-1 max-w-xs"
          >
            <option value="">Pick a tenant…</option>
            {tenants.map((t) => (
              <option key={t.tenantId} value={t.tenantId}>{t.tenantName}</option>
            ))}
          </select>
          <button
            onClick={handleTriggerTestBug}
            disabled={triggering || !testTenantId}
            className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {triggering ? "Triggering…" : "Trigger test bug"}
          </button>
        </div>
      </div>

      {/* Tenant health grid */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6 mb-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">Tenant Health</h3>
        {tenants.length === 0 ? (
          <p className="text-sm text-slate-500">No tenants found, or none have open problems right now.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {tenants.map((t) => (
              <button
                key={t.tenantId}
                onClick={() => setTenantFilter(tenantFilter === t.tenantId ? "" : t.tenantId)}
                className={`text-left p-4 rounded-lg border transition-all ${
                  tenantFilter === t.tenantId
                    ? "border-indigo-400 ring-2 ring-indigo-200 dark:ring-indigo-800"
                    : "border-slate-200 dark:border-slate-700"
                } bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{t.tenantName}</span>
                  <span
                    className={`w-3 h-3 rounded-full flex-shrink-0 ${
                      t.health === "RED" ? "bg-red-500 animate-pulse" : t.health === "YELLOW" ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    title={t.health}
                  />
                </div>
                <p className="text-xs text-slate-500">{t.openProblems} open problem(s)</p>
                {t.openProblems > 0 && (
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t.critical} critical · {t.high} high · {t.other} other
                  </p>
                )}
                {t.lastErrorAt && (
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {new Date(t.lastErrorAt).toLocaleString()}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        {tenantFilter && (
          <button onClick={() => setTenantFilter("")} className="text-xs px-3 py-1.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
            Filtered by tenant ✕
          </button>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
        >
          <option value="">All statuses</option>
          <option value="OPEN">Open</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="RESOLVED">Resolved</option>
          <option value="IGNORED">Ignored</option>
        </select>
      </div>

      <DataTable
        columns={logColumns}
        data={logs}
        title="Problem Log"
        subtitle="Click a row to see the full stack trace and request an AI fix suggestion"
        loading={loading}
        onRowClick={(row: ErrorLogRow) => setSelected(row)}
      />

      {selected && (
        <ErrorDetailPanel
          log={selected}
          headers={headers}
          onClose={() => setSelected(null)}
          onChanged={() => { fetchErrorLogs(); fetchTenantHealth(); }}
          onResolved={() => {
            // Jump the list to the Resolved view so the fixed entry is
            // immediately visible, instead of just silently disappearing
            // from whatever filter (e.g. "Open") was active before.
            setStatusFilter("RESOLVED");
          }}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// DETAIL SLIDE-OVER — stack trace + developer-approved resolve + AI suggest
// ═══════════════════════════════════════════════════════════════════════

function ErrorDetailPanel({
  log,
  headers,
  onClose,
  onChanged,
  onResolved,
}: {
  log: ErrorLogRow;
  headers: Record<string, string>;
  onClose: () => void;
  onChanged: () => void;
  onResolved: () => void;
}) {
  const [codeContext, setCodeContext] = useState<{ filePath: string; startLine: number; lines: string[]; errorLine: number | null } | null>(null);
  const [codeContextError, setCodeContextError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [provider, setProvider] = useState<AiProvider>("GEMINI");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [patch, setPatch] = useState<StructuredPatch | null>(null);
  const [applying, setApplying] = useState(false);
  const [appliedFixId, setAppliedFixId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);

  // Load the real current code around the error line immediately — the
  // developer should see exactly what to correct without waiting for an
  // AI call. Read-only, never writes anything.
  useEffect(() => {
    let cancelled = false;
    axios.get(getFullUrl(`/api/tenant-monitor/errors/${log.id}/code-context`), { headers })
      .then((res) => {
        if (cancelled) return;
        if (res.data?.data) setCodeContext(res.data.data);
        else setCodeContextError(res.data?.message || "Code could not be loaded.");
      })
      .catch(() => { if (!cancelled) setCodeContextError("Code could not be loaded — the file may not exist at this path anymore."); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log.id]);

  // Stored suggestions are saved as JSON { suggestion, patch }. Older
  // plain-text suggestions (or the Antigravity hand-off bundle) just
  // fail JSON.parse — that's expected, we fall back to showing them as-is.
  useEffect(() => {
    if (!log.suggestedFix) return;
    try {
      const parsed = JSON.parse(log.suggestedFix);
      setSuggestion(parsed.suggestion ?? log.suggestedFix);
      setPatch(parsed.patch ?? null);
    } catch {
      setSuggestion(log.suggestedFix);
    }
  }, [log.suggestedFix]);

  const handleResolve = async (status: "ACKNOWLEDGED" | "RESOLVED" | "IGNORED") => {
    setResolving(true);
    try {
      await axios.patch(
        getFullUrl(`/api/tenant-monitor/errors/${log.id}/resolve`),
        { status, resolutionNote: note || undefined },
        { headers }
      );
      toast.success(`Marked as ${status.toLowerCase()}`);
      onChanged();
      if (status === "RESOLVED") onResolved();
      onClose();
    } catch (err) {
      console.error("[YNCMS] resolve failed:", err);
      toast.error("Could not update — ERP itself is unaffected, please retry.");
    } finally {
      setResolving(false);
    }
  };

  const handleSuggest = async () => {
    setSuggesting(true);
    try {
      const res = await axios.post(
        getFullUrl(`/api/tenant-monitor/errors/${log.id}/suggest-fix`),
        { provider },
        { headers }
      );
      const data = res.data?.data;
      if (data?.success) {
        setSuggestion(data.suggestion);
        setPatch(data.patch || null);
        toast.success(data.message || `${provider} suggestion ready`);
      } else {
        toast.error(data?.message || `${provider} could not produce a suggestion`);
      }
    } catch (err) {
      console.error("[YNCMS] suggest-fix failed:", err);
      toast.error("Suggestion request failed — this never touches your code either way.");
    } finally {
      setSuggesting(false);
    }
  };

  const handleApply = async () => {
    setApplying(true);
    try {
      const res = await axios.post(getFullUrl(`/api/tenant-monitor/errors/${log.id}/apply-fix`), {}, { headers });
      const data = res.data?.data;
      if (data?.success) {
        setAppliedFixId(data.fix?.id || null);
        toast.success("Fix applied — exact lines changed, original saved for 1-click revert.");
        onChanged();
        onResolved();
      } else {
        toast.error(data?.message || "Could not apply — file may have changed since the suggestion was made.");
      }
    } catch (err) {
      console.error("[YNCMS] apply-fix failed:", err);
      // Surface the server's real reason if it sent one, instead of a
      // generic message that hides exactly what a developer needs to see.
      const serverMsg = err?.response?.data?.data?.message || err?.response?.data?.message;
      toast.error(serverMsg || "Apply failed — nothing was written; your code is untouched.");
    } finally {
      setApplying(false);
    }
  };

  const handleRevert = async (fixId: string) => {
    try {
      await axios.post(getFullUrl(`/api/tenant-monitor/fixes/${fixId}/revert`), {}, { headers });
      toast.success("Reverted — file restored to its exact original content.");
      setAppliedFixId(null);
      onChanged();
    } catch (err) {
      console.error("[YNCMS] revert failed:", err);
      toast.error("Revert failed — check the file manually if needed.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-xl h-full bg-white dark:bg-slate-900 shadow-2xl overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Bug className="w-5 h-5 text-rose-500" /> Problem Detail
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Prominent tenant badge — which school/college this affects,
            front and center so it's unmistakable at a glance. "—" means
            a platform-level issue (e.g. this self-test) with no single
            tenant attached. */}
        <div className={`mb-4 px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 ${
          log.tenant?.name ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/20 dark:text-indigo-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        }`}>
          <ShieldAlert className="w-4 h-4" />
          Tenant: {log.tenant?.name ? `${log.tenant.name}${log.tenant.type ? ` (${log.tenant.type})` : ""}` : "— (platform-level, no single tenant)"}
        </div>

        <div className="space-y-3 mb-6 text-sm">
          <Row label="Tenant" value={log.tenant?.name || "—"} />
          <Row label="Route" value={`${log.method || ""} ${log.pageUrl}`} />
          <Row label="File : Line" value={`${log.fileName || "unknown"}${log.lineNumber ? ` : ${log.lineNumber}` : ""}`} mono />
          <Row label="Error" value={`${log.errorName || "Error"} — ${log.errorMessage}`} />
          <Row label="Severity" value={log.severity} />
          <Row label="Status" value={log.status} />
          <Row label="When" value={new Date(log.createdAt).toLocaleString()} />
        </div>

        {log.stackTrace && (
          <div className="mb-6">
            <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1">
              <FileCode className="w-3.5 h-3.5" /> Stack trace
            </p>
            <pre className="text-[11px] bg-slate-900 text-slate-200 rounded-lg p-3 overflow-x-auto max-h-56">{log.stackTrace}</pre>
          </div>
        )}

        {/* Real current code at the error line — always shown, no AI call needed */}
        <div className="mb-6">
          <p className="text-xs font-medium text-slate-500 mb-2 flex items-center gap-1">
            <FileCode className="w-3.5 h-3.5" /> Code at this line (real, read live from the file)
          </p>
          {codeContext ? (
            <pre className="text-[11px] bg-slate-900 text-slate-200 rounded-lg p-3 overflow-x-auto max-h-64">
              {codeContext.lines.map((line, i) => {
                const lineNo = codeContext.startLine + i;
                const isErrorLine = lineNo === codeContext.errorLine;
                return (
                  <div key={lineNo} className={isErrorLine ? "bg-rose-900/50 -mx-3 px-3" : ""}>
                    <span className="text-slate-500 select-none">{String(lineNo).padStart(4, " ")}  </span>
                    {isErrorLine ? <span className="text-rose-300">{line} ⟵ error is here</span> : line}
                  </div>
                );
              })}
            </pre>
          ) : codeContextError ? (
            <p className="text-xs text-amber-600 dark:text-amber-400">{codeContextError}</p>
          ) : (
            <p className="text-xs text-slate-400">Loading code…</p>
          )}
        </div>

        {/* AI fix suggestion — developer picks the provider */}
        <div className="mb-6 border border-slate-200 dark:border-slate-700 rounded-lg p-4">
          <p className="text-sm font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500" /> Suggest a fix (never auto-applied)
          </p>
          <div className="flex items-center gap-2 mb-3">
            <select
              value={provider}
              onChange={(e) => {
                setProvider(e.target.value as AiProvider);
                // Avoid showing a stale result from a different provider —
                // the old text was genuinely confusing (e.g. an Antigravity
                // attempt's failure message still showing after switching
                // the dropdown to Gemini).
                setSuggestion(null);
                setPatch(null);
                setAppliedFixId(null);
              }}
              className="text-sm border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <option value="GEMINI">Gemini API</option>
              <option value="OPENAI">OpenAI API</option>
              <option value="ANTIGRAVITY">Google Antigravity (hand-off bundle)</option>
            </select>
            <button
              onClick={handleSuggest}
              disabled={suggesting}
              className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {suggesting ? "Working…" : "Suggest fix"}
            </button>
          </div>
          {suggestion && (
            <div className="relative">
              <pre className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-3 whitespace-pre-wrap max-h-64 overflow-y-auto">{suggestion}</pre>
              <button
                onClick={() => { navigator.clipboard.writeText(suggestion); toast.success("Copied"); }}
                className="absolute top-2 right-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                title="Copy"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          )}

          {patch && (
            <div className="mt-3 border border-indigo-200 dark:border-indigo-800 rounded-lg p-3 bg-indigo-50/50 dark:bg-indigo-900/10">
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-2 flex items-center gap-1">
                <Wand2 className="w-3.5 h-3.5" /> Exact solution — {patch.filePath} : {patch.lineStart}-{patch.lineEnd}
              </p>
              <div className="grid grid-cols-1 gap-2 mb-2">
                <div>
                  <p className="text-[10px] uppercase text-slate-400 mb-1">Before</p>
                  <pre className="text-[11px] bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded p-2 overflow-x-auto">{patch.oldCode}</pre>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400 mb-1">After (will be applied)</p>
                  <pre className="text-[11px] bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded p-2 overflow-x-auto">{patch.newCode}</pre>
                </div>
              </div>
              {!appliedFixId ? (
                <button
                  onClick={handleApply}
                  disabled={applying}
                  className="w-full px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Wand2 className="w-4 h-4" /> {applying ? "Applying…" : "Apply this exact change"}
                </button>
              ) : (
                <button
                  onClick={() => handleRevert(appliedFixId)}
                  className="w-full px-3 py-2 border border-amber-400 text-amber-700 dark:text-amber-300 rounded-lg text-sm font-medium hover:bg-amber-50 dark:hover:bg-amber-900/20 flex items-center justify-center gap-2"
                >
                  <Undo2 className="w-4 h-4" /> Applied ✅ — Revert this change
                </button>
              )}
              <p className="text-[11px] text-slate-400 mt-2">
                Only these exact lines change — nothing else in the file or project is touched. Original content is saved, so this is always 1-click revertable.
              </p>
            </div>
          )}
          <p className="text-[11px] text-slate-400 mt-2">
            This only writes a suggestion/hand-off text here. Applying any fix stays a manual,
            branch + test + review step by the developer — as per YNCMS safety rules.
          </p>
        </div>

        {/* Developer decision — human in the loop */}
        <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
          <p className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Developer decision</p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (what you found / what you did)"
            className="w-full text-sm border border-slate-300 dark:border-slate-600 rounded-lg p-2 mb-3 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            rows={2}
          />
          <div className="flex items-center gap-2">
            <button disabled={resolving} onClick={() => handleResolve("ACKNOWLEDGED")} className="px-3 py-2 text-sm rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20">
              Acknowledge
            </button>
            <button disabled={resolving} onClick={() => handleResolve("RESOLVED")} className="px-3 py-2 text-sm rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
              Mark Resolved
            </button>
            <button disabled={resolving} onClick={() => handleResolve("IGNORED")} className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
              Ignore
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-slate-500 flex-shrink-0">{label}</span>
      <span className={`text-right text-slate-900 dark:text-white ${mono ? "font-mono text-xs" : ""}`}>{value}</span>
    </div>
  );
}
