import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { getFullUrl } from "../../utils/url";
import TenantAgreement, { TENANT_AGREEMENT_VERSION } from "./TenantAgreement";

export default function RegisterSchool() {
  const [schoolName, setSchoolName] = useState("");
  const [type, setType] = useState("School");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [background, setBackground] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [freeTrialBlocked, setFreeTrialBlocked] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [showAgreement, setShowAgreement] = useState(true);
  const [agreementRecorded, setAgreementRecorded] = useState(false);
  const [agreementError, setAgreementError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    setShowAgreement(true);
    setAgreementAccepted(false);
  }, []);

  const handleRegister = async () => {
    if (!schoolName.trim() || !name.trim() || !email.trim()) {
      alert("School Name, Admin Name and Email are required!");
      return;
    }
    if (!agreementAccepted) {
      setShowAgreement(true);
      alert("Please read and accept the YN Software School ERP SaaS Subscription & License Agreement.");
      return;
    }

    try {
      setLoading(true);
      setAgreementError("");
      const formData = new FormData();
      formData.append("schoolName", schoolName.trim());
      formData.append("type", type);
      formData.append("name", name.trim());
      formData.append("email", email.toLowerCase().trim());
      formData.append("phone", phone.trim());
      formData.append("address", address.trim());
      formData.append("agreementAccepted", "true");
      formData.append("agreementVersion", TENANT_AGREEMENT_VERSION);
      if (logo) formData.append("logo", logo);
      if (background) formData.append("background", background);

      const res = await axios.post(getFullUrl("/api/auth/register-tenant"), formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (!res.data?.success) {
        alert(res.data?.message || "Registration failed");
        return;
      }

      const tenantId = res.data?.tenantId;
      if (!tenantId) throw new Error("Registration succeeded but tenant ID was not returned.");

      const agreementToken = res.data?.agreementToken;
      try {
        const agreementRes = await axios.post(getFullUrl("/api/auth/tenant-agreement/accept"), {
          tenantId,
          name: name.trim(),
          email: email.toLowerCase().trim(),
          agreementVersion: TENANT_AGREEMENT_VERSION,
          agreementToken,
        });
        if (!agreementRes.data?.success) throw new Error(agreementRes.data?.message || "Agreement acceptance could not be recorded.");
        setAgreementRecorded(true);
      } catch (agreementErr: any) {
        console.error("TENANT AGREEMENT RECORDING ERROR:", agreementErr);
        setAgreementRecorded(false);
        setAgreementError(agreementErr?.response?.data?.message || agreementErr?.message || "Agreement acceptance could not be recorded.");
      }

      setAdminPassword(res.data?.adminPassword || "");
      if (res.data?.freeTrialBlocked) {
        setFreeTrialBlocked(true);
        setBlockReason(res.data?.blockReason || "Free trial already used");
      }
      setSuccess(true);
    } catch (err: any) {
      console.error("REGISTER ERROR:", err);
      alert(err?.response?.data?.message || err?.message || "Registration Failed ❌");
    } finally {
      setLoading(false);
    }
  };

  const acceptAgreement = () => {
    setAgreementAccepted(true);
    setShowAgreement(false);
  };

  return (
    <div className="register-shell" style={{ display: "flex", minHeight: "100vh", fontFamily: "sans-serif" }}>
      <style>{`
        .register-shell { overflow-x: hidden; }
        .register-panel-brand { box-sizing: border-box; }
        .register-panel-form { box-sizing: border-box; }
        .register-mobile-branding { display: none; }

        @media (min-width: 769px) {
          .register-shell { height: 100vh !important; min-height: 0 !important; overflow: hidden !important; }
          .register-panel-brand { height: 100vh !important; justify-content: center !important; padding: 2vh 28px !important; overflow: hidden; }
          .register-panel-brand img { width: clamp(120px, 24vh, 250px) !important; margin-bottom: 1.5vh !important; }
          .register-panel-brand h1 { font-size: clamp(28px, 5.4vh, 50px) !important; margin-bottom: 1vh !important; }
          .register-panel-brand > p { font-size: clamp(14px, 2.4vh, 21px) !important; }
          .register-panel-brand > div:nth-of-type(1) { margin-top: 2vh !important; gap: 1.5vh !important; }
          .register-panel-brand > div:nth-of-type(1) div { font-size: clamp(12px, 2.1vh, 18px) !important; line-height: 1.35 !important; }
          .register-panel-brand > div:nth-of-type(1) > div:first-child { font-size: clamp(14px, 2.7vh, 22px) !important; }
          .register-panel-brand > div:last-child { margin-top: 2.5vh !important; font-size: clamp(11px, 1.9vh, 16px) !important; }
          .register-panel-form { height: 100vh !important; overflow: hidden !important; padding: 1.5vh 4vw !important; justify-content: center !important; }
          .register-panel-form h2 { font-size: clamp(20px, 3.6vh, 30px) !important; margin-bottom: 0.3vh !important; }
          .register-panel-form > p:first-of-type { font-size: clamp(12px, 2vh, 17px) !important; margin-bottom: 1vh !important; }
          .register-section-title { font-size: clamp(14px, 2.3vh, 19px) !important; margin: 0.6vh 0 1vh !important; padding-bottom: 0.4vh !important; }
          .register-row { margin-bottom: 1.1vh !important; }
          .register-label { font-size: clamp(12px, 2vh, 16px) !important; margin-bottom: 0.4vh !important; }
          .register-input { padding: 0.9vh 12px !important; font-size: clamp(13px, 2.1vh, 17px) !important; }
          .register-file { font-size: clamp(12px, 1.9vh, 15px) !important; }
          .register-info { font-size: clamp(12px, 1.9vh, 15px) !important; padding: 0.8vh 12px !important; margin: 1vh 0 !important; }
          .register-legal { margin: 0.8vh 0 1.2vh !important; padding: 1.1vh 14px !important; }
          .register-legal div { font-size: clamp(11.5px, 1.8vh, 15px) !important; line-height: 1.4 !important; margin-top: 0.4vh !important; }
          .register-legal div:first-child { font-size: clamp(13px, 2.1vh, 17px) !important; }
          .register-legal button { font-size: clamp(12px, 2vh, 16px) !important; padding: 0.8vh 14px !important; margin-top: 0.8vh !important; }
          .register-primary { padding: 1.3vh !important; font-size: clamp(14px, 2.3vh, 19px) !important; }
          .register-panel-form > p:last-of-type { font-size: clamp(12px, 2vh, 16px) !important; margin-top: 1vh !important; }
        }

        @media (max-width: 768px) {
          .register-shell {
            display: block !important;
            min-height: 100dvh !important;
            background: #f8fafc !important;
          }

          .register-panel-brand {
            width: 100% !important;
            min-height: auto !important;
            padding: 24px 20px 76px !important;
            justify-content: flex-start !important;
            border-radius: 0 0 32px 32px;
            box-sizing: border-box !important;
          }

          .register-panel-brand img {
            width: 112px !important;
            margin: 0 auto 8px !important;
          }

          .register-panel-brand h1 {
            font-size: 28px !important;
            margin: 0 0 5px !important;
          }

          .register-panel-brand p {
            font-size: 14px !important;
            margin: 0 !important;
          }

          .register-panel-brand > div:last-child {
            margin-top: 12px !important;
            font-size: 11px !important;
          }

          .register-panel-form {
            width: calc(100% - 24px) !important;
            margin: -46px auto 0 !important;
            position: relative !important;
            z-index: 2 !important;
            padding: 22px 16px 30px !important;
            border-radius: 24px !important;
            background: rgba(255,255,255,.98) !important;
            box-shadow: 0 12px 35px rgba(15,23,42,.12) !important;
            box-sizing: border-box !important;
            justify-content: flex-start !important;
          }

          .register-panel-form > h2 {
            font-size: 24px !important;
            line-height: 1.2 !important;
            margin: 0 0 5px !important;
          }

          .register-panel-form > p:first-of-type {
            margin: 0 0 22px !important;
            font-size: 13px !important;
          }

          .register-section-title {
            font-size: 17px !important;
            margin: 0 0 14px !important;
            padding-bottom: 8px !important;
          }

          .register-row {
            flex-direction: column !important;
            gap: 13px !important;
            margin-bottom: 13px !important;
          }

          .register-row > * {
            width: 100% !important;
            flex: 1 1 auto !important;
          }

          .register-label {
            font-size: 13px !important;
            margin-bottom: 6px !important;
          }

          .register-input {
            min-height: 48px !important;
            padding: 12px 13px !important;
            font-size: 15px !important;
            border-radius: 11px !important;
            background: #fff !important;
          }

          .register-info {
            padding: 12px 13px !important;
            margin: 14px 0 20px !important;
            font-size: 12px !important;
            line-height: 1.55 !important;
            border-radius: 11px !important;
          }

          .register-legal {
            margin-top: 14px !important;
            padding: 14px !important;
            border-radius: 13px !important;
          }

          .register-legal button {
            width: 100% !important;
            min-height: 44px !important;
          }

          .register-primary {
            min-height: 50px !important;
            margin-top: 4px !important;
            border-radius: 12px !important;
            font-size: 15px !important;
          }

          .register-file {
            width: 100% !important;
            min-height: 48px !important;
            padding: 9px !important;
            box-sizing: border-box !important;
            border: 1px dashed #cbd5e1 !important;
            border-radius: 11px !important;
            background: #f8fafc !important;
          }

          .register-success {
            padding: 8px 0 !important;
          }
        }

        @media (max-width: 380px) {
          .register-panel-form {
            width: calc(100% - 16px) !important;
            padding: 20px 13px 26px !important;
          }
          .register-panel-brand { padding-left: 14px !important; padding-right: 14px !important; }
          .register-panel-brand h1 { font-size: 25px !important; }
        }
      `}</style>

      <div className="register-panel-brand" style={{ width: "35%", background: "linear-gradient(135deg, #8A2BE2, #00C6FF, #1E90FF)", color: "white", display: "flex", flexDirection: "column", justifyContent: "flex-start", alignItems: "center", padding: "28px 28px 20px" }}>
        <img src="/ynlogo.png" alt="YN Software logo" style={{ width: "260px", maxWidth: "90%", marginBottom: "14px" }} />
        <h1 style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", fontSize: "50px", fontWeight: "bold", marginBottom: "12px", textAlign: "center" }}>School ERP</h1>
        <p style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", fontSize: "21px", opacity: 0.95, textAlign: "center", maxWidth: "380px" }}>Register your school and get 14 days free trial!</p>
        <div style={{ marginTop: "26px", width: "100%", maxWidth: "400px", display: "flex", flexDirection: "column", gap: "16px", textAlign: "left" }}>
          <div style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", fontSize: "22px", fontWeight: 700 }}>About YN-School ERP</div>
          <div style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", fontSize: "18px", lineHeight: 1.5 }}>One platform to manage admissions, attendance, fees, exams, library, transport and HR for your school.</div>
          {["One single cost. All modules included, no extra charges.", "Student, Teacher and Principal portals included.", "Get notified when a new portal is released.", "Secure cloud platform with 24/7 support."].map((t) => (
            <div key={t} style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", display: "flex", gap: "8px", fontSize: "18px", lineHeight: 1.4 }}><span style={{ fontWeight: 700, color: "#ffffff" }}>✓</span><span style={{ color: "#ffffff" }}>{t}</span></div>
          ))}
        </div>
        <div style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", marginTop: "30px", fontSize: "16px", textAlign: "center" }}><b style={{ color: "#ffffff" }}>YN Software</b><br />Owned &amp; developed by Yogashwer Nath Sharma</div>
      </div>

      <div className="register-panel-form" style={{ width: "65%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "40px 60px", background: "#fff" }}>
        {success ? (
          <div className="register-success" style={{ textAlign: "center", maxWidth: "520px", margin: "0 auto" }}>
            <div style={{ width: "60px", height: "60px", borderRadius: "50%", background: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 15px", fontSize: "28px", color: "#fff" }}>✓</div>
            <h2 style={{ fontSize: "24px", marginBottom: "10px" }}>🎉 Registration Successful!</h2>
            <p style={{ fontSize: "16px", color: "#64748b", marginBottom: "20px" }}>{freeTrialBlocked ? <>Your school has been registered. <b style={{ color: "#f59e0b" }}>⚠️ Free trial not available: {blockReason}</b><br />Please purchase a plan after login.</> : <>Your school has been registered with a <b>14-day free trial</b>.</>}</p>
            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px", padding: "15px", marginBottom: "15px", textAlign: "left" }}>
              <p style={{ fontSize: "15px", color: "#166534" }}><b>Login Credentials:</b></p>
              <p style={{ fontSize: "16px" }}>📧 Email: <b>{email}</b></p>
              <p style={{ fontSize: "16px" }}>🔑 Password: <b>{adminPassword}</b></p>
              <p style={{ fontSize: "14px", color: "#64748b" }}>⚠️ Please change your password after first login.</p>
            </div>
            <div style={{ background: agreementRecorded ? "#eff6ff" : "#fff7ed", border: `1px solid ${agreementRecorded ? "#bfdbfe" : "#fed7aa"}`, borderRadius: "10px", padding: "12px", marginBottom: "20px", textAlign: "left", fontSize: "14px", color: agreementRecorded ? "#1e40af" : "#9a3412" }}>{agreementRecorded ? `✓ SaaS Agreement v${TENANT_AGREEMENT_VERSION} accepted and recorded for this tenant.` : `⚠ ${agreementError || "Agreement acceptance record is pending."}`}</div>
            <button className="register-primary" onClick={() => navigate("/")} style={primaryButton}>Go to Login →</button>
          </div>
        ) : (
          <>
            <h2 style={{ marginBottom: "4px", fontSize: "26px", color: "#1e293b" }}>Register Your School</h2>
            <p style={{ marginBottom: "20px", fontSize: "16px", color: "#64748b" }}>Get started with 14 days free trial</p>
            <h4 className="register-section-title" style={sectionTitle}>Basic Information</h4>
            <div className="register-row" style={rowStyle}><Field label="School / Institute Name" required value={schoolName} onChange={setSchoolName} placeholder="e.g. Delhi Public School" flex={2} /><div style={{ flex: 1 }}><label className="register-label" style={labelStyle}>Type <span style={{ color: "red" }}>*</span></label><select className="register-input" value={type} onChange={e => setType(e.target.value)} style={inputStyle}><option>School</option><option>College</option><option>Institute</option><option>Coaching</option></select></div></div>
            <div className="register-row" style={rowStyle}><Field label="Admin Name" required value={name} onChange={setName} placeholder="e.g. Rajesh Kumar" /><Field label="Phone" value={phone} onChange={setPhone} placeholder="+91 98765 43210" /></div>
            <div className="register-row" style={rowStyle}><Field label="Email" required value={email} onChange={setEmail} placeholder="admin@school.com" type="email" /><Field label="Address" value={address} onChange={setAddress} placeholder="Full address..." /></div>
            <div className="register-info" style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "8px", padding: "8px 12px", margin: "16px 0", fontSize: "14px", color: "#1e40af" }}>ℹ️ Default password: <b>123456</b> | Role: <b>Admin</b>. Change password after first login.</div>
            <h4 className="register-section-title" style={sectionTitle}>Branding (Optional)</h4>
            <div className="register-row" style={rowStyle}><div style={{ flex: 1 }}><label className="register-label" style={labelStyle}>School Logo</label><input className="register-file" type="file" accept="image/*" onChange={e => setLogo(e.target.files?.[0] || null)} /></div><div style={{ flex: 1 }}><label className="register-label" style={labelStyle}>Background Image</label><input className="register-file" type="file" accept="image/*" onChange={e => setBackground(e.target.files?.[0] || null)} /></div></div>
            <div className="register-legal" style={{ marginTop: "12px", marginBottom: "14px", padding: "14px", border: "2px solid #4f46e5", background: "#eef2ff", borderRadius: "10px" }}>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#312e81" }}>🔐 Legal Agreement Required</div>
              <div style={{ fontSize: "14px", lineHeight: 1.6, color: "#3730a3", marginTop: "6px" }}>Before creating a tenant, the authorized institution representative must review and accept the <b>YN Software School ERP SaaS Subscription &amp; License Agreement</b> (Version {TENANT_AGREEMENT_VERSION}).</div>
              <button type="button" onClick={() => setShowAgreement(true)} style={{ marginTop: "10px", border: "none", background: "#4338ca", color: "#fff", fontWeight: 700, borderRadius: "7px", padding: "8px 12px", cursor: "pointer" }}>{agreementAccepted ? "✓ Agreement Accepted · Review Again" : "Open & Review Full Agreement"}</button>
              <div style={{ marginTop: "7px", fontSize: "13px", color: "#475569" }}>Software owner: <b>Yogashwer Nath Sharma · YN Software</b>. Source-code ownership is not transferred by subscription.</div>
            </div>
            <button className="register-primary" onClick={handleRegister} disabled={loading || !agreementAccepted} style={{ ...primaryButton, background: loading || !agreementAccepted ? "#94a3b8" : primaryButton.background, cursor: loading || !agreementAccepted ? "not-allowed" : "pointer" }}>{loading ? "Registering..." : "Register School 🚀"}</button>
            <p style={{ textAlign: "center", marginTop: "14px", fontSize: "16px", color: "#64748b" }}>Already have an account? <span onClick={() => navigate("/")} style={{ color: "#1E90FF", fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}>Login</span></p>
          </>
        )}
      </div>
      {showAgreement && !success && <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(15,23,42,.78)", padding: "14px", overflowY: "auto", display: "flex", alignItems: "center", justifyContent: "center" }}><TenantAgreement onClose={() => setShowAgreement(false)} onAccept={acceptAgreement} /></div>}
    </div>
  );
}

function Field({ label, required, value, onChange, placeholder, type = "text", flex = 1 }: { label: string; required?: boolean; value: string; onChange: (v: string) => void; placeholder: string; type?: string; flex?: number }) {
  return <div style={{ flex }}><label className="register-label" style={labelStyle}>{label} {required && <span style={{ color: "red" }}>*</span>}</label><input className="register-input" type={type} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} style={inputStyle} /></div>;
}

const inputStyle: React.CSSProperties = { width: "100%", padding: "10px 12px", border: "1px solid #e2e8f0", borderRadius: "8px", fontSize: "16px", outline: "none", boxSizing: "border-box" };
const labelStyle: React.CSSProperties = { display: "block", marginBottom: "4px", fontSize: "15px", fontWeight: 500, color: "#374151" };
const rowStyle: React.CSSProperties = { display: "flex", gap: "12px", marginBottom: "12px" };
const sectionTitle: React.CSSProperties = { fontSize: "17px", fontWeight: 600, color: "#1e293b", marginBottom: "10px", marginTop: "8px", borderBottom: "1px solid #e2e8f0", paddingBottom: "4px" };
const primaryButton: React.CSSProperties = { width: "100%", padding: "13px", borderRadius: "8px", background: "linear-gradient(135deg, #8A2BE2, #1E90FF)", color: "#fff", fontSize: "18px", fontWeight: 600, border: "none", cursor: "pointer" };
