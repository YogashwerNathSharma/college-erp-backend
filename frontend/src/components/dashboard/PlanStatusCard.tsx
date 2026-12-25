import { useEffect, useState, type ReactNode } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { CalendarClock, AlertTriangle } from "lucide-react";

import { getFullUrl } from "../../utils/url";

interface SubscriptionData {
  id: string;
  startDate: string;
  endDate: string;
  status: string;
  plan?: { name?: string; durationDays?: number } | null;
}

/**
 * Thin dashboard strip (tenant-only — Super Admin has no plan of their own,
 * they can access everything) showing the current subscription plan and
 * how many days are left before it expires, with a button on the SAME
 * strip to go buy/renew a plan. Fetches GET /api/subscriptions/tenant/:tenantId
 * (same endpoint the Subscriptions page uses) — the single source of truth
 * for plan status, same data the backend's own expiry check
 * (subscriptionCheckMiddleware) relies on, so this strip never disagrees
 * with what actually gets enforced.
 */
type PlanStatusCardProps = {
  // Extra controls (e.g. academic session picker, Customize button) rendered
  // inline on this same strip, to the right of the plan info.
  extra?: ReactNode;
};
export default function PlanStatusCard({ extra }: PlanStatusCardProps) {
  const [sub, setSub] = useState<SubscriptionData | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSubscription = async () => {
      try {
        const token = localStorage.getItem("token");
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        const tenantId = user?.tenantId;
        if (!tenantId) {
          setLoading(false);
          return;
        }
        const res = await axios.get(
          getFullUrl(`/api/subscriptions/tenant/${tenantId}`),
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setSub(res.data?.data || null);
      } catch (err) {
        console.log("Plan status fetch error:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchSubscription();
  }, []);

  if (loading) {
    return (
      <div className="rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2.5 shadow-sm bg-white dark:bg-slate-800 animate-pulse">
        <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/3"></div>
      </div>
    );
  }

  // No active plan at all — most urgent state.
  if (!sub) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-full border border-red-200 dark:border-red-900/50 px-3 py-1.5 shadow-sm bg-red-50 dark:bg-red-950/30">
        <div className="flex items-center gap-1.5 min-w-0">
          <AlertTriangle size={14} className="text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-xs font-semibold text-red-700 dark:text-red-400 truncate">
            No Active Plan — purchase a plan to keep using all features.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-none">
          {extra}
        <button
          onClick={() => navigate("/subscriptions/plans")}
          className="shrink-0 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-full px-3 py-1.5 text-[11px] transition-colors"
        >
          Purchase Plan
        </button>
        </div>
      </div>
    );
  }

  const endDate = new Date(sub.endDate);
  const now = new Date();
  const daysRemaining = Math.ceil((endDate.getTime() - now.getTime()) / 86400000);
  const isExpired = daysRemaining <= 0;
  const isNearExpiry = !isExpired && daysRemaining <= 7;

  // Default/healthy state is the requested "blue strip"; urgent states keep
  // their semantic amber/red so an expiring or expired plan still stands out.
  const stripBorder = isExpired
    ? "border-red-200 dark:border-red-900/50"
    : isNearExpiry
    ? "border-amber-200 dark:border-amber-900/50"
    : "border-blue-200 dark:border-blue-900/50";
  const stripBg = isExpired
    ? "bg-red-50 dark:bg-red-950/30"
    : isNearExpiry
    ? "bg-amber-50 dark:bg-amber-950/30"
    : "bg-blue-50 dark:bg-blue-950/30";
  const iconColor = isExpired
    ? "text-red-600 dark:text-red-400"
    : isNearExpiry
    ? "text-amber-600 dark:text-amber-400"
    : "text-blue-600 dark:text-blue-400";
  const textColor = isExpired
    ? "text-red-700 dark:text-red-400"
    : isNearExpiry
    ? "text-amber-700 dark:text-amber-400"
    : "text-blue-700 dark:text-blue-400";
  const btnColor = isExpired
    ? "bg-red-600 hover:bg-red-700"
    : isNearExpiry
    ? "bg-amber-600 hover:bg-amber-700"
    : "bg-blue-600 hover:bg-blue-700";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-full border ${stripBorder} px-3 py-1.5 shadow-sm ${stripBg}`}>
      <div className="flex items-center gap-1.5 min-w-0">
        <CalendarClock size={14} className={`${iconColor} shrink-0`} />
        <span className="text-xs font-bold text-slate-800 dark:text-white shrink-0">
          {sub.plan?.name || "Current Plan"}
        </span>
        {isExpired ? (
          <span className={`text-xs font-semibold ${textColor} truncate`}>
            ⚠️ Expired — renew now to restore full access
          </span>
        ) : (
          <span className={`text-xs ${isNearExpiry ? `font-semibold ${textColor}` : "text-slate-600 dark:text-slate-300"} truncate`}>
            · {daysRemaining} day{daysRemaining === 1 ? "" : "s"} left · expires{" "}
            {endDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 flex-none">
        {extra}
      <button
        onClick={() => navigate("/subscriptions/plans")}
        className={`shrink-0 font-semibold rounded-full px-3 py-1.5 text-[11px] transition-colors text-white ${btnColor}`}
      >
        {isExpired || isNearExpiry ? "Renew Plan" : "View Plans"}
      </button>
      </div>
    </div>
  );
}
