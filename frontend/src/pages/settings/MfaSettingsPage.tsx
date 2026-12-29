import React, { useState, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { ShieldCheck, CheckCircle, XCircle, Loader2 } from "lucide-react";

const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

interface Toast { id: number; type: "success" | "error"; message: string; }

// Real TOTP MFA setup/disable — Phase 4 Hardening follow-up ("God Mode
// MFA" was previously just a stored flag, never actually enforced).
// Reachable at /settings/mfa. Works for ANY authenticated user (Super
// Admin or tenant user) — the backend gate applies the same way to both.
const MfaSettingsPage: React.FC = () => {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const [enabled, setEnabled] = useState<boolean>(!!user.twoFactorEnabled);
  const [step, setStep] = useState<"idle" | "setup" | "done">("idle");
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const startSetup = async () => {
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/api/auth/mfa/setup`, {}, getAuthHeaders());
      if (res.data.success) {
        setQrCodeDataUrl(res.data.data.qrCodeDataUrl);
        setSecret(res.data.data.secret);
        setStep("setup");
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to start MFA setup."); }
    finally { setLoading(false); }
  };

  const verifySetup = async () => {
    if (!code.trim()) { showToast("error", "Enter the 6-digit code."); return; }
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/api/auth/mfa/verify-setup`, { token: code.trim() }, getAuthHeaders());
      if (res.data.success) {
        showToast("success", "Two-factor authentication enabled.");
        const u = JSON.parse(localStorage.getItem("user") || "{}");
        localStorage.setItem("user", JSON.stringify({ ...u, twoFactorEnabled: true }));
        setEnabled(true);
        setStep("done");
        setCode("");
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Invalid code."); }
    finally { setLoading(false); }
  };

  const disable = async () => {
    if (!password.trim()) { showToast("error", "Enter your password to disable MFA."); return; }
    if (!confirm("Disable two-factor authentication?")) return;
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/api/auth/mfa/disable`, { password: password.trim() }, getAuthHeaders());
      if (res.data.success) {
        showToast("success", "Two-factor authentication disabled.");
        const u = JSON.parse(localStorage.getItem("user") || "{}");
        localStorage.setItem("user", JSON.stringify({ ...u, twoFactorEnabled: false }));
        setEnabled(false);
        setStep("idle");
        setPassword("");
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to disable MFA."); }
    finally { setLoading(false); }
  };

  return (
    <div className="p-6 max-w-xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><ShieldCheck className="w-5 h-5 text-primary-600" /></div>
        Two-Factor Authentication
      </h1>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        {enabled && step !== "setup" ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">✅ Two-factor authentication is <b>enabled</b> on your account. Every login now asks for a code from your authenticator app.</p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Enter your password to disable</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <button onClick={disable} disabled={loading} className="px-5 py-2.5 bg-red-600 text-white text-sm font-medium rounded-xl hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />} Disable Two-Factor Authentication
            </button>
          </div>
        ) : step === "setup" ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-gray-600">Scan this QR code with Google Authenticator, Microsoft Authenticator, or Authy:</p>
            {qrCodeDataUrl && <img src={qrCodeDataUrl} alt="MFA QR code" className="mx-auto w-48 h-48 border border-gray-200 rounded-xl p-2" />}
            <p className="text-xs text-gray-400">Can't scan? Enter this key manually: <span className="font-mono text-gray-600 break-all">{secret}</span></p>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && verifySetup()}
              placeholder="Enter 6-digit code to confirm"
              maxLength={6}
              className="w-full text-center tracking-[0.5em] text-xl px-3 py-3 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500"
            />
            <div className="flex items-center justify-center gap-3">
              <button onClick={() => setStep("idle")} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
              <button onClick={verifySetup} disabled={loading} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
                {loading && <Loader2 className="w-4 h-4 animate-spin" />} Confirm & Enable
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">Two-factor authentication is currently <b>disabled</b>. Enable it to require a code from an authenticator app on every login, in addition to your password.</p>
            <button onClick={startSetup} disabled={loading} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />} Set Up Two-Factor Authentication
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MfaSettingsPage;
