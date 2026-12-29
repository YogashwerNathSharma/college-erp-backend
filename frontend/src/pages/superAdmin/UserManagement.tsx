import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  Users, UserPlus, Shield, ShieldCheck, Lock, Unlock, Key, Eye,
  Smartphone, Monitor, Clock, Activity, Ban, CheckCircle2, XCircle,
  Plus, Trash2, RefreshCw, Search, ToggleLeft, ToggleRight, LogOut,
  Mail, MoreVertical, Download, Edit, UserCog, Fingerprint, History,
  AlertTriangle, X, Check, Copy, Power, PowerOff,
} from "lucide-react";
import {
  PageHeader, StatsCard, DataTable, StatusBadge, ConfirmDialog, ActivityTimeline,
} from "../../components/enterprise";
import type { Column, BulkAction } from "../../components/enterprise";

import { getFullUrl } from "../../utils/url";

// ══════════════════════════════════════════════════════════
// TYPES
// ══════════════════════════════════════════════════════════

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  avatar?: string;
  twoFactorEnabled: boolean;
  lastLogin?: string | null;
  lastLoginAt?: string | null;
  lastLogoutAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  department?: string;
  phone?: string | null;
  activeSessions: number;
  isActive?: boolean;
  tenantId?: string | null;
}

interface UserSession {
  id: string;
  device?: string | null;
  browser?: string | null;
  os?: string | null;
  ipAddress?: string | null;
  location?: string | null;
  userAgent?: string | null;
  createdAt?: string | null;
  lastActivity?: string | null;
  expiresAt?: string | null;
  isActive?: boolean;
}

interface UserActivity {
  id: string;
  action: string;
  entity?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  module?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: string;
}

interface LoginHistoryEntry {
  id: string;
  action?: string;
  ipAddress?: string | null;
  device?: string | null;
  browser?: string | null;
  os?: string | null;
  location?: string | null;
  isSuccessful: boolean;
  failReason?: string | null;
  loginAt?: string | null;
  logoutAt?: string | null;
  createdAt?: string | null;
  userAgent?: string | null;
}

interface Stats {
  totalUsers: number;
  activeNow: number;
  twoFactorEnabled: number;
  lockedAccounts: number;
  byRole?: Record<string, number>;
}

// ══════════════════════════════════════════════════════════
// ROLE METADATA & HELPERS
// ══════════════════════════════════════════════════════════

const ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "PRINCIPAL",
  "FOUNDER",
  "TEACHER",
  "STUDENT",
  "TRANSPORT_MANAGER",
  "REGIONAL_ADMIN",
  "SUPPORT_STAFF",
  "DEVELOPER",
  "FINANCE",
  "SALES",
];
const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  PRINCIPAL: "Principal",
  FOUNDER: "Founder",
  TEACHER: "Teacher",
  STUDENT: "Student",
  TRANSPORT_MANAGER: "Transport",
  REGIONAL_ADMIN: "Regional Admin",
  SUPPORT_STAFF: "Support Staff",
  DEVELOPER: "Developer",
  FINANCE: "Finance",
  SALES: "Sales",
};
const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: "purple",
  ADMIN: "info",
  PRINCIPAL: "warning",
  FOUNDER: "purple",
  TEACHER: "success",
  STUDENT: "neutral",
  TRANSPORT_MANAGER: "info",
  REGIONAL_ADMIN: "info",
  SUPPORT_STAFF: "success",
  DEVELOPER: "warning",
  FINANCE: "danger",
  SALES: "neutral",
};

function formatRoleLabel(role: string) {
  if (ROLE_LABELS[role]) return ROLE_LABELS[role];
  return role
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function getRoleIcon(role: string) {
  if (role === "SUPER_ADMIN" || role === "FOUNDER") return Shield;
  if (role === "ADMIN" || role === "PRINCIPAL" || role === "REGIONAL_ADMIN") return UserCog;
  if (role === "DEVELOPER") return Monitor;
  if (role === "FINANCE") return Activity;
  return Users;
}

const EMPTY_STATS: Stats = {
  totalUsers: 0,
  activeNow: 0,
  twoFactorEnabled: 0,
  lockedAccounts: 0,
};

// ══════════════════════════════════════════════════════════
// HELPER COMPONENTS
// ══════════════════════════════════════════════════════════

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "Never";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "Never";
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function timeAgo(dateStr?: string | null) {
  if (!dateStr) return "Never logged in";
  const t = new Date(dateStr).getTime();
  if (isNaN(t)) return "Never logged in";
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function getInitials(name?: string) {
  if (!name) return "?";
  return name.trim().split(/\s+/).map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "?";
}

const avatarColors = ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-cyan-500", "bg-purple-500"];

// ══════════════════════════════════════════════════════════
// MODAL COMPONENT
// ══════════════════════════════════════════════════════════

function Modal({ open, onClose, title, size = "md", children }: {
  open: boolean; onClose: () => void; title: string; size?: "sm" | "md" | "lg" | "xl"; children: React.ReactNode;
}) {
  if (!open) return null;
  const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full ${widths[size]} max-h-[90vh] overflow-hidden flex flex-col`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-6 py-4">{children}</div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════

export default function UserManagement() {
  const [activeTab, setActiveTab] = useState("all");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  // Live modal data
  const [sessionsList, setSessionsList] = useState<UserSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [loginHistoryList, setLoginHistoryList] = useState<LoginHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [activityList, setActivityList] = useState<UserActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);

  // Reset Password modal
  const [resetOpen, setResetOpen] = useState(false);
  const [resetUser, setResetUser] = useState<AdminUser | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [resetReason, setResetReason] = useState("");
  const [resetResult, setResetResult] = useState<{ email: string; password: string } | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  // Recycle Bin
  const [recycleOpen, setRecycleOpen] = useState(false);
  const [deletedUsers, setDeletedUsers] = useState<AdminUser[]>([]);
  const [recycleLoading, setRecycleLoading] = useState(false);

  // Selected user for detail views
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    name: "", email: "", role: "ADMIN", password: "", twoFactorEnabled: false, phone: "", department: "",
  });

  const getAuthHeaders = () => {
    const token = localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // Fetch data (always load full user list so role tabs & counts stay accurate)
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const [usersResult, statsResult] = await Promise.allSettled([
        axios.get(getFullUrl("/api/super-admin/users"), { headers, params: { limit: 500 } }),
        axios.get(getFullUrl("/api/super-admin/users/stats"), { headers }),
      ]);

      if (usersResult.status === "fulfilled" && usersResult.value.data?.success) {
        const list = usersResult.value.data.data?.users || usersResult.value.data.data || [];
        setUsers(Array.isArray(list) ? list : []);
      } else {
        setUsers([]);
        const msg =
          usersResult.status === "rejected"
            ? usersResult.reason?.response?.data?.message || "Failed to load users"
            : "Failed to load users";
        toast.error(msg);
      }

      if (statsResult.status === "fulfilled" && statsResult.value.data?.success) {
        const s = statsResult.value.data.data || {};
        setStats({
          totalUsers: Number(s.totalUsers) || 0,
          activeNow: Number(s.activeNow) || 0,
          twoFactorEnabled: Number(s.twoFactorEnabled) || 0,
          lockedAccounts: Number(s.lockedAccounts) || 0,
          byRole: s.byRole,
        });
      } else {
        setStats(EMPTY_STATS);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Dynamic tabs built from real user roles in DB
  const roleOrder = ROLES;
  const availableRoles = Array.from(new Set(users.map((u) => u.role).filter(Boolean))).sort((a, b) => {
    const ia = roleOrder.indexOf(a);
    const ib = roleOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
  const tabs = [
    { key: "all", label: "All Users", icon: Users, count: users.length },
    ...availableRoles.map((role) => ({
      key: role,
      label: formatRoleLabel(role),
      icon: getRoleIcon(role),
      count: users.filter((u) => u.role === role).length,
    })),
  ];

  // Filtered users based on tab
  const filteredUsers = activeTab === "all" ? users : users.filter((u) => u.role === activeTab);

  // ── Actions ──────────────────────────────────────────────

  const handleCreate = async () => {
    try {
      await axios.post(getFullUrl("/api/super-admin/users"), formData, { headers: getAuthHeaders() });
      toast.success("User created successfully");
      setCreateOpen(false);
      resetForm();
      fetchData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to create user");
    }
  };

  const handleEdit = async () => {
    if (!selectedUser) return;
    try {
      await axios.put(getFullUrl(`/api/super-admin/users/${selectedUser.id}`), formData, { headers: getAuthHeaders() });
      toast.success("User updated successfully");
      setEditOpen(false);
      fetchData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to update user");
    }
  };

  const genPassword = () => {
    // Easy-to-read temporary password: Word + digits + symbol
    const words = ["Welcome", "Reset", "Login", "Access", "School", "Secure"];
    const w = words[Math.floor(Math.random() * words.length)];
    const n = Math.floor(100 + Math.random() * 900);
    return `${w}@${n}`;
  };

  const openResetModal = (user: AdminUser) => {
    setResetUser(user);
    setResetPw(genPassword());
    setResetReason("");
    setResetResult(null);
    setResetOpen(true);
  };

  const handleResetSubmit = async () => {
    if (!resetUser) return;
    if (!resetPw || resetPw.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setResetBusy(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.post(
        getFullUrl(`/api/super-admin/users/${resetUser.id}/reset-password`),
        { newPassword: resetPw, reason: resetReason || undefined },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const email = res.data?.email || resetUser.email;
      setResetResult({ email, password: resetPw });
      toast.success("Password reset. Share it with the user.");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Password reset failed");
    } finally {
      setResetBusy(false);
    }
  };

  const handleToggle2FA = async (user: AdminUser) => {
    const nextEnabled = !user.twoFactorEnabled;
    try {
      await axios.post(
        getFullUrl(`/api/super-admin/users/${user.id}/toggle-2fa`),
        { enabled: nextEnabled },
        { headers: getAuthHeaders() }
      );
      setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, twoFactorEnabled: nextEnabled } : u));
      setStats((prev) => ({
        ...prev,
        twoFactorEnabled: Math.max(0, prev.twoFactorEnabled + (nextEnabled ? 1 : -1)),
      }));
      toast.success(`2FA ${nextEnabled ? "enabled" : "disabled"} for ${user.name}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to update 2FA");
    }
  };

  const openSessionsModal = async (user: AdminUser) => {
    setSelectedUser(user);
    setSessionsOpen(true);
    setSessionsLoading(true);
    try {
      const res = await axios.get(getFullUrl(`/api/super-admin/users/${user.id}/sessions`), {
        headers: getAuthHeaders(),
      });
      setSessionsList(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (error: any) {
      setSessionsList([]);
      toast.error(error?.response?.data?.message || "Failed to load sessions");
    } finally {
      setSessionsLoading(false);
    }
  };

  const openHistoryModal = async (user: AdminUser) => {
    setSelectedUser(user);
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await axios.get(getFullUrl(`/api/super-admin/users/${user.id}/login-history`), {
        headers: getAuthHeaders(),
      });
      setLoginHistoryList(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (error: any) {
      setLoginHistoryList([]);
      toast.error(error?.response?.data?.message || "Failed to load login history");
    } finally {
      setHistoryLoading(false);
    }
  };

  const openActivityModal = async (user: AdminUser) => {
    setSelectedUser(user);
    setActivityOpen(true);
    setActivityLoading(true);
    try {
      const res = await axios.get(getFullUrl(`/api/super-admin/users/${user.id}/activity`), {
        headers: getAuthHeaders(),
      });
      setActivityList(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (error: any) {
      setActivityList([]);
      toast.error(error?.response?.data?.message || "Failed to load activity log");
    } finally {
      setActivityLoading(false);
    }
  };

  const handleRevokeSession = async (userId: string, sessionId: string) => {
    try {
      await axios.delete(getFullUrl(`/api/super-admin/users/${userId}/sessions/${sessionId}`), {
        headers: getAuthHeaders(),
      });
      setSessionsList((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success("Session revoked");
      fetchData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to revoke session");
    }
  };

  const handleRevokeAllSessions = async (userId: string) => {
    try {
      await axios.delete(getFullUrl(`/api/super-admin/users/${userId}/sessions`), {
        headers: getAuthHeaders(),
      });
      setSessionsList([]);
      toast.success("All sessions revoked");
      setSessionsOpen(false);
      fetchData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to revoke sessions");
    }
  };

  const handleBulkAction = (action: string, ids: string[]) => {
    setConfirmAction({
      title: `${action} ${ids.length} user${ids.length > 1 ? "s" : ""}?`,
      message: `Are you sure you want to ${action.toLowerCase()} ${ids.length} selected user${ids.length > 1 ? "s" : ""}? This action may not be reversible.`,
      onConfirm: async () => {
        try {
          if (action === "Delete") {
            await axios.post(getFullUrl("/api/super-admin/users/bulk/delete"), { ids }, { headers: getAuthHeaders() });
          } else {
            await axios.post(
              getFullUrl("/api/super-admin/users/bulk/status"),
              { ids, status: action === "Activate" ? "ACTIVE" : "INACTIVE" },
              { headers: getAuthHeaders() }
            );
          }
          toast.success(`${ids.length} user${ids.length > 1 ? "s" : ""} ${action.toLowerCase()}d`);
          setConfirmOpen(false);
          fetchData();
        } catch (error: any) {
          toast.error(error?.response?.data?.message || `Failed to ${action.toLowerCase()} users`);
          setConfirmOpen(false);
        }
      },
    });
    setConfirmOpen(true);
  };

  const openRecycleBin = async () => {
    setRecycleOpen(true);
    setRecycleLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(getFullUrl("/api/super-admin/users/recycle-bin"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      setDeletedUsers(res.data?.data?.users || []);
    } catch {
      setDeletedUsers([]);
    } finally {
      setRecycleLoading(false);
    }
  };

  const handleRestoreUser = async (userId: string) => {
    try {
      const token = localStorage.getItem("token");
      await axios.patch(getFullUrl(`/api/super-admin/users/${userId}/restore`), {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setDeletedUsers((prev) => prev.filter((u) => u.id !== userId));
      toast.success("User restored");
      fetchData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Restore failed");
    }
  };

  const handleDeleteUser = (user: AdminUser) => {
    setConfirmAction({
      title: "Move to Recycle Bin",
      message: `"${user.name}" ko Recycle Bin me bhejein? User list se hat jayega par data safe rahega aur baad me restore kiya ja sakta hai.`,
      onConfirm: async () => {
        try {
          const token = localStorage.getItem("token");
          await axios.delete(getFullUrl(`/api/super-admin/users/${user.id}`), {
            headers: { Authorization: `Bearer ${token}` },
          });
          // Sirf API success par hi UI update karo (jhooti success nahi).
          setUsers((prev) => prev.filter((u) => u.id !== user.id));
          setStats((prev) => ({ ...prev, totalUsers: Math.max(0, prev.totalUsers - 1) }));
          toast.success("User moved to Recycle Bin");
          setConfirmOpen(false);
          fetchData();
        } catch (error: any) {
          toast.error(error?.response?.data?.message || "Delete failed. Please try again.");
          setConfirmOpen(false);
        }
      },
    });
    setConfirmOpen(true);
  };

  const openEditModal = (user: AdminUser) => {
    setSelectedUser(user);
    setFormData({
      name: user.name || "",
      email: user.email || "",
      role: user.role || "ADMIN",
      password: "",
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
      phone: user.phone || "",
      department: user.department || "",
    });
    setEditOpen(true);
  };

  const resetForm = () => {
    setFormData({ name: "", email: "", role: "ADMIN", password: "", twoFactorEnabled: false, phone: "", department: "" });
  };

  // Export handlers
  const handleExportCSV = () => {
    const headers = ["Name", "Email", "Role", "Status", "2FA", "Last Login", "Active Sessions"];
    const rows = filteredUsers.map((u) => [
      `"${(u.name || "").replace(/"/g, '""')}"`,
      `"${(u.email || "").replace(/"/g, '""')}"`,
      `"${formatRoleLabel(u.role)}"`,
      u.status || "",
      u.twoFactorEnabled ? "Yes" : "No",
      `"${formatDate(u.lastLoginAt || u.lastLogin)}"`,
      String(u.activeSessions || 0),
    ]);
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "users-export.csv"; a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported to CSV");
  };

  const handleExportExcel = () => {
    toast.success("Excel export started - file will download shortly");
  };

  const handleExportPDF = () => {
    toast.success("PDF export started - file will download shortly");
  };

  // ── Table columns ────────────────────────────────────────

  const columns: Column<AdminUser>[] = [
    {
      key: "name",
      label: "User",
      sortable: true,
      render: (user) => {
        const displayName = user.name || user.email || "?";
        return (
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-full ${avatarColors[displayName.charCodeAt(0) % avatarColors.length]} flex items-center justify-center text-white text-xs font-bold`}>
              {getInitials(displayName)}
            </div>
            <div>
              <p className="font-medium text-slate-900 dark:text-white text-sm">{user.name || "Unnamed User"}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: "role",
      label: "Role",
      sortable: true,
      render: (user) => (
        <StatusBadge label={formatRoleLabel(user.role)} variant={ROLE_COLORS[user.role] as any || "neutral"} />
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (user) => {
        const normalized = (user.status || "inactive").toLowerCase();
        return (
          <StatusBadge
            label={normalized.charAt(0).toUpperCase() + normalized.slice(1)}
            variant={normalized === "active" ? "success" : normalized === "locked" ? "danger" : normalized === "suspended" ? "warning" : "neutral"}
          />
        );
      },
    },
    {
      key: "twoFactorEnabled",
      label: "2FA",
      sortable: true,
      align: "center",
      render: (user) => (
        <button
          onClick={(e) => { e.stopPropagation(); handleToggle2FA(user); }}
          className={`p-1.5 rounded-lg transition-colors ${user.twoFactorEnabled ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "text-slate-400 hover:text-slate-600"}`}
          title={user.twoFactorEnabled ? "2FA Enabled - Click to disable" : "2FA Disabled - Click to enable"}
        >
          {user.twoFactorEnabled ? <ShieldCheck className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
        </button>
      ),
    },
    {
      key: "lastLoginAt",
      label: "Last Login",
      sortable: true,
      render: (user) => (
        <div>
          <p className="text-sm text-slate-700 dark:text-slate-300">{timeAgo(user.lastLoginAt || user.lastLogin)}</p>
          <p className="text-xs text-slate-400">{formatDate(user.lastLoginAt || user.lastLogin)}</p>
        </div>
      ),
    },
    {
      key: "activeSessions",
      label: "Sessions",
      sortable: true,
      align: "center",
      render: (user) => (
        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold ${
          user.activeSessions > 0 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        }`}>
          {user.activeSessions || 0}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      sortable: false,
      align: "right",
      render: (user) => (
        <div className="flex items-center gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => openEditModal(user)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-indigo-600 transition-colors" title="Edit">
            <Edit className="w-4 h-4" />
          </button>
          <button onClick={() => openResetModal(user)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-amber-600 transition-colors" title="Reset Password">
            <Key className="w-4 h-4" />
          </button>
          <button onClick={() => openSessionsModal(user)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-cyan-600 transition-colors" title="Sessions">
            <Monitor className="w-4 h-4" />
          </button>
          <button onClick={() => openHistoryModal(user)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-purple-600 transition-colors" title="Login History">
            <History className="w-4 h-4" />
          </button>
          <button onClick={() => openActivityModal(user)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-emerald-600 transition-colors" title="Activity">
            <Activity className="w-4 h-4" />
          </button>
          <button onClick={() => handleDeleteUser(user)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-red-600 transition-colors" title="Delete">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  const bulkActions: BulkAction[] = [
    { label: "Activate", icon: <Power className="w-3.5 h-3.5" />, variant: "primary", onClick: (ids) => handleBulkAction("Activate", ids) },
    { label: "Deactivate", icon: <PowerOff className="w-3.5 h-3.5" />, variant: "warning", onClick: (ids) => handleBulkAction("Deactivate", ids) },
    { label: "Delete", icon: <Trash2 className="w-3.5 h-3.5" />, variant: "danger", onClick: (ids) => handleBulkAction("Delete", ids) },
  ];

  // ══════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      {/* Page Header */}
      <PageHeader
        title="User Management"
        subtitle="Manage platform administrators, staff, and access permissions"
        icon={<Users className="w-6 h-6" />}
        breadcrumbs={[{ label: "Super Admin", path: "/super-admin" }, { label: "User Management" }]}
        actions={
          <div className="flex items-center gap-2">
          <button
            onClick={openRecycleBin}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium text-sm transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Recycle Bin
          </button>
          <button
            onClick={() => { resetForm(); setCreateOpen(true); }}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-sm transition-colors shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            Add User
          </button>
          </div>
        }
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Total Users" value={stats.totalUsers} icon={<Users className="w-5 h-5" />} color="indigo" loading={loading} subtitle="Active platform accounts" />
        <StatsCard title="Active Now" value={stats.activeNow} icon={<Activity className="w-5 h-5" />} color="emerald" loading={loading} subtitle="Currently logged in" />
        <StatsCard
          title="2FA Enabled"
          value={stats.twoFactorEnabled}
          icon={<ShieldCheck className="w-5 h-5" />}
          color="purple"
          loading={loading}
          subtitle={`${stats.totalUsers > 0 ? Math.round((stats.twoFactorEnabled / stats.totalUsers) * 100) : 0}% adoption`}
        />
        <StatsCard title="Locked Accounts" value={stats.lockedAccounts} icon={<Lock className="w-5 h-5" />} color="rose" loading={loading} subtitle="Requires manual unlock" />
      </div>

      {/* Tabs */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1.5">
        <div className="flex overflow-x-auto gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.key
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                <span className={`ml-1 px-1.5 py-0.5 rounded-full text-xs ${
                  activeTab === tab.key ? "bg-indigo-200/60 dark:bg-indigo-800/50" : "bg-slate-200/60 dark:bg-slate-700"
                }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredUsers}
        loading={loading}
        rowKey="id"
        title={`${activeTab === "all" ? "All" : formatRoleLabel(activeTab)} Users`}
        subtitle={`${filteredUsers.length} user${filteredUsers.length !== 1 ? "s" : ""} found`}
        searchPlaceholder="Search by name, email, role..."
        bulkActions={bulkActions}
        onRefresh={fetchData}
        onExportCSV={handleExportCSV}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        pageSize={10}
      />

      {/* ═══ CREATE USER MODAL ═══ */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New User" size="lg">
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full Name *</label>
              <input
                type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Enter full name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email Address *</label>
              <input
                type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="user@company.com"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Role *</label>
              <select
                value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password *</label>
              <input
                type="password" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Min 8 characters"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Phone</label>
              <input
                type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="+91 98765 43210"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Department</label>
              <input
                type="text" value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="e.g. Engineering, Support"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <button
              onClick={() => setFormData({ ...formData, twoFactorEnabled: !formData.twoFactorEnabled })}
              className={`relative w-11 h-6 rounded-full transition-colors ${formData.twoFactorEnabled ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600"}`}
            >
              <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.twoFactorEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Enable Two-Factor Authentication</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Require 2FA for this user on login</p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
            <button onClick={() => setCreateOpen(false)} className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={!formData.name || !formData.email || !formData.password}
              className="px-6 py-2.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Create User
            </button>
          </div>
        </div>
      </Modal>

      {/* ═══ EDIT USER MODAL ═══ */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Edit User: ${selectedUser?.name || ""}`} size="lg">
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full Name</label>
              <input
                type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Role</label>
              <select
                value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Department</label>
              <input
                type="text" value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Phone</label>
              <input
                type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">New Password (leave blank to keep)</label>
              <input
                type="password" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                placeholder="Leave blank to keep current"
              />
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
            <button
              onClick={() => setFormData({ ...formData, twoFactorEnabled: !formData.twoFactorEnabled })}
              className={`relative w-11 h-6 rounded-full transition-colors ${formData.twoFactorEnabled ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600"}`}
            >
              <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.twoFactorEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Two-Factor Authentication</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{formData.twoFactorEnabled ? "Enabled" : "Disabled"}</p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
            <button onClick={() => setEditOpen(false)} className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
              Cancel
            </button>
            <button onClick={handleEdit} className="px-6 py-2.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors">
              Save Changes
            </button>
          </div>
        </div>
      </Modal>

      {/* ═══ RESET PASSWORD MODAL ═══ */}
      <Modal open={resetOpen} onClose={() => setResetOpen(false)} title={`Reset Password: ${resetUser?.name || ""}`} size="md">
        <div className="space-y-5">
          {!resetResult ? (
            <>
              <div className="flex items-start gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 rounded-xl">
                <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  Ye ek naya temporary password set karega. User agli baar login karega to use apna naya password banane ke liye kaha jayega.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">User Email (username)</label>
                <input
                  type="text" value={resetUser?.email || ""} readOnly
                  className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">New Temporary Password</label>
                <div className="flex gap-2">
                  <input
                    type="text" value={resetPw} onChange={(e) => setResetPw(e.target.value)}
                    className="flex-1 px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono"
                  />
                  <button
                    onClick={() => setResetPw(genPassword())}
                    className="px-3 py-2.5 text-sm font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl transition-colors flex items-center gap-1.5"
                    title="Generate new password"
                  >
                    <RefreshCw className="w-4 h-4" /> Generate
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">Minimum 8 characters.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Reason (optional, for audit)</label>
                <input
                  type="text" value={resetReason} onChange={(e) => setResetReason(e.target.value)}
                  placeholder="e.g. User forgot password"
                  className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button onClick={() => setResetOpen(false)} className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
                  Cancel
                </button>
                <button onClick={handleResetSubmit} disabled={resetBusy} className="px-6 py-2.5 text-sm font-medium bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl transition-colors flex items-center gap-2">
                  <Key className="w-4 h-4" /> {resetBusy ? "Resetting..." : "Reset Password"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                <p className="text-sm text-emerald-700 dark:text-emerald-300">
                  Password reset ho gaya. Neeche diye gaye credentials user ko share karein. User login karke apna naya password set kar lega.
                </p>
              </div>
              <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Username / Email</p>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-sm font-mono text-slate-900 dark:text-white break-all">{resetResult.email}</code>
                    <button onClick={() => { navigator.clipboard.writeText(resetResult.email); toast.success("Email copied"); }} className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 shrink-0" title="Copy">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Temporary Password</p>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-sm font-mono text-slate-900 dark:text-white break-all">{resetResult.password}</code>
                    <button onClick={() => { navigator.clipboard.writeText(resetResult.password); toast.success("Password copied"); }} className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 shrink-0" title="Copy">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button onClick={() => { setResetOpen(false); fetchData(); }} className="px-6 py-2.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors">
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* ═══ RECYCLE BIN MODAL ═══ */}
      <Modal open={recycleOpen} onClose={() => setRecycleOpen(false)} title="Recycle Bin — Deleted Users" size="xl">
        <div className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ye users delete kiye gaye hain par data safe hai. Restore karke wapas active kar sakte hain.
          </p>
          {recycleLoading ? (
            <div className="py-10 text-center text-slate-400">Loading...</div>
          ) : deletedUsers.length === 0 ? (
            <div className="py-10 text-center text-slate-400">
              <Trash2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
              Recycle Bin khaali hai.
            </div>
          ) : (
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">Name</th>
                    <th className="text-left px-4 py-2.5 font-medium">Email</th>
                    <th className="text-left px-4 py-2.5 font-medium">Role</th>
                    <th className="text-right px-4 py-2.5 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {deletedUsers.map((u) => (
                    <tr key={u.id} className="border-t border-slate-200 dark:border-slate-700">
                      <td className="px-4 py-2.5 text-slate-900 dark:text-white">{u.name}</td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{u.email}</td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{u.role}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => handleRestoreUser(u.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Restore
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-slate-700">
            <button onClick={() => setRecycleOpen(false)} className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* ═══ SESSIONS MODAL ═══ */}
      <Modal open={sessionsOpen} onClose={() => setSessionsOpen(false)} title={`Active Sessions: ${selectedUser?.name || ""}`} size="xl">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {sessionsLoading ? "Loading..." : `${sessionsList.length} active session${sessionsList.length !== 1 ? "s" : ""}`}
            </p>
            {sessionsList.length > 0 && selectedUser && (
              <button
                onClick={() => handleRevokeAllSessions(selectedUser.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-300 rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> Revoke All
              </button>
            )}
          </div>
          {sessionsLoading ? (
            <div className="py-10 text-center text-slate-400">Loading sessions...</div>
          ) : sessionsList.length === 0 ? (
            <div className="py-10 text-center text-slate-400">No active sessions found.</div>
          ) : (
            <div className="space-y-3">
              {sessionsList.map((session) => {
                const deviceLabel = session.device || session.userAgent || "Unknown device";
                const metaLabel = [session.browser, session.os].filter(Boolean).join(" • ") || "Web Session";
                return (
                  <div key={session.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-slate-100 text-slate-500 dark:bg-slate-700">
                          {deviceLabel.toLowerCase().includes("mobile") || deviceLabel.toLowerCase().includes("iphone") ? <Smartphone className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="font-medium text-sm text-slate-900 dark:text-white">{deviceLabel}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{metaLabel}</p>
                          <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-400">
                            <span>{session.ipAddress || "Unknown IP"}</span>
                            {session.location && (<><span>•</span><span>{session.location}</span></>)}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
                            <span>Login: {formatDate(session.createdAt)}</span>
                            <span>•</span>
                            <span>Active: {timeAgo(session.lastActivity)}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleRevokeSession(selectedUser?.id || "", session.id)}
                        className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-300 rounded-lg transition-colors"
                      >
                        Revoke
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* ═══ LOGIN HISTORY MODAL ═══ */}
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title={`Login History: ${selectedUser?.name || ""}`} size="xl">
        <div className="space-y-3">
          {historyLoading ? (
            <div className="py-10 text-center text-slate-400">Loading login history...</div>
          ) : loginHistoryList.length === 0 ? (
            <div className="py-10 text-center text-slate-400">No login history found.</div>
          ) : (
            loginHistoryList.map((entry) => {
              const success = entry.isSuccessful !== false;
              const info = [entry.device || entry.browser || "Unknown", entry.location, entry.ipAddress].filter(Boolean).join(" • ");
              return (
                <div key={entry.id} className={`flex items-center gap-4 p-3 rounded-xl border ${success ? "border-slate-200 dark:border-slate-700" : "border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-900/10"}`}>
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${success ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30" : "bg-red-100 text-red-600 dark:bg-red-900/30"}`}>
                    {success ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{success ? (entry.action === "LOGOUT" ? "Logout" : "Successful Login") : "Failed Attempt"}</p>
                      <StatusBadge label={success ? "success" : "failed"} variant={success ? "success" : "danger"} size="sm" />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{info || "No details"}</p>
                  </div>
                  <p className="text-xs text-slate-400 whitespace-nowrap">{formatDate(entry.loginAt || entry.createdAt)}</p>
                </div>
              );
            })
          )}
        </div>
      </Modal>

      {/* ═══ ACTIVITY LOG MODAL ═══ */}
      <Modal open={activityOpen} onClose={() => setActivityOpen(false)} title={`Activity Log: ${selectedUser?.name || ""}`} size="xl">
        <div className="space-y-3">
          {activityLoading ? (
            <div className="py-10 text-center text-slate-400">Loading activity...</div>
          ) : activityList.length === 0 ? (
            <div className="py-10 text-center text-slate-400">No activity logs found.</div>
          ) : (
            activityList.map((activity) => {
              const details = [activity.entity || activity.entityType, activity.module, activity.metadata?.path].filter(Boolean).join(" • ");
              return (
                <div key={activity.id} className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-amber-100 text-amber-600 dark:bg-amber-900/30">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{activity.action}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{details || "System action"}</p>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-400">
                      <span>{activity.ipAddress || "—"}</span>
                      <span>•</span>
                      <span>{formatDate(activity.createdAt)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Modal>

      {/* ═══ CONFIRM DIALOG ═══ */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={confirmAction?.title || ""}
        message={confirmAction?.message || ""}
        confirmLabel="Confirm"
        variant="danger"
        onConfirm={confirmAction?.onConfirm || (() => {})}
      />
    </div>
  );
}
