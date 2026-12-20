import { useEffect, useState } from "react";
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
 * Dashboard card showing the tenant's current subscription plan and how
 * many days are left before it expires, plus a button to buy/renew a plan.
 * Fetches GET /api/subscriptions/tenant/:tenantId (same endpoint the
 * Subscriptions page uses) — the single source of truth for plan status,
 * same data the backend's own expiry check (subscriptionCheckMiddleware)
 * relies on, so this card never disagrees with what actually gets enforced.
 */
export default function PlanStatusCard() {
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
      <div className="rounded-2xl border border-slate-200 p-6 shadow-sm bg-white animate-pulse">
        <div className="h-6 bg-slate-200 rounded w-1/2 mb-3"></div>
        <div className="h-4 bg-slate-100 rounded w-3/4"></div>
      </div>
    );
  }

  // No active plan at all — most urgent state.
  if (!sub) {
    return (
      <div className="rounded-2xl border border-red-200 p-6 shadow-sm bg-red-50">
        <div className="flex items-center gap-2 mb-2">
          <AlertTriangle size={20} className="text-red-600" />
          <h3 className="text-lg font-bold text-red-700">No Active Plan</h3>
        </div>
        <p className="text-sm text-red-600 mb-4">
          You don't have an active subscription plan. Purchase a plan to keep using all features.
        </p>
        <button
          onClick={() => navigate("/subscriptions/plans")}
          className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg px-4 py-2 text-sm transition-colors"
        >
          Purchase New Plan
        </button>
      </div>
    );
  }

  const endDate = new Date(sub.endDate);
  const now = new Date();
  const daysRemaining = Math.ceil((endDate.getTime() - now.getTime()) / 86400000);
  const isExpired = daysRemaining <= 0;
  const isNearExpiry = !isExpired && daysRemaining <= 7;

  const cardBorder = isExpired ? "border-red-200" : isNearExpiry ? "border-amber-200" : "border-slate-200";
  const cardBg = isExpired ? "bg-red-50" : isNearExpiry ? "bg-amber-50" : "bg-white";

  return (
    <div className={`rounded-2xl border ${cardBorder} p-6 shadow-sm ${cardBg}`}>
      <div className="flex items-center gap-2 mb-2">
        <CalendarClock size={20} className={isExpired ? "text-red-600" : isNearExpiry ? "text-amber-600" : "text-indigo-600"} />
        <h3 className="text-lg font-bold text-slate-800">
          {sub.plan?.name || "Current Plan"}
        </h3>
      </div>

      {isExpired ? (
        <p className="text-sm font-semibold text-red-600 mb-4">
          ⚠️ Your plan has expired. Renew now to restore full access.
        </p>
      ) : (
        <p className={`text-sm mb-4 ${isNearExpiry ? "text-amber-700 font-semibold" : "text-slate-600"}`}>
          {daysRemaining} day{daysRemaining === 1 ? "" : "s"} remaining — expires on{" "}
          {endDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
        </p>
      )}

      <button
        onClick={() => navigate("/subscriptions/plans")}
        className={`w-full font-semibold rounded-lg px-4 py-2 text-sm transition-colors text-white ${
          isExpired
            ? "bg-red-600 hover:bg-red-700"
            : isNearExpiry
            ? "bg-amber-600 hover:bg-amber-700"
            : "bg-indigo-600 hover:bg-indigo-700"
        }`}
      >
        Purchase New Plan
      </button>
    </div>
  );
}
