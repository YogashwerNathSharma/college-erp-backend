
import React, { useState, useEffect } from "react";
import { API_BASE_URL } from "../../config/api";
import axios from "axios";
import { getFullUrl } from "../../utils/url";
import toast from "react-hot-toast";
import { printDocument } from "../../utils/print";

const API = `${API_BASE_URL}/api`;

interface FeeSettings {
  general: {
    fineAfterDays: number;
    gracePeriod: number;
    roundingOff: boolean;
    defaultPaymentMode: string;
    enableOnlinePayment: boolean;
    enableSmsReminder: boolean;
  };
  receipt: {
    receiptPrefix: string;
    showSchoolLogo: boolean;
    showStudentPhoto: boolean;
    receiptNote: string;
    receiptDesign: "classic" | "modern" | "custom";
    receiptBgLevel: number;
    customTemplateId: string | null;
  };
  paymentModes: Record<string, boolean>;
}

const DEFAULT_SETTINGS: FeeSettings = {
  general: {
    fineAfterDays: 0,
    gracePeriod: 0,
    roundingOff: false,
    defaultPaymentMode: "CASH",
    enableOnlinePayment: false,
    enableSmsReminder: false,
  },
  receipt: {
    receiptPrefix: "RCP",
    showSchoolLogo: true,
    showStudentPhoto: false,
    receiptNote: "This is a computer generated receipt.",
    receiptDesign: "classic",
    receiptBgLevel: 40,
    customTemplateId: null,
  },
  paymentModes: {
    CASH: true,
    ONLINE: true,
    UPI: true,
    CHEQUE: true,
    BANK_TRANSFER: true,
    DD: true,
  },
};

const TABS = [
  { key: "general", label: "General Settings" },
  { key: "receipt", label: "Receipt Settings" },
  { key: "paymentModes", label: "Payment Modes" },
];

const FeeSettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState("general");
  const [settings, setSettings] = useState<FeeSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Payment mode dropdown: master list (abhi khaali) — khaali ho to built-in modes dikhte hain
  const [masterPaymentModes] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/fees/settings`);
      if (res.data.success && res.data.data) {
        setSettings({
          general: { ...DEFAULT_SETTINGS.general, ...res.data.data.general },
          receipt: { ...DEFAULT_SETTINGS.receipt, ...res.data.data.receipt },
          paymentModes: { ...DEFAULT_SETTINGS.paymentModes, ...res.data.data.paymentModes },
        });
      }
    } catch (e) {
      // Use defaults if API fails
      console.error("Using default settings");
    } finally { setLoading(false); }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await axios.put(`${API}/fees/settings`, settings);
      if (res.data.success) {
        toast.success("Settings saved successfully");
        // Also save to localStorage as backup
        localStorage.setItem("feeSettings", JSON.stringify(settings));
      }
    } catch (error: any) {
      // Fallback: save to localStorage
      localStorage.setItem("feeSettings", JSON.stringify(settings));
      toast.success("Settings saved locally");
    } finally { setSaving(false); }
  };

  const updateGeneral = (key: string, value: any) => {
    setSettings((prev) => ({
      ...prev,
      general: { ...prev.general, [key]: value },
    }));
  };

  // Sample receipt — chuna hua design dekhne ke liye (kuch save nahi hota)
  const previewReceipt = (design: "classic" | "modern") => {
    printDocument("fee_receipt", {
      _design: design,
      _bgLevel: settings.receipt.receiptBgLevel ?? 40,
      receiptNo: "RCP/2026/00063", paymentDate: new Date().toISOString(),
      studentName: "VARSHA", admissionNo: "656", fatherName: "NARENDRA KUMAR",
      className: "VIII", section: "A", rollNumber: "38", session: "2026-27", method: "CASH",
      amount: 2350, feePeriod: "July 2026 to September 2026 (Full)",
      feeItems: [{ name: "July 2026 - Tuition Fee", amount: 950 }, { name: "August 2026 - Tuition Fee", amount: 950 }, { name: "September 2026 - Tuition Fee", amount: 450 }],
      monthLines: [
        { month: "July 2026", heads: [{ name: "Tuition Fee", amount: 950 }], fee: 950, discount: 0, net: 950, paidBefore: 500, paidNow: 450, balance: 0, status: "PAID" },
        { month: "August 2026", heads: [{ name: "Tuition Fee", amount: 950 }], fee: 950, discount: 0, net: 950, paidBefore: 0, paidNow: 950, balance: 0, status: "PAID" },
        { month: "September 2026", heads: [{ name: "Tuition Fee", amount: 950 }], fee: 950, discount: 0, net: 950, paidBefore: 0, paidNow: 950, balance: 0, status: "PAID" },
      ],
      annualFee: 11400, annualDiscount: 300, totalPaidTillDate: 5400, annualBalance: 5700,
    });
  };

  const updateReceipt = (key: string, value: any) => {
    setSettings((prev) => ({
      ...prev,
      receipt: { ...prev.receipt, [key]: value },
    }));
  };

  // ─── Custom (YN-UDP) receipt designs ───
  const [customReceiptTemplates, setCustomReceiptTemplates] = useState<
    { id: string; name: string; canvasJSON?: { elements?: any[]; pageBg?: string } | null; pageWidth?: number; pageHeight?: number }[]
  >([]);
  const [customReceiptAvailable, setCustomReceiptAvailable] = useState(true);

  useEffect(() => {
    axios
      .get(`${API}/fees/design-templates?type=receipt`)
      .then((res) => setCustomReceiptTemplates(res.data?.data || []))
      .catch(() => setCustomReceiptAvailable(false));
  }, []);

  const openReceiptDesigner = async () => {
    try {
      const res = await axios.get(`${API}/fees/designer-session-token`);
      const token = res.data?.data?.token;
      // Dev mode -> local yn-udp dev server; a real build (Render) -> the deployed yn-udp service.
      const designerUrl = import.meta.env.VITE_YN_UDP_URL || (import.meta.env.DEV ? "http://localhost:5173" : "https://yn-udp.onrender.com");
      window.open(token ? `${designerUrl}?token=${encodeURIComponent(token)}` : designerUrl, "_blank");
    } catch {
      toast.error("Could not reach the Template Designer. Is it running (yn-udp)?");
    }
  };

  const togglePaymentMode = (mode: string) => {
    setSettings((prev) => ({
      ...prev,
      paymentModes: { ...prev.paymentModes, [mode]: !prev.paymentModes[mode] },
    }));
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Fee Settings</h1>
          <p className="text-sm text-gray-500 mt-1">Configure fee module settings</p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 font-medium flex items-center gap-2"
        >
          {saving ? (
            <><div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div> Saving...</>
          ) : (
            "💾 Save Settings"
          )}
        </button>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        <div className="flex border-b border-gray-200">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-5 py-3 text-sm font-medium transition-colors border-b-2 ${
                activeTab === tab.key
                  ? "border-primary-600 text-primary-600 bg-primary-50/50"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {/* General Settings */}
          {activeTab === "general" && (
            <div className="space-y-6">
              <div className="border border-gray-200 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-4">Late Fee Settings</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Apply Fine After (Days)</label>
                    <input type="number" value={settings.general.fineAfterDays} onChange={(e) => updateGeneral("fineAfterDays", Number(e.target.value))} min={0} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500" />
                    <p className="text-xs text-gray-400 mt-1">0 = No fine</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Grace Period (Days)</label>
                    <input type="number" value={settings.general.gracePeriod} onChange={(e) => updateGeneral("gracePeriod", Number(e.target.value))} min={0} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500" />
                    <p className="text-xs text-gray-400 mt-1">Days after due date before fine starts</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Default Payment Mode</label>
                  <select value={settings.general.defaultPaymentMode} onChange={(e) => updateGeneral("defaultPaymentMode", e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500">
                    {masterPaymentModes.length > 0 ? masterPaymentModes.map(pm => <option key={pm.id} value={pm.name}>{pm.name}</option>) : <>
                    <option value="CASH">Cash</option><option value="ONLINE">Online</option>
                    <option value="UPI">UPI</option><option value="CHEQUE">Cheque</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option></>}
                  </select>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Rounding Off</p>
                    <p className="text-xs text-gray-400">Round amounts to nearest integer</p>
                  </div>
                  <button onClick={() => updateGeneral("roundingOff", !settings.general.roundingOff)} className={`relative w-11 h-6 rounded-full transition-colors ${settings.general.roundingOff ? "bg-primary-600" : "bg-gray-300"}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings.general.roundingOff ? "translate-x-5" : ""}`}></span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Enable Online Payment</p>
                    <p className="text-xs text-gray-400">Allow parents to pay fees online</p>
                  </div>
                  <button onClick={() => updateGeneral("enableOnlinePayment", !settings.general.enableOnlinePayment)} className={`relative w-11 h-6 rounded-full transition-colors ${settings.general.enableOnlinePayment ? "bg-primary-600" : "bg-gray-300"}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings.general.enableOnlinePayment ? "translate-x-5" : ""}`}></span>
                  </button>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Enable SMS Reminder</p>
                    <p className="text-xs text-gray-400">Auto-send SMS before due date</p>
                  </div>
                  <button onClick={() => updateGeneral("enableSmsReminder", !settings.general.enableSmsReminder)} className={`relative w-11 h-6 rounded-full transition-colors ${settings.general.enableSmsReminder ? "bg-primary-600" : "bg-gray-300"}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings.general.enableSmsReminder ? "translate-x-5" : ""}`}></span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Receipt Settings */}
          {activeTab === "receipt" && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Design</label>
                <p className="text-xs text-gray-400 mb-2">Choose which design prints for every fee receipt. Click "Save Settings" after changing.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                  {([
                    { key: "classic", title: "Classic", desc: "Simple black & white receipt (current design)" },
                    { key: "modern", title: "Modern Design", desc: "Coloured receipt with student photo, QR code & thank-you note" },
                    { key: "custom", title: "Custom (YN-UDP)", desc: "Pick a design you created yourself in the Template Designer" },
                  ] as const).map((d) => {
                    const on = (settings.receipt.receiptDesign || "classic") === d.key;
                    return (
                      <div key={d.key} onClick={() => updateReceipt("receiptDesign", d.key)} className={`cursor-pointer rounded-lg border-2 p-3 transition-colors ${on ? "border-primary-600 bg-primary-50" : "border-gray-200 hover:border-gray-300"}`}>
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-bold text-gray-800">{d.title}</p>
                          <span className={`w-4 h-4 rounded-full border-2 ${on ? "border-primary-600 bg-primary-600" : "border-gray-300"}`}></span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{d.desc}</p>
                        {d.key !== "custom" && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); if (d.key === "classic" || d.key === "modern") previewReceipt(d.key); }} className="mt-2 px-3 py-1 text-xs font-medium rounded border border-gray-300 text-gray-700 hover:bg-white">
                            Preview
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {(settings.receipt.receiptDesign || "classic") === "custom" && customReceiptAvailable && (
                <div className="max-w-2xl p-3 bg-gray-50 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-gray-700">Your Custom Receipt Designs</label>
                    <button type="button" onClick={openReceiptDesigner} className="text-xs font-medium text-primary-600 hover:underline">
                      Open Template Designer ↗
                    </button>
                  </div>
                  {customReceiptTemplates.length === 0 ? (
                    <p className="text-xs text-gray-400">
                      No saved receipt designs yet. Open the Template Designer, create a "Fee Receipt" design and save it — it'll show up here.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {customReceiptTemplates.map((tpl) => {
                        const selected = settings.receipt.customTemplateId === tpl.id;
                        const elements = tpl.canvasJSON?.elements || [];
                        const w = tpl.pageWidth || 595, h = tpl.pageHeight || 420;
                        return (
                          <div
                            key={tpl.id}
                            onClick={() => updateReceipt("customTemplateId", tpl.id)}
                            className={`cursor-pointer rounded-lg border-2 p-1.5 ${selected ? "border-primary-600" : "border-gray-200 hover:border-gray-300"}`}
                          >
                            <div className="w-full h-16 bg-white rounded-md overflow-hidden flex items-center justify-center">
                              {elements.length > 0 ? (
                                <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
                                  <rect x={0} y={0} width={w} height={h} fill={tpl.canvasJSON?.pageBg || "#ffffff"} />
                                  {elements.map((el: any) => {
                                    const key = el.id || Math.random();
                                    if (el.type === "rect") return (
                                      <rect key={key} x={el.x} y={el.y} width={el.width} height={el.height}
                                        fill={el.fill === "transparent" ? "none" : el.fill || "none"}
                                        stroke={el.stroke === "transparent" ? "none" : el.stroke}
                                        strokeWidth={el.strokeWidth || 0} rx={el.borderRadius || 0} opacity={el.opacity ?? 1} />
                                    );
                                    if (el.type === "line") return (
                                      <line key={key} x1={el.x} y1={el.y} x2={(el.x || 0) + (el.width || 0)} y2={el.y}
                                        stroke={el.stroke || "#333"} strokeWidth={el.strokeWidth || 1} opacity={el.opacity ?? 1} />
                                    );
                                    if (el.type === "text" || el.type === "field") return (
                                      <text key={key} x={el.x} y={(el.y || 0) + (el.fontSize || 12)}
                                        fontSize={el.fontSize || 12} fontWeight={el.fontWeight || "normal"}
                                        fill={el.color || "#333"} textAnchor={el.textAlign === "center" ? "middle" : el.textAlign === "right" ? "end" : "start"}
                                        opacity={el.opacity ?? 1}>
                                        {String(el.text || "").slice(0, 60)}
                                      </text>
                                    );
                                    return null;
                                  })}
                                </svg>
                              ) : (
                                <span className="text-[10px] text-gray-300">No preview</span>
                              )}
                            </div>
                            <p className="text-[10px] font-medium text-gray-700 text-center line-clamp-1 mt-1">{tpl.name}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {!settings.receipt.customTemplateId && (
                    <p className="text-xs text-amber-600 mt-2">
                      Pick a design above, then click "Save Settings" — until then, receipts keep printing with the Classic design.
                    </p>
                  )}
                </div>
              )}

              {(settings.receipt.receiptDesign || "classic") === "modern" && (
                <div className="max-w-2xl p-3 bg-gray-50 rounded-lg border">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-sm font-medium text-gray-700">Background Colour (Modern Design)</label>
                    <span className="text-sm font-bold text-primary-700">{settings.receipt.receiptBgLevel ?? 40}%</span>
                  </div>
                  <input type="range" min={0} max={100} step={10} value={settings.receipt.receiptBgLevel ?? 40}
                    onChange={(e) => updateReceipt("receiptBgLevel", Number(e.target.value))} className="w-full accent-primary-600" />
                  <div className="flex justify-between text-[11px] text-gray-500 mt-1">
                    <button type="button" onClick={() => updateReceipt("receiptBgLevel", 0)} className="hover:underline">No background (0%)</button>
                    <button type="button" onClick={() => updateReceipt("receiptBgLevel", 40)} className="hover:underline">Light (40%)</button>
                    <button type="button" onClick={() => updateReceipt("receiptBgLevel", 100)} className="hover:underline">Full colour (100%)</button>
                  </div>
                  <div className="flex items-center gap-2 mt-2">
                    <button type="button" onClick={() => previewReceipt("modern")} className="px-3 py-1 text-xs font-medium rounded border border-gray-300 text-gray-700 hover:bg-white">Preview</button>
                    <p className="text-xs text-gray-400">Less colour saves printer ink. Click "Save Settings" after changing.</p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Prefix</label>
                <input type="text" value={settings.receipt.receiptPrefix} onChange={(e) => updateReceipt("receiptPrefix", e.target.value)} className="w-full max-w-xs border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500" placeholder="e.g. RCP" />
                <p className="text-xs text-gray-400 mt-1">Receipt format: PREFIX/YEAR/XXXXX</p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Show School Logo</p>
                    <p className="text-xs text-gray-400">Display logo in receipt header</p>
                  </div>
                  <button onClick={() => updateReceipt("showSchoolLogo", !settings.receipt.showSchoolLogo)} className={`relative w-11 h-6 rounded-full transition-colors ${settings.receipt.showSchoolLogo ? "bg-primary-600" : "bg-gray-300"}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings.receipt.showSchoolLogo ? "translate-x-5" : ""}`}></span>
                  </button>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Show Student Photo</p>
                    <p className="text-xs text-gray-400">Display student photo in receipt</p>
                  </div>
                  <button onClick={() => updateReceipt("showStudentPhoto", !settings.receipt.showStudentPhoto)} className={`relative w-11 h-6 rounded-full transition-colors ${settings.receipt.showStudentPhoto ? "bg-primary-600" : "bg-gray-300"}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${settings.receipt.showStudentPhoto ? "translate-x-5" : ""}`}></span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Note</label>
                <textarea value={settings.receipt.receiptNote} onChange={(e) => updateReceipt("receiptNote", e.target.value)} rows={3} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500" placeholder="Footer note on receipt..." />
              </div>
            </div>
          )}

          {/* Payment Modes */}
          {activeTab === "paymentModes" && (
            <div className="space-y-3">
              <p className="text-sm text-gray-500 mb-4">Enable or disable payment methods available during fee collection.</p>
              {Object.entries(settings.paymentModes).map(([mode, enabled]) => (
                <div key={mode} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
                  <div className="flex items-center gap-3">
                    <span className="text-lg">
                      {mode === "CASH" && "💵"}
                      {mode === "ONLINE" && "🌐"}
                      {mode === "UPI" && "📱"}
                      {mode === "CHEQUE" && "📝"}
                      {mode === "BANK_TRANSFER" && "🏦"}
                      {mode === "DD" && "📄"}
                    </span>
                    <p className="text-sm font-medium text-gray-700">{mode.replace("_", " ")}</p>
                  </div>
                  <button onClick={() => togglePaymentMode(mode)} className={`relative w-11 h-6 rounded-full transition-colors ${enabled ? "bg-primary-600" : "bg-gray-300"}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${enabled ? "translate-x-5" : ""}`}></span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FeeSettingsPage;

