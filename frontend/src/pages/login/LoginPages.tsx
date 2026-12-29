
import { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useModules } from "../../context/ModuleContext";

import { getFullUrl } from "../../utils/url";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [googleReady, setGoogleReady] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaError, setMfaError] = useState("");
  const navigate = useNavigate();
  const { refreshModules } = useModules();

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
    const handleKeydown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "+" || e.key === "-" || e.key === "=" || e.key === "0")) e.preventDefault();
    };
    const meta = document.querySelector('meta[name="viewport"]');
    const originalContent = meta?.getAttribute("content") || "";
    if (meta) meta.setAttribute("content", "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no");
    document.addEventListener("wheel", handleWheel, { passive: false });
    document.addEventListener("keydown", handleKeydown);
    return () => {
      document.removeEventListener("wheel", handleWheel);
      document.removeEventListener("keydown", handleKeydown);
      if (meta) meta.setAttribute("content", originalContent);
    };
  }, []);

  const otherProducts = [
    "📚 YN Library Management",
    "💰 YN Fee Manager",
    "🚌 YN Transport Tracker",
    "📊 YN Analytics Dashboard",
    "📝 YN Online Exam Portal",
    "👨🏫 YN HR & Payroll",
  ];

  const getDeviceFingerprint = (): string => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    ctx?.fillText("fingerprint", 10, 10);
    const canvasData = canvas.toDataURL();
    const data = [navigator.userAgent, navigator.language, screen.width + "x" + screen.height, screen.colorDepth, new Date().getTimezoneOffset(), navigator.hardwareConcurrency || "unknown", canvasData.slice(0, 50)].join("|");
    let hash = 0;
    for (let i = 0; i < data.length; i++) { const char = data.charCodeAt(i); hash = ((hash << 5) - hash) + char; hash |= 0; }
    return "FP-" + Math.abs(hash).toString(36);
  };

  // Shared response handler — used by BOTH password login and Google
  // Sign-In, since the backend returns the exact same shape for either.
  const handleAuthResponse = (res: any) => {
      // Real TOTP MFA — account has completed setup, needs the 6-digit
      // code from the authenticator app before any tokens are issued.
      if (res.data?.mfaRequired) {
        setMfaToken(res.data.mfaToken);
        return;
      }
      if (res.data?.subscriptionExpired) {
        localStorage.setItem("token", res.data?.token || "");
        localStorage.setItem("user", JSON.stringify(res.data?.data || {}));
        localStorage.setItem("tenant", JSON.stringify(res.data?.tenant || {}));
        localStorage.setItem("subscriptionExpired", "true");
        // Force an immediate re-fetch — same-tab localStorage writes don't fire "storage",
        // so without this the sidebar would wait for the 1s background poll (or a refresh).
        refreshModules();
        navigate("/subscription-expired");
        return;
      }
      localStorage.removeItem("portalConfig"); // never reuse a previous user's portal
      localStorage.setItem("token", res.data?.token || res.data?.data?.token || "");
      localStorage.setItem("user", JSON.stringify(res.data?.data || {}));
      // Store tenant data (with logo) for TenantContext
      if (res.data?.tenant) {
        localStorage.setItem("tenant", JSON.stringify({ ...res.data.tenant, logo: res.data.tenant.logoUrl || "" }));
      }
      // Store portal config for PortalContext
      if (res.data?.portal) {
        localStorage.setItem("portalConfig", JSON.stringify(res.data.portal));
      }
      localStorage.removeItem("subscriptionExpired");
      refreshModules();
      if (res.data?.forcePasswordChange) {
        navigate("/change-password");
      } else {
        // Role-based redirect
        const userData = res.data?.data || {};
        const role = userData.role;
        const tenantData = res.data?.tenant;
        // 🧭 Multi-Tenant Multi-SaaS Phase T2 — ADMIN of a non-school tenant
        // whose module setup isn't done yet lands on a type-aware setup
        // page instead of a half-empty dashboard. School ADMINs (and every
        // other role/tenant) are untouched — this condition is simply false
        // for them, so they fall through to the exact same logic as before.
        if (role === "ADMIN" && tenantData?.type && String(tenantData.type).toLowerCase() !== "school" && tenantData?.setupComplete === false) {
          navigate(`/setup/${String(tenantData.type).toLowerCase()}`);
          return;
        }
        // Use portal config homeRoute if available, else fallback
        const portal = res.data?.portal;
        if (portal?.homeRoute) {
          navigate(portal.homeRoute);
        } else {
          // Fallback role-based redirect
          if (role === "SUPER_ADMIN") navigate("/super-admin/dashboard");
          else if (role === "STUDENT") navigate("/student-portal");
          else navigate("/dashboard");
        }
      }
  };

  const handleLogin = async () => {
    try {
      setLoading(true);
      const res = await axios.post(getFullUrl("/api/auth/login"), { email: email.toLowerCase().trim(), password, rememberMe }, { headers: { "X-Device-Fingerprint": getDeviceFingerprint() } });
      handleAuthResponse(res);
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || "Login Failed ❌");
    } finally {
      setLoading(false);
    }
  };

  // Google Sign-In — the Identity Services script (loaded below) calls this
  // with a credential containing a verified Google ID token. Backend
  // verifies it and signs in an EXISTING user with that email.
  const handleGoogleCredential = async (credentialResponse: any) => {
    try {
      setLoading(true);
      const res = await axios.post(getFullUrl("/api/auth/google"), { idToken: credentialResponse?.credential, rememberMe }, { headers: { "X-Device-Fingerprint": getDeviceFingerprint() } });
      handleAuthResponse(res);
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || "Google sign-in failed ❌");
    } finally {
      setLoading(false);
    }
  };

  const handleMfaVerify = async () => {
    if (!mfaCode.trim()) { setMfaError("Enter the 6-digit code."); return; }
    setMfaError("");
    try {
      setLoading(true);
      const res = await axios.post(getFullUrl("/api/auth/mfa/verify"), { mfaToken, totpCode: mfaCode.trim(), rememberMe }, { headers: { "X-Device-Fingerprint": getDeviceFingerprint() } });
      setMfaToken(null);
      setMfaCode("");
      handleAuthResponse(res);
    } catch (err: any) {
      setMfaError(err?.response?.data?.message || "Invalid code. Please try again.");
    } finally { setLoading(false); }
  };

  // Load the Google Identity Services script once and render its button
  // into #google-signin-btn. Skips entirely (no button shown, no error)
  // when VITE_GOOGLE_CLIENT_ID isn't configured for this build — "Login
  // with Google" is additive, never required.
  useEffect(() => {
    const clientId = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    const existing = document.getElementById("google-identity-script");
    const renderButton = () => {
      const google = (window as any).google;
      if (!google?.accounts?.id) return;
      google.accounts.id.initialize({ client_id: clientId, callback: handleGoogleCredential });
      const container = document.getElementById("google-signin-btn");
      if (container) {
        container.innerHTML = "";
        google.accounts.id.renderButton(container, { theme: "outline", size: "large", width: 352, text: "continue_with" });
      }
      setGoogleReady(true);
    };
    if (existing) { renderButton(); return; }
    const script = document.createElement("script");
    script.id = "google-identity-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = renderButton;
    document.body.appendChild(script);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rememberMe]);

  // Real TOTP MFA step — a separate, minimal screen shown instead of the
  // full login page once the backend says the account needs a code from
  // the authenticator app. Kept as an early return so the large existing
  // login JSX below is never touched/restructured.
  if (mfaToken) {
    return (
      <div style={{ height: "100vh", width: "100vw", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #1e293b, #312e81)" }}>
        <div style={{ width: 380, background: "#fff", borderRadius: 20, padding: "32px 34px", boxShadow: "0 25px 60px rgba(0,0,0,0.3)", textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🔐</div>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: "#1e293b", marginBottom: 6 }}>Two-Factor Authentication</h2>
          <p style={{ fontSize: 13, color: "#64748b", marginBottom: 18 }}>Enter the 6-digit code from your authenticator app.</p>
          <input
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value.replace(/\\D/g, "").slice(0, 6))}
            onKeyDown={(e) => e.key === "Enter" && handleMfaVerify()}
            placeholder="000000"
            maxLength={6}
            style={{ width: "100%", textAlign: "center", letterSpacing: 6, fontSize: 22, padding: "12px 0", border: "1.5px solid #e2e8f0", borderRadius: 10, marginBottom: 12, background: "#f8fafc", color: "#0f172a" }}
            autoFocus
          />
          {mfaError && <p style={{ color: "#dc2626", fontSize: 12, marginBottom: 10 }}>{mfaError}</p>}
          <button onClick={handleMfaVerify} disabled={loading} style={{ width: "100%", padding: 13, borderRadius: 10, background: loading ? "#999" : "linear-gradient(135deg, #6366f1, #8b5cf6)", color: "#fff", fontSize: 15, fontWeight: 600, border: "none", cursor: loading ? "not-allowed" : "pointer", marginBottom: 10 }}>
            {loading ? "Verifying…" : "Verify"}
          </button>
          <span onClick={() => { setMfaToken(null); setMfaCode(""); setMfaError(""); }} style={{ fontSize: 12, color: "#6366f1", cursor: "pointer", fontWeight: 600 }}>Back to login</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @keyframes ticker {
          0% { transform: translateX(0); }
          100% { transform: translateX(-100%); }
        }
        * { margin: 0; padding: 0; }

        .page-bg {
          height: 100vh;
          width: 100vw;
          overflow: hidden;
          font-family: 'Segoe UI', sans-serif;
          background-image: url('/school-bg.jpg');
          background-size: cover;
          background-position: center;
          position: relative;
          display: flex;
          align-items: center;
          padding-top: 38px;
          padding-bottom: 8px;
          box-sizing: border-box;
        }

        .page-bg::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, rgba(15,23,42,0.82), rgba(49,46,129,0.70) 55%, rgba(30,58,138,0.62));
          z-index: 1;
        }

        .ticker-strip {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 38px;
          background: linear-gradient(90deg, #1e293b, #312e81);
          display: flex;
          align-items: center;
          overflow: hidden;
          z-index: 100;
        }

        .ticker-scroll {
          display: inline-block;
          white-space: nowrap;
          animation: ticker 25s linear infinite;
          padding-left: 100%;
        }

        .login-card {
          position: relative;
          z-index: 10;
          width: 420px;
          margin-left: 40px;
          background: #ffffff;
          border-radius: 20px;
          padding: 30px 34px 22px;
          box-sizing: border-box;
          box-shadow: 0 25px 60px rgba(0,0,0,0.3);
          display: flex;
          flex-direction: column;
          align-items: center;
          max-height: calc(100vh - 58px);
        }

        .right-content {
          position: relative;
          z-index: 2;
          margin-left: 50px;
          margin-right: 30px;
          max-width: 880px;
        }

        .form-input {
          width: 100%;
          padding: 13px 14px 13px 42px;
          border: 1.5px solid #e2e8f0;
          border-radius: 10px;
          font-size: 14px;
          outline: none;
          box-sizing: border-box;
          background: #f8fafc;
          color: #1e293b;
          transition: border-color 0.2s;
        }
        .form-input:focus {
          border-color: #6366f1;
          box-shadow: 0 0 0 4px rgba(99,102,241,0.15);
          background: #ffffff;
        }

        @keyframes fadeUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        .login-card { animation: fadeUp 0.5s ease-out both; border: 1px solid rgba(255,255,255,0.6); box-shadow: 0 30px 70px rgba(2,6,23,0.45), 0 0 0 1px rgba(99,102,241,0.08) !important; }
        .login-card h1 { background: linear-gradient(135deg, #1e1b4b, #4f46e5); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: 0.3px; }
        .form-input { color-scheme: light; background: #f1f5f9 !important; color: #0f172a !important; border: 1.5px solid #e2e8f0; transition: border-color 0.2s, box-shadow 0.2s, background 0.2s; }
        .form-input::placeholder { color: #94a3b8; }
        .form-input:-webkit-autofill { -webkit-box-shadow: 0 0 0 100px #f1f5f9 inset !important; -webkit-text-fill-color: #0f172a !important; }
        .login-card button { transition: transform 0.15s ease, box-shadow 0.2s ease, background 0.2s ease; }
        .login-card button:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 8px 20px rgba(99,102,241,0.35); }
        .login-card button:active:not(:disabled) { transform: translateY(0); }
        .right-content { animation: fadeUp 0.7s ease-out both; }
        .right-content h2 { text-shadow: 0 2px 12px rgba(0,0,0,0.35); }
        .page-bg::after { content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none;
          background-image: radial-gradient(rgba(255,255,255,0.10) 1.2px, transparent 1.2px), radial-gradient(circle at 80% 20%, rgba(99,102,241,0.35), transparent 45%), radial-gradient(circle at 15% 90%, rgba(236,72,153,0.18), transparent 40%);
          background-size: 26px 26px, 100% 100%, 100% 100%; }
        .rc-sec { font-size: clamp(12px, 2.1vh, 21px); font-weight: 700; color: #fff; margin: 1.6vh 0 0.9vh; letter-spacing: 0.3px; }
        .rc-features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1vh 10px; }
        .rc-feature { display: flex; gap: 10px; align-items: flex-start; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 1.1vh 12px; }
        .rc-feature .ic { width: clamp(28px, 4.6vh, 46px); height: clamp(28px, 4.6vh, 46px); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: clamp(14px, 2.2vh, 22px); flex-shrink: 0; }
        .rc-feature h4 { color: #fff; font-size: clamp(12px, 1.9vh, 19px); font-weight: 600; margin-bottom: 2px; }
        .rc-feature p { color: rgba(255,255,255,0.88); font-size: clamp(10.5px, 1.5vh, 15px); line-height: 1.3; }
        .modules-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 0.9vh 8px; }
        .module-tile { display: flex; flex-direction: column; align-items: center; gap: 0.5vh; padding: 0.9vh 4px; border-radius: 12px; background: rgba(255,255,255,0.10); border: 1px solid rgba(255,255,255,0.18); transition: transform .2s, background .2s; }
        .module-tile:hover { transform: translateY(-3px); background: rgba(255,255,255,0.18); }
        .module-icon { width: clamp(26px, 4.6vh, 48px); height: clamp(26px, 4.6vh, 48px); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: clamp(14px, 2.5vh, 26px); box-shadow: 0 5px 12px rgba(0,0,0,0.25); }
        .module-tile span { color: #fff; font-size: clamp(10.5px, 1.4vh, 14.5px); font-weight: 600; text-align: center; line-height: 1.15; }
        .why-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        .why-item { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 1vh 11px; transition: transform .2s, background .2s; }
        .why-item:hover { transform: translateY(-2px); background: rgba(255,255,255,0.14); }
        .why-item b { display: block; color: #fff; font-size: clamp(11.5px, 1.7vh, 17px); margin-bottom: 2px; }
        .why-item span { display: block; color: rgba(255,255,255,0.85); font-size: clamp(10px, 1.4vh, 14.5px); line-height: 1.3; }
        .rc-secure { margin-top: 1.2vh; display: flex; align-items: center; gap: 10px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 0.9vh 14px; color: #FFE866; font-size: clamp(12px, 2vh, 19px); font-weight: 600; border-color: rgba(255,214,10,0.45); }
        .rc-secure b { color: #FFD60A; font-size: clamp(14px, 2.4vh, 24px); font-weight: 800; text-shadow: 0 1px 6px rgba(0,0,0,0.5); }

        @media (min-width: 1101px) {
          .login-card { padding: 2vh 30px 1.5vh !important; margin-top: 0 !important; }
          .login-card img { width: clamp(80px, 14vh, 140px) !important; }
          .login-card h1 { font-size: clamp(18px, 3vh, 24px) !important; }
          .login-card > p:first-of-type { font-size: clamp(11px, 1.7vh, 14px) !important; margin-bottom: 1vh !important; white-space: nowrap; }
          .login-card > div[style*="position: relative"] { margin-bottom: 1.4vh !important; }
          .login-card .form-input { padding-top: 1.5vh !important; padding-bottom: 1.5vh !important; font-size: clamp(13px, 2vh, 16px) !important; }
          .login-card > div[style*="space-between"] { margin-bottom: 1.6vh !important; font-size: clamp(11px, 1.8vh, 14px) !important; }
          .login-card > button { padding: 1.4vh !important; font-size: clamp(13px, 2.1vh, 17px) !important; }
          .login-card > div[style*="margin: 16px 0"] { margin: 1.4vh 0 !important; }
          .login-card > div[style*="gap: 28px"] { margin-top: 1.5vh !important; }
          .login-card > div[style*="gap: 28px"] p { font-size: clamp(9px, 1.4vh, 11px) !important; }
          .login-card > div[style*="gap: 28px"] div { font-size: clamp(14px, 2.2vh, 20px) !important; }
          .login-card > p:last-of-type { margin-top: 1vh !important; font-size: clamp(9px, 1.4vh, 11px) !important; }
        }

        .rc-secure:not(.rc-backup) { background: linear-gradient(90deg, rgba(255,214,10,0.28), rgba(255,214,10,0.10)) !important; border: 1.5px solid #FFD60A !important; box-shadow: 0 0 14px rgba(255,214,10,0.35); }
        .rc-backup { margin-top: 0.8vh; background: linear-gradient(90deg, rgba(255,214,10,0.28), rgba(255,214,10,0.10)) !important; border: 1.5px solid #FFD60A !important; box-shadow: 0 0 14px rgba(255,214,10,0.35); color: #FFF3A3 !important; font-weight: 600; font-size: clamp(12px, 2vh, 19px) !important; }
        .rc-backup b { color: #FFD60A !important; font-size: clamp(14px, 2.4vh, 24px) !important; font-weight: 800; }
        .right-content .rc-secure, .right-content .rc-secure b { font-size: clamp(13px, 2.2vh, 21px) !important; line-height: 1.3; }
        .right-content .rc-secure { padding: 1vh 14px !important; }
        .why-grid .why-item:first-child { background: linear-gradient(135deg, rgba(34,197,94,0.55), rgba(16,185,129,0.30)) !important; border: 1.5px solid #4ade80 !important; box-shadow: 0 0 12px rgba(74,222,128,0.35); }
        .why-grid .why-item:first-child b { color: #ffffff; }
        .why-grid .why-item:nth-child(2) { background: linear-gradient(135deg, rgba(239,68,68,0.60), rgba(220,38,38,0.32)) !important; border: 1.5px solid #f87171 !important; box-shadow: 0 0 12px rgba(248,113,113,0.40); }
        .why-grid .why-item:nth-child(2) b { color: #ffffff; }
        .why-grid .why-item:nth-child(3) { background: linear-gradient(135deg, rgba(234,179,8,0.60), rgba(202,138,4,0.32)) !important; border: 1.5px solid #facc15 !important; box-shadow: 0 0 12px rgba(250,204,21,0.40); }
        .why-grid .why-item:nth-child(3) b { color: #ffffff; }
        .why-grid .why-item:nth-child(4) { background: linear-gradient(135deg, rgba(14,165,233,0.60), rgba(56,189,248,0.32)) !important; border: 1.5px solid #38bdf8 !important; box-shadow: 0 0 12px rgba(56,189,248,0.40); }
        .why-grid .why-item:nth-child(4) b { color: #ffffff; }
        @media (min-width: 1101px) {
          .login-card { width: 480px !important; padding-left: 38px !important; padding-right: 38px !important; }
          .right-content { margin-left: 40px !important; margin-right: 24px !important; }
        }
        @media (max-width: 1100px) {
          .right-content { display: none !important; }
          .login-card { margin: 0 auto !important; }
          .page-bg {
            height: auto !important;
            min-height: 100vh;
            min-height: 100dvh;
            overflow-x: hidden !important;
            overflow-y: auto !important;
            align-items: flex-start !important;
            padding-top: 58px !important;
            padding-bottom: 24px;
            background-attachment: scroll;
          }
          .login-card { max-height: none !important; }
        }
        @media (max-width: 480px) {
          .login-card { width: 90% !important; margin: 0 auto !important; padding: 28px 20px 20px !important; }
        }
      `}</style>

      <div className="page-bg">

        {/* Ticker */}
        <div className="ticker-strip">
          <div className="ticker-scroll">
            {otherProducts.map((p, i) => (
              <span key={i} style={{ marginRight: 50, fontSize: 13, fontWeight: 500, color: "#fff", letterSpacing: 0.5 }}>
                {p}{i < otherProducts.length - 1 && <span style={{ margin: "0 18px", opacity: 0.4 }}>|</span>}
              </span>
            ))}
          </div>
        </div>

        {/* ===== LOGIN CARD (floating) ===== */}
        <div className="login-card">

          <img src="/ynlogo.png" alt="YN Software" style={{ width: 130, marginBottom: 0, marginTop:0 }} />
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "#1e293b", marginTop: 0 , marginBottom:2}}>YN-School ERP</h1>
          <p style={{ fontSize: 12, color: "#64748b", marginBottom: 5 }}>Manage your school digitally with YN-UDP</p>

          {/* Email */}
          <div style={{ position: "relative", width: "100%", marginBottom: 14 }}>
            <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 16, color: "#94a3b8" }}>✉</span>
            <input className="form-input" type="email" placeholder="Enter Email" value={email} onChange={(e) => setEmail(e.target.value.trimStart())} />
          </div>

          {/* Password */}
          <div style={{ position: "relative", width: "100%", marginBottom: 14 }}>
            <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 16, color: "#94a3b8" }}>🔒</span>
            <input className="form-input" type={showPassword ? "text" : "password"} placeholder="Enter Password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleLogin()} style={{ paddingRight: 42 }} />
            <span onClick={() => setShowPassword(!showPassword)} style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", cursor: "pointer", fontSize: 16, color: "#94a3b8" }}>
              {showPassword ? "🙈" : "👁"}
            </span>
          </div>

          {/* Remember + Forgot */}
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", marginBottom: 18, fontSize: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 5, color: "#475569", cursor: "pointer" }}>
              <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} /> Remember Me
            </label>
            <span onClick={() => navigate("/forgot-password")} style={{ color: "#6366f1", cursor: "pointer", fontWeight: 600 }}>Forgot Password?</span>
          </div>

          {/* Login Btn */}
          <button onClick={handleLogin} disabled={loading} style={{ width: "100%", padding: 13, borderRadius: 10, background: loading ? "#999" : "linear-gradient(135deg, #6366f1, #8b5cf6)", color: "#fff", fontSize: 15, fontWeight: 600, border: "none", cursor: loading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            📥 {loading ? "Logging in..." : "Login"}
          </button>

          {/* Google Sign-In — populated by the Identity Services script when
              VITE_GOOGLE_CLIENT_ID is configured; otherwise stays empty. */}
          <div id="google-signin-btn" style={{ width: "100%", marginTop: 10, display: "flex", justifyContent: "center" }} />

          {/* OR */}
          <div style={{ display: "flex", alignItems: "center", width: "100%", margin: "16px 0" }}>
            <div style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
            <span style={{ padding: "0 10px", color: "#94a3b8", fontSize: 12 }}>OR</span>
            <div style={{ flex: 1, height: 1, background: "#e2e8f0" }} />
          </div>

          {/* Register */}
          <button onClick={() => navigate("/register-school")} style={{ width: "100%", padding: 12, borderRadius: 10, background: "transparent", color: "#6366f1", fontSize: 14, fontWeight: 600, border: "2px solid #6366f1", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            🏫 Register Your School
          </button>

          {/* Trust */}
          <div style={{ display: "flex", justifyContent: "center", gap: 28, marginTop: 18 }}>
            <div style={{ textAlign: "center" }}><div style={{ fontSize: 18 }}>🛡️</div><p style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>Secure<br/>Platform</p></div>
            <div style={{ textAlign: "center" }}><div style={{ fontSize: 18 }}>☁️</div><p style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>Cloud<br/>Based</p></div>
            <div style={{ textAlign: "center" }}><div style={{ fontSize: 18 }}>🎧</div><p style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>24/7<br/>Support</p></div>
          </div>

          <p style={{ fontSize: 10, color: "#94a3b8", marginTop: 12 }}>© 2025 YN Software. All rights reserved.</p>
        </div>

        {/* ===== RIGHT — Features (floating text) ===== */}
        <div className="right-content">
          <h2 style={{ fontSize: "clamp(22px, 4.4vh, 42px)", fontWeight: 700, color: "#fff", lineHeight: 1.2, marginBottom: 6 }}>A Complete Digital Solution for Modern Schools</h2>
          <div style={{ width: 50, height: 4, background: "#6366f1", borderRadius: 2, marginBottom: 12 }} />
          <p style={{ fontSize: "clamp(12px, 1.9vh, 18px)", color: "rgba(255,255,255,0.95)", lineHeight: 1.4 }}>YN-School ERP manages admissions, attendance, fees, exams, library, transport and HR on a single platform. Reduce paperwork and errors, save time and money, and grow with software that keeps evolving alongside your school.</p>

          <div className="rc-sec">Why schools choose us</div>
          <div className="rc-features">
            <div className="rc-feature"><div className="ic" style={{ background: "#6366f1" }}>👥</div><div><h4>Smart Administration</h4><p>Automate admissions, attendance, fees, examinations and more.</p></div></div>
            <div className="rc-feature"><div className="ic" style={{ background: "#3b82f6" }}>💬</div><div><h4>Better Learning</h4><p>Digital classrooms, e-learning, assignments and performance tracking.</p></div></div>
            <div className="rc-feature"><div className="ic" style={{ background: "#22c55e" }}>📊</div><div><h4>Real-Time Insights</h4><p>Powerful reports and analytics for better decision making.</p></div></div>
          </div>

          <div className="rc-sec">All modules included in one price</div>
          <div className="modules-grid">
            {[
              { icon: "👨‍🎓", label: "Student Portal", bg: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
              { icon: "👩‍🏫", label: "Teacher Portal", bg: "linear-gradient(135deg,#3b82f6,#06b6d4)" },
              { icon: "🏛️", label: "Principal Module", bg: "linear-gradient(135deg,#f59e0b,#ef4444)" },
              { icon: "💰", label: "Fee Manager", bg: "linear-gradient(135deg,#22c55e,#16a34a)" },
              { icon: "📚", label: "Library", bg: "linear-gradient(135deg,#ec4899,#8b5cf6)" },
              { icon: "🚌", label: "Transport", bg: "linear-gradient(135deg,#f97316,#eab308)" },
              { icon: "📝", label: "Online Exams", bg: "linear-gradient(135deg,#0ea5e9,#6366f1)" },
              { icon: "📊", label: "Analytics", bg: "linear-gradient(135deg,#14b8a6,#3b82f6)" },
              { icon: "👨‍💼", label: "HR & Payroll", bg: "linear-gradient(135deg,#a855f7,#ec4899)" },
              { icon: "📅", label: "Attendance", bg: "linear-gradient(135deg,#10b981,#3b82f6)" },
              { icon: "🎓", label: "Admissions", bg: "linear-gradient(135deg,#f43f5e,#f59e0b)" },
              { icon: "🔔", label: "Notifications", bg: "linear-gradient(135deg,#eab308,#f97316)" },
            ].map((m) => (
              <div className="module-tile" key={m.label}><div className="module-icon" style={{ background: m.bg }}>{m.icon}</div><span>{m.label}</span></div>
            ))}
          </div>

          <div className="rc-sec">Our promise</div>
          <div className="why-grid">
            <div className="why-item"><b>💰 One Single Cost</b><span>Every module is included in one price. No extra charges for any module.</span></div>
            <div className="why-item"><b>🎓 All Portals Included</b><span>Admin, Principal, Teacher and Student portals in one plan.</span></div>
            <div className="why-item"><b>🔔 New Portals, Instantly</b><span>When a new portal is released, you get a notification to start using it.</span></div>
            <div className="why-item"><b>🚀 Future-ready</b><span>Cloud based with regular updates and no hidden or upgrade costs.</span></div>
          </div>

          <div className="rc-secure"><span style={{ fontSize: 20 }}>🛡️</span><div><b>Your data is safe with us.</b> We use enterprise-grade security to protect your information.</div></div>

          <div className="rc-secure rc-backup"><span style={{ fontSize: 20 }}>💾</span><div><b>Automatic Data Backup:</b> Daily, Weekly, Monthly and Yearly backups keep your school data safe.</div></div>
        </div>

      </div>
    </>
  );
}
