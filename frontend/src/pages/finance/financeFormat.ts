import * as XLSX from "xlsx";
import { getFullUrl } from "../../utils/url";
import { printViaIframe } from "../../utils/printHelper";

export const money = (n?: number | null) =>
  `₹ ${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

export const moneyCompact = (n?: number | null) => {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

export const fmtDate = (d?: string | Date | null) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export const escapeHtml = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const MODES = ["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"];

export const SOURCE_META: Record<string, { label: string; badge: string }> = {
  FEES: { label: "Fees", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  LIBRARY: { label: "Library", badge: "bg-purple-50 text-purple-700 border-purple-200" },
  FINANCE_INCOME: { label: "Manual Income", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  FINANCE_EXPENSE: { label: "Manual Expense", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  STAFF_PAYROLL: { label: "Staff Payroll", badge: "bg-rose-50 text-rose-700 border-rose-200" },
  TEACHER_SALARY: { label: "Teacher Salary", badge: "bg-orange-50 text-orange-700 border-orange-200" },
  SUBSCRIPTION: { label: "Subscription", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
};

export const exportRowsToExcel = (rows: Record<string, unknown>[], filename: string, sheetName = "Sheet1") => {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
};

export const safeApiError = (err: any, fallback = "Something went wrong") => {
  const msg = String(err?.response?.data?.message || err?.message || fallback);
  return msg.length > 220 ? fallback : msg;
};

// ═══════════════════════════════════════════════════════════════════════════
// UNIFIED FINANCE PRINT BRANDING
// Matches ERP's locked printHeader.ts format + guarantees Tenant Logo, Name,
// Address, Report Name at top and Developer Logo + "YNSOFTWARE, All rights reserved."
// footer at the bottom of EVERY Finance printable page/voucher.
// ═══════════════════════════════════════════════════════════════════════════
export function getTenantBrand() {
  let tenant: any = {};
  let user: any = {};
  try { tenant = JSON.parse(localStorage.getItem("tenant") || "{}"); } catch { tenant = {}; }
  try { user = JSON.parse(localStorage.getItem("user") || "{}"); } catch { user = {}; }

  const name = tenant.name || tenant.schoolName || "Institution";
  const address = tenant.address || "";
  const affiliationNo = tenant.affiliationNo || "";
  const phone = tenant.phone || "";
  const email = tenant.email || "";
  const logoRaw = tenant.logoUrl || "";
  const resolved = logoRaw ? getFullUrl(logoRaw) : "";
  const finalLogoUrl = resolved
    ? (resolved.startsWith("http") ? resolved : `${window.location.origin}${resolved}`)
    : "";
  const devLogoUrl = `${window.location.origin}/ynlogo.png`;
  const printedBy = user.name || [user.firstName, user.lastName].filter(Boolean).join(" ") || "Admin";
  return { name, address, affiliationNo, phone, email, logoUrl: finalLogoUrl, devLogoUrl, printedBy };
}

export async function printFinanceDocument(
  reportTitle: string,
  bodyHtml: string,
  options?: { subtitle?: string; orientation?: "portrait" | "landscape" }
) {
  const brand = getTenantBrand();
  const esc = escapeHtml;
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
  const timeStr = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  const year = now.getFullYear();

  const contactLine = [
    brand.affiliationNo ? `Affiliation No: ${esc(brand.affiliationNo)}` : "",
    brand.phone ? `Ph: ${esc(brand.phone)}` : "",
    brand.email ? esc(brand.email) : "",
  ].filter(Boolean).join(" &nbsp;|&nbsp; ");

  const logoBlock = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" alt="" style="width:54px;height:54px;object-fit:contain;border-radius:4px;" />`
    : `<div style="width:54px;height:54px;background:#1e293b;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:20px;">${esc(brand.name.charAt(0).toUpperCase())}</div>`;

  const html = `
    <div style="padding-bottom:18mm;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;">
        <div style="flex-shrink:0;width:60px;">${logoBlock}</div>
        <div style="flex:1;text-align:center;padding:0 12px;">
          <h1 style="margin:0;font-size:18px;font-weight:800;letter-spacing:0.4px;text-transform:uppercase;color:#0f172a;">${esc(brand.name)}</h1>
          ${brand.address ? `<p style="margin:2px 0 0;font-size:10px;color:#334155;">${esc(brand.address)}</p>` : ""}
          ${contactLine ? `<p style="margin:2px 0 0;font-size:9px;color:#64748b;">${contactLine}</p>` : ""}
          <p style="margin:6px 0 0;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#0f172a;text-decoration:underline;">${esc(reportTitle)}</p>
          ${options?.subtitle ? `<p style="margin:2px 0 0;font-size:9.5px;color:#475569;">${esc(options.subtitle)}</p>` : ""}
        </div>
        <div style="flex-shrink:0;text-align:right;font-size:9.5px;color:#475569;min-width:125px;">
          <p style="margin:0;"><strong>Printed by:</strong> ${esc(brand.printedBy)}</p>
          <p style="margin:2px 0 0;"><strong>Date:</strong> ${esc(dateStr)}</p>
          <p style="margin:2px 0 0;"><strong>Time:</strong> ${esc(timeStr)}</p>
        </div>
      </div>

      ${bodyHtml}
    </div>

    <div style="position:fixed;bottom:0;left:0;right:0;border-top:0.75pt solid #cbd5e1;background:#fff;padding:4pt 6pt;display:flex;align-items:center;justify-content:center;gap:5pt;font-size:7.5pt;color:#475569;">
      <img src="${esc(brand.devLogoUrl)}" alt="" style="width:12pt;height:12pt;object-fit:contain;" />
      <span><strong>&copy; ${year} YNSOFTWARE</strong>, All rights reserved.</span>
    </div>
  `;

  await printViaIframe(html, {
    title: reportTitle,
    orientation: options?.orientation || "portrait",
    additionalCSS: `
      body { padding-bottom: 16mm; }
      table { margin-top: 8px; }
      th, td { font-size: 9.5pt; padding: 4pt 6pt; border: 0.75pt solid #94a3b8; }
      th { background: #f1f5f9 !important; color: #0f172a; }
    `,
  });
}
