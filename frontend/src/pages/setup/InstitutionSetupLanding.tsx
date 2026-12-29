import { useNavigate, useParams, Navigate } from "react-router-dom";
import { useState } from "react";
import { Sparkles, CheckCircle2, Clock, LayoutDashboard } from "lucide-react";
import AcademicSetupWizard from "./AcademicSetupWizard";

// ═══════════════════════════════════════════════════════════════════════
// 🧭 Institution Setup Landing — Multi-Tenant Multi-SaaS Phase T2
//
// Shown ONLY to the ADMIN of a non-school tenant (Coaching/College/
// University) right after login, and ONLY while their institution's
// module setup hasn't been done yet (tenant.setupComplete === false,
// decided server-side in auth.service.ts — see LoginPages.tsx).
//
// This never touches School: School ADMINs still go straight to
// /dashboard exactly as before — this route/page is additional, nothing
// existing was changed to make room for it.
//
// Module ASSIGNMENT itself stays a Super-Admin-only action (Module
// Assignment screen) — this page does not grant the tenant admin any new
// permission. It just explains what's happening instead of showing a
// half-empty dashboard, and auto-moves to /dashboard once setup is done.
// ═══════════════════════════════════════════════════════════════════════

const TYPE_LABELS: Record<string, string> = {
  coaching: "Coaching Center",
  college: "College",
  university: "University",
  school: "School",
};

export default function InstitutionSetupLanding() {
  const { type } = useParams<{ type: string }>();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);

  // Only the tenant ADMIN should see this (same role the login redirect
  // targets). Any other role that lands here manually is bounced to "/",
  // which resolves them to their own portal via the normal login/guard
  // flow — this page is never a sensitive-data leak either way, it only
  // reads the already-local tenant type, but keeping this scoped avoids
  // confusing Teacher/Student/Parent users with an Admin-facing screen.
  const userRole = (() => { try { return JSON.parse(localStorage.getItem("user") || "{}")?.role; } catch { return null; } })();
  if (userRole && userRole !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  const typeLabel = TYPE_LABELS[(type || "").toLowerCase()] || "Institution";
  // Coaching, College and University all get the self-service Academic
  // Setup wizard (same component, terminology-driven). School never routes
  // to this page at all, so it's excluded here only for clarity, not
  // because it needs special-casing.
  const isSelfServeType = ["coaching", "college", "university"].includes((type || "").toLowerCase());

  // Re-check status on demand — if the Super Admin has since assigned
  // modules, send the admin straight into their dashboard.
  const recheck = async () => {
    setChecking(true);
    try {
      const stored = localStorage.getItem("tenant");
      const tenant = stored ? JSON.parse(stored) : null;
      // Lightweight: tenant profile already carries terminology/type; a full
      // modules-permitted check happens inside the dashboard itself via
      // ModuleContext, so simply navigating there is enough — if modules
      // are still empty the dashboard will show its own "core only" state,
      // same as any tenant with no modules assigned.
      navigate("/dashboard");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <div className={`max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-sm p-8 ${isSelfServeType ? "" : "text-center"}`}>
        <div className={`w-14 h-14 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center mb-4 ${isSelfServeType ? "" : "mx-auto"}`}>
          <Sparkles className="text-teal-600 dark:text-teal-400" size={26} />
        </div>

        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Welcome to your {typeLabel} ERP
        </h1>

        {isSelfServeType ? (
          <>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">
              Your account and free plan are active. Let's set up your
              academic structure — this takes under a minute. Your
              platform administrator will also finish assigning your modules
              in the background; you don't need to wait for that to start here.
            </p>
            <AcademicSetupWizard />
          </>
        ) : (
          <>
        <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">
          Your account has been created and your free plan is active. Your
          platform administrator is finishing the module setup for your{" "}
          {typeLabel.toLowerCase()} — this takes just a few minutes.
        </p>

        <div className="text-left bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 mb-6 space-y-2">
          <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 size={16} /> Account &amp; free plan activated
          </div>
          <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
            <Clock size={16} /> Modules for your {typeLabel.toLowerCase()} are being set up
          </div>
        </div>

        <button
          onClick={recheck}
          disabled={checking}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium transition-colors"
        >
          <LayoutDashboard size={16} />
          {checking ? "Checking..." : "Go to my dashboard"}
        </button>

        <p className="text-xs text-slate-400 dark:text-slate-500 mt-4">
          You can come back here any time — once setup is complete you'll
          land on your dashboard directly at next login.
        </p>
          </>
        )}
      </div>
    </div>
  );
}
