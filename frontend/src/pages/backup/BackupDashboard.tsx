import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import {
  Database, HardDrive, Clock, Calendar, Download, Upload,
  RefreshCw, Settings, AlertTriangle, CheckCircle, XCircle,
  Play, Pause, Trash2, RotateCcw, Search, Filter,
  ChevronLeft, ChevronRight, ArrowUpRight, Shield,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TYPES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface BackupRecord {
  id: string;
  date: string;
  time: string;
  size: string;
  type: "Auto" | "Manual";
  status: "Success" | "Failed" | "In Progress";
  modules: string[];
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// COMPONENT
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export default function BackupDashboard() {
  const [loading, setLoading] = useState(true);
  const [backupInProgress, setBackupInProgress] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [stats, setStats] = useState({
    lastBackup: "-",
    lastBackupDate: "",
    totalBackups: 0,
    storageUsed: "0 KB",
    storageNote: "",
    nextScheduled: "-",
    autoBackupEnabled: false,
  });
  const [config, setConfig] = useState({ frequency: "-", retention: "-" });
  const [showSchedule, setShowSchedule] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [sched, setSched] = useState({
    dailyEnabled: false, monthlyEnabled: false, yearlyEnabled: false,
    dailyTime: "02:00", weeklyDay: 0, monthlyDate: 1,
  });
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>([]);

  useEffect(() => {
    fetchBackupData();
  }, []);

  const fetchBackupData = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/backup/dashboard"), {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (res.data) {
        setStats(res.data.stats || stats);
        setHistoryData(res.data.historyChart || []);
        setBackupHistory(res.data.backupRecords || []);
        if (res.data.config) setConfig(res.data.config);
      }
    } catch (error) {
      console.error("Failed to fetch backup dashboard:", error);
      toast.error("Could not load backup data");
    } finally {
      setLoading(false);
    }
  };

  const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

  // Admin can take a backup on any day. The server replies only when the backup is finished.
  const handleBackupNow = async () => {
    if (backupInProgress) return;
    setBackupInProgress(true);
    try {
      await axios.post(getFullUrl("/api/backup/create"), {}, { headers: authHeaders(), timeout: 10 * 60 * 1000 });
      toast.success("Backup completed");
    } catch (error: any) {
      console.error("Backup failed:", error);
      toast.error(error?.response?.data?.message || "Backup failed");
    } finally {
      setBackupInProgress(false);
      fetchBackupData();
    }
  };

  const handleDownload = async (id: string) => {
    try {
      const res = await axios.get(getFullUrl(`/api/backup/download/${id}`), { headers: authHeaders(), responseType: "blob" });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `erp-backup-${id}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: any) {
      toast.error("Backup file not available (it may have been removed from the server)");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this backup permanently?")) return;
    try {
      await axios.delete(getFullUrl(`/api/backup/${id}`), { headers: authHeaders() });
      toast.success("Backup deleted");
      fetchBackupData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Could not delete the backup");
    }
  };

  const handleDownloadLatest = () => {
    const latest = backupHistory.find((r) => r.status === "Success");
    if (!latest) { toast.error("No completed backup to download yet"); return; }
    handleDownload(latest.id);
  };

  const openSchedule = async () => {
    try {
      const res = await axios.get(getFullUrl("/api/backup/settings"), { headers: authHeaders() });
      const d = res.data?.data || {};
      setSched({
        dailyEnabled: !!d.dailyEnabled, monthlyEnabled: !!d.monthlyEnabled, yearlyEnabled: !!d.yearlyEnabled,
        dailyTime: d.dailyTime || "02:00", weeklyDay: Number(d.weeklyDay ?? 0), monthlyDate: Number(d.monthlyDate ?? 1),
      });
      setShowSchedule(true);
    } catch {
      toast.error("Could not load backup schedule");
    }
  };

  const saveSchedule = async () => {
    setSavingSchedule(true);
    try {
      await axios.put(getFullUrl("/api/backup/settings"), sched, { headers: authHeaders() });
      toast.success("Backup schedule saved");
      setShowSchedule(false);
      fetchBackupData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Could not save the schedule");
    } finally {
      setSavingSchedule(false);
    }
  };

  const itemsPerPage = 6;
  const totalPages = Math.ceil(backupHistory.length / itemsPerPage);
  const paginatedHistory = backupHistory.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="relative">
          <div className="w-12 h-12 rounded-full border-4 border-gray-200 dark:border-slate-700" />
          <div className="absolute inset-0 w-12 h-12 rounded-full border-4 border-transparent border-t-blue-500 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Backup & Recovery</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage database backups, scheduling, and data recovery</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleBackupNow}
            disabled={backupInProgress}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-medium transition-all ${
              backupInProgress
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700 active:scale-[0.98]"
            }`}
          >
            {backupInProgress ? (
              <>
                <RefreshCw size={16} className="animate-spin" /> Backing up...
              </>
            ) : (
              <>
                <Database size={16} /> Backup Now
              </>
            )}
          </button>
          <button onClick={openSchedule} className="flex items-center gap-2 px-4 py-2 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors text-sm">
            <Settings size={16} /> Schedule
          </button>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Last Backup */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-green-50 dark:bg-green-950 text-green-600 flex items-center justify-center">
              <Clock size={22} />
            </div>
            <div className="flex-1">
              <p className="text-xs text-gray-500 dark:text-gray-400">Last Backup</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{stats.lastBackup}</p>
              <p className="text-[10px] text-gray-400">{stats.lastBackupDate}</p>
            </div>
            <CheckCircle size={16} className="text-green-500" />
          </div>
        </div>

        {/* Total Backups */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 flex items-center justify-center">
              <Database size={22} />
            </div>
            <div className="flex-1">
              <p className="text-xs text-gray-500 dark:text-gray-400">Total Backups</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{stats.totalBackups}</p>
              <p className="text-[10px] text-gray-400">This month</p>
            </div>
          </div>
        </div>

        {/* Storage Used */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-amber-50 dark:bg-amber-950 text-amber-600 flex items-center justify-center">
              <HardDrive size={22} />
            </div>
            <div className="flex-1">
              <p className="text-xs text-gray-500 dark:text-gray-400">Storage Used</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{stats.storageUsed}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{stats.storageNote}</p>
            </div>
          </div>
        </div>

        {/* Next Scheduled */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-purple-50 dark:bg-purple-950 text-purple-600 flex items-center justify-center">
              <Calendar size={22} />
            </div>
            <div className="flex-1">
              <p className="text-xs text-gray-500 dark:text-gray-400">Next Scheduled</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{stats.nextScheduled}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <div className={`w-2 h-2 rounded-full ${stats.autoBackupEnabled ? "bg-green-500" : "bg-red-500"}`} />
                <p className="text-[10px] text-gray-400">{stats.autoBackupEnabled ? "Auto-backup ON" : "Auto-backup OFF"}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Quick Actions ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          onClick={handleBackupNow}
          disabled={backupInProgress}
          className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed hover:bg-blue-600 text-white rounded-xl font-medium text-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Play size={16} /> Take Backup
        </button>
        <button onClick={openSchedule} className="flex items-center justify-center gap-2 px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium text-sm transition-all hover:scale-[1.02] active:scale-[0.98]">
          <Settings size={16} /> Schedule
        </button>
        <button disabled title="Restore is not available inside the app" className="opacity-50 cursor-not-allowed flex items-center justify-center gap-2 px-4 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-medium text-sm transition-all hover:scale-[1.02] active:scale-[0.98]">
          <RotateCcw size={16} /> Restore
        </button>
        <button onClick={handleDownloadLatest} className="flex items-center justify-center gap-2 px-4 py-3 bg-purple-500 hover:bg-purple-600 text-white rounded-xl font-medium text-sm transition-all hover:scale-[1.02] active:scale-[0.98]">
          <Download size={16} /> Download
        </button>
      </div>

      {/* ── Backup History Chart ── */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm border border-gray-100 dark:border-slate-700">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Backup History (Size Trend)</h3>
          <select className="text-xs px-2 py-1 border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-600 dark:text-gray-300">
            <option>Last 30 Days</option>
            <option>Last 7 Days</option>
            <option>Last 90 Days</option>
          </select>
        </div>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={historyData}>
            <defs>
              <linearGradient id="backupGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#9ca3af" />
            <YAxis tick={{ fontSize: 11 }} stroke="#9ca3af" unit=" MB" />
            <Tooltip
              formatter={(value: any) => [`${value} MB`, "Size"]}
              contentStyle={{ borderRadius: "8px", border: "1px solid #e5e7eb", fontSize: "12px" }}
            />
            <Area
              type="monotone"
              dataKey="size"
              stroke="#6366f1"
              strokeWidth={2}
              fill="url(#backupGradient)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* ── Backup Schedule Info ── */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm border border-gray-100 dark:border-slate-700">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
          <Shield size={16} className="text-indigo-500" />
          Backup Configuration
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">Frequency</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">{config.frequency}</p>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">Retention</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">{config.retention}</p>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">Compression</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">Zip (compressed)</p>
          </div>
          <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
            <p className="text-xs text-gray-500 dark:text-gray-400">Encryption</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-0.5">Not encrypted</p>
          </div>
        </div>
      </div>

      {/* ── Backup History Table ── */}
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-100 dark:border-slate-700">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Backup History</h3>
          <div className="flex items-center gap-2">
            <select className="text-xs px-2 py-1.5 border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-600 dark:text-gray-300">
              <option>All Types</option>
              <option>Auto</option>
              <option>Manual</option>
            </select>
            <select className="text-xs px-2 py-1.5 border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-gray-600 dark:text-gray-300">
              <option>All Status</option>
              <option>Success</option>
              <option>Failed</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-slate-700">
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Date & Time</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Size</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Type</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Modules</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedHistory.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-8 text-center text-sm text-gray-400">No backups yet. Click "Backup Now" to take the first one.</td></tr>
              )}
              {paginatedHistory.map((record) => (
                <tr key={record.id} className="border-b border-gray-50 dark:border-slate-700/50 hover:bg-gray-50 dark:hover:bg-slate-700/30 transition-colors">
                  <td className="px-5 py-3">
                    <p className="font-medium text-gray-900 dark:text-white text-sm">{record.date}</p>
                    <p className="text-xs text-gray-400">{record.time}</p>
                  </td>
                  <td className="px-5 py-3 text-gray-600 dark:text-gray-300 font-medium">{record.size}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      record.type === "Auto"
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                        : "bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400"
                    }`}>
                      {record.type}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                      record.status === "Success"
                        ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : record.status === "Failed"
                        ? "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                    }`}>
                      {record.status === "Success" && <CheckCircle size={10} />}
                      {record.status === "Failed" && <XCircle size={10} />}
                      {record.status === "In Progress" && <RefreshCw size={10} className="animate-spin" />}
                      {record.status}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {record.modules.slice(0, 3).map((mod, i) => (
                        <span key={i} className="px-1.5 py-0.5 rounded text-[10px] bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-400">
                          {mod}
                        </span>
                      ))}
                      {record.modules.length > 3 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-100 dark:bg-slate-700 text-gray-500">
                          +{record.modules.length - 3}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => handleDownload(record.id)} disabled={record.status !== "Success"} className="p-1.5 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/30 text-green-600 disabled:opacity-30 disabled:cursor-not-allowed" title="Download">
                        <Download size={14} />
                      </button>
                      <button disabled className="p-1.5 rounded-lg text-blue-600 opacity-30 cursor-not-allowed" title="Restore is not available inside the app">
                        <RotateCcw size={14} />
                      </button>
                      <button onClick={() => handleDelete(record.id)} disabled={record.status === "In Progress"} className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-red-500 disabled:opacity-30 disabled:cursor-not-allowed" title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 flex items-center justify-between border-t border-gray-100 dark:border-slate-700">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Showing {backupHistory.length === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, backupHistory.length)} of {backupHistory.length}
          </p>
          <div className="flex items-center gap-1">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-40">
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i}
                onClick={() => setCurrentPage(i + 1)}
                className={`w-8 h-8 rounded-lg text-xs font-medium ${currentPage === i + 1 ? "bg-blue-600 text-white" : "hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-600 dark:text-gray-300"}`}
              >
                {i + 1}
              </button>
            ))}
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-40">
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Schedule form ── */}
      {showSchedule && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4" onClick={() => setShowSchedule(false)}>
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-gray-100 dark:border-slate-700 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">Backup Schedule</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">You can always take a backup yourself with "Backup Now".</p>

            <div className="space-y-3 text-sm text-gray-800 dark:text-gray-200">
              <div className="p-3 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Weekly (automatic)</span>
                  <span className="text-xs font-semibold text-green-700 dark:text-green-400">Always ON</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-gray-500 dark:text-gray-400">Day</span>
                  <select value={sched.weeklyDay} onChange={(e) => setSched({ ...sched, weeklyDay: Number(e.target.value) })}
                    className="text-xs px-2 py-1 border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700">
                    {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
                <span>Daily</span>
                <input type="checkbox" checked={sched.dailyEnabled} onChange={(e) => setSched({ ...sched, dailyEnabled: e.target.checked })} />
              </label>

              <div className="p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
                <label className="flex items-center justify-between">
                  <span>Monthly</span>
                  <input type="checkbox" checked={sched.monthlyEnabled} onChange={(e) => setSched({ ...sched, monthlyEnabled: e.target.checked })} />
                </label>
                {sched.monthlyEnabled && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-gray-500 dark:text-gray-400">On date</span>
                    <select value={sched.monthlyDate} onChange={(e) => setSched({ ...sched, monthlyDate: Number(e.target.value) })}
                      className="text-xs px-2 py-1 border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700">
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                )}
              </div>

              <label className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
                <span>Yearly (1 April, new session)</span>
                <input type="checkbox" checked={sched.yearlyEnabled} onChange={(e) => setSched({ ...sched, yearlyEnabled: e.target.checked })} />
              </label>

              <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
                <span>Backup time</span>
                <input type="time" value={sched.dailyTime} onChange={(e) => setSched({ ...sched, dailyTime: e.target.value })}
                  className="text-xs px-2 py-1 border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700" />
              </div>
            </div>

            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-3">
              Kept for: weekly, daily and manual backups 30 days, monthly 13 months, yearly backups are never deleted automatically.
            </p>

            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowSchedule(false)} className="px-4 py-2 text-sm rounded-lg border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-200">Cancel</button>
              <button onClick={saveSchedule} disabled={savingSchedule} className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60">
                {savingSchedule ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Warning Note ── */}
      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Backup Reminder</p>
          <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
            Always verify your backups periodically. Download a copy and test restoration in a staging environment before relying on automated backups for disaster recovery.
          </p>
        </div>
      </div>
    </div>
  );
}
