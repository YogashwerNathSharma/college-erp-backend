import { Response } from "express";
import fs from "fs";
import path from "path";
import axios from "axios";
import QRCode from "qrcode";
import prisma from "../../utils/prisma";
import PDFDocument from "pdfkit";
import { listDesignTemplates, generateCustomCertificatePDF, getDesignTemplate, extractPlaceholderKeys, duplicateDesignTemplate, deleteDesignTemplate } from "./custom-certificate.service";
import { generateToken } from "../../utils/jwt";
import { saveAsset } from "../../config/cloudinary";

function fillCertPlaceholders(template: string, data: Record<string, any>): string {
  let out = template;
  for (const key of Object.keys(data)) {
    out = out.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "g"), String(data[key] ?? ""));
  }
  return out;
}

// ══════════════════════════════════════════════════════════════════
// CERTIFICATE VISUAL STYLES — 10 selectable looks (Settings > Certificates)
// Pure PDFKit primitives (colors + border/corner drawing) — no external
// art assets needed, so every style works out of the box.
// ══════════════════════════════════════════════════════════════════
interface CertStyle {
  id: string;
  label: string;
  primary: string;   // border / accent color
  secondary: string; // muted text color
  border: "double" | "single" | "thick" | "rounded" | "none";
  corner: "flourish" | "bracket" | "dot" | "none";
  banner: boolean;   // title sits on a colored banner (flat bar or ribbon — see `ribbon`)
  ribbon: boolean;    // banner is a cut-ribbon shape instead of a flat rectangle
  boxed: boolean;     // adds the Book No./Sr. No./Admission No./PEN info strip (TC) + a boxed field grid
  seal: boolean;      // draws a circular seal ring behind the Principal's signature
}

const CERT_STYLES: CertStyle[] = [
  { id: "classic",        label: "Classic Indigo",   primary: "#4f46e5", secondary: "#64748b", border: "double",  corner: "none",      banner: false, ribbon: false, boxed: false, seal: false },
  { id: "modern-blue",    label: "Modern Blue",      primary: "#2563eb", secondary: "#475569", border: "single",  corner: "none",      banner: false, ribbon: false, boxed: false, seal: false },
  { id: "ornate-gold",    label: "Ornate Gold",      primary: "#b45309", secondary: "#78350f", border: "double",  corner: "flourish",  banner: true,  ribbon: true,  boxed: true,  seal: true  },
  { id: "minimalist",     label: "Minimalist",       primary: "#0f172a", secondary: "#64748b", border: "none",    corner: "none",      banner: false, ribbon: false, boxed: false, seal: false },
  { id: "elegant-green",  label: "Elegant Green",    primary: "#047857", secondary: "#065f46", border: "rounded", corner: "dot",       banner: false, ribbon: false, boxed: true,  seal: false },
  { id: "royal-purple",   label: "Royal Purple",     primary: "#6d28d9", secondary: "#4c1d95", border: "double",  corner: "flourish",  banner: true,  ribbon: true,  boxed: true,  seal: true  },
  { id: "corporate-navy", label: "Corporate Navy",   primary: "#1e3a8a", secondary: "#334155", border: "single",  corner: "none",      banner: true,  ribbon: false, boxed: true,  seal: false },
  { id: "vintage-sepia",  label: "Vintage Sepia",    primary: "#92400e", secondary: "#78350f", border: "thick",   corner: "bracket",   banner: true,  ribbon: true,  boxed: true,  seal: true  },
  { id: "bordered-maroon",label: "Bordered Maroon",  primary: "#9f1239", secondary: "#881337", border: "thick",   corner: "flourish",  banner: true,  ribbon: true,  boxed: true,  seal: true  },
  { id: "festive-red",    label: "Festive Red/Gold", primary: "#b91c1c", secondary: "#92400e", border: "double",  corner: "flourish",  banner: true,  ribbon: true,  boxed: true,  seal: true  },
];
const DEFAULT_CERT_STYLE_ID = "classic";

function getCertStyleById(id?: string | null): CertStyle {
  return CERT_STYLES.find((s) => s.id === id) || CERT_STYLES[0];
}

// Tenant's saved choice, stored in the generic system_settings table
// (module: "certificates", key: "template") — no schema change needed.
async function getCertStyleForTenant(tenantId: string): Promise<CertStyle> {
  const row = await (prisma as any).systemSetting
    .findFirst({ where: { tenantId, module: "certificates", key: "template" } })
    .catch(() => null);
  return getCertStyleById(row?.value || DEFAULT_CERT_STYLE_ID);
}

// ─── Logo / signature image loader ───
// Images uploaded in this app (tenant logo, authorized signatures) are saved
// either to local /uploads/... (saveAsset's disk fallback) or to Cloudinary
// (saveAsset's primary path, see config/cloudinary.ts) — so a stored URL can
// legitimately be a `https://res.cloudinary.com/...` link, not just a local
// path. We fetch from that one trusted CDN host; any OTHER remote URL is
// still refused so PDF generation never fetches an arbitrary attacker URL.
const UPLOADS_ROOT = path.resolve(__dirname, "../../../uploads");
const imageBufferCache = new Map<string, { buf: Buffer | null; expiry: number }>();
const TRUSTED_IMAGE_HOSTS = new Set(["res.cloudinary.com"]);

async function fetchRemoteImageBuffer(url: string): Promise<Buffer | null> {
  try {
    const resp = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 5000,
      maxContentLength: 5 * 1024 * 1024, // 5MB cap
    });
    return Buffer.from(resp.data);
  } catch {
    return null;
  }
}

async function getImageBuffer(imageUrl?: string | null): Promise<Buffer | null> {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  const raw = imageUrl.trim();

  const cached = imageBufferCache.get(raw);
  if (cached && cached.expiry > Date.now()) return cached.buf;

  let buf: Buffer | null = null;
  if (/^https?:\/\//i.test(raw)) {
    let host = "";
    try {
      host = new URL(raw).hostname;
    } catch {
      host = "";
    }
    if (TRUSTED_IMAGE_HOSTS.has(host)) {
      buf = await fetchRemoteImageBuffer(raw);
    }
    // Any other remote host: leave buf as null (never fetched).
  } else {
    // Local relative /uploads/... path
    const rel = raw.replace(/^\/+/, "").replace(/^uploads[\\/]/i, "");
    const resolved = path.resolve(UPLOADS_ROOT, rel);
    // Strict path-traversal guard: must stay inside UPLOADS_ROOT
    if (resolved.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(resolved)) {
      try {
        buf = fs.readFileSync(resolved);
      } catch {
        buf = null;
      }
    }
  }

  if (imageBufferCache.size > 100) imageBufferCache.clear();
  imageBufferCache.set(raw, { buf, expiry: Date.now() + 5 * 60_000 });
  return buf;
}

// ─── Active authorized signature for a tenant (Settings > Signatures) ───
// Prefers one whose designation looks like "Principal"/"Head", else the
// most recently added active signature.
async function getActiveSignature(
  tenantId: string
): Promise<{ personName: string; designation: string; buf: Buffer | null } | null> {
  const sigs = await (prisma as any).signature.findMany({
    where: { tenantId, isActive: true, isDeleted: false },
    orderBy: { createdAt: "desc" },
  }).catch(() => []);
  if (!sigs || !sigs.length) return null;
  const sig = sigs.find((s: any) => /principal|head/i.test(s.designation || "")) || sigs[0];
  const buf = await getImageBuffer(sig.imageUrl);
  return { personName: sig.personName, designation: sig.designation, buf };
}

// Like getActiveSignature, but for a SPECIFIC role (e.g. "Class Teacher")
// used on the multi-signature Leaving/Transfer Certificate — returns null
// (no fallback) when nobody with that designation has been set up, so an
// unrelated person's signature is never shown under the wrong role.
async function getActiveSignatureByRole(
  tenantId: string,
  pattern: RegExp
): Promise<{ personName: string; designation: string; buf: Buffer | null } | null> {
  const sigs = await (prisma as any).signature.findMany({
    where: { tenantId, isActive: true, isDeleted: false },
    orderBy: { createdAt: "desc" },
  }).catch(() => []);
  const sig = (sigs || []).find((s: any) => pattern.test(s.designation || ""));
  if (!sig) return null;
  const buf = await getImageBuffer(sig.imageUrl);
  return { personName: sig.personName, designation: sig.designation, buf };
}

// Fallback when there is no logo file: a neat initial badge instead of a blank box
function drawInitialBadge(doc: PDFKit.PDFDocument, x: number, y: number, size: number, name?: string | null) {
  doc.roundedRect(x, y, size, size, 6).fill("#4f46e5");
  doc.fontSize(18).font("Helvetica-Bold").fillColor("#FFFFFF").text(
    (name || "I").trim().charAt(0).toUpperCase(),
    x,
    y + size / 2 - 9,
    { width: size, align: "center" }
  );
  doc.fillColor("#000000");
}

// ─── Shared certificate header (logo + name + address + contact) ───
// Used by every certificate type below so they all look consistent with
// the other PDF reports in the ERP (e.g. finance reports).
// ─── Decorative border + corner flourish, per style ───
// Call this once, right after creating the PDFDocument, before anything else
// is drawn (so the content paints on top of it).
function drawCertBorder(doc: PDFKit.PDFDocument, style: CertStyle) {
  const { primary, border, corner } = style;
  const pw = doc.page.width, ph = doc.page.height;

  if (border === "double") {
    doc.rect(24, 24, pw - 48, ph - 48).lineWidth(2).stroke(primary);
    doc.rect(30, 30, pw - 60, ph - 60).lineWidth(0.75).stroke(primary);
  } else if (border === "single") {
    doc.rect(28, 28, pw - 56, ph - 56).lineWidth(1).stroke(primary);
  } else if (border === "thick") {
    doc.rect(22, 22, pw - 44, ph - 44).lineWidth(4).stroke(primary);
  } else if (border === "rounded") {
    doc.roundedRect(26, 26, pw - 52, ph - 52, 14).lineWidth(1.5).stroke(primary);
  }
  // "none" — no border drawn at all (minimalist style)

  if (corner === "flourish" || corner === "bracket") {
    const len = corner === "flourish" ? 26 : 18;
    const inset = border === "none" ? 36 : 40;
    const corners: Array<[number, number, number, number]> = [
      [inset, inset, 1, 1],                     // top-left
      [pw - inset, inset, -1, 1],                // top-right
      [inset, ph - inset, 1, -1],                // bottom-left
      [pw - inset, ph - inset, -1, -1],          // bottom-right
    ];
    doc.lineWidth(1.5).strokeColor(primary);
    for (const [cx, cy, sx, sy] of corners) {
      doc.moveTo(cx, cy).lineTo(cx + len * sx, cy).stroke();
      doc.moveTo(cx, cy).lineTo(cx, cy + len * sy).stroke();
      if (corner === "flourish") {
        doc.circle(cx + 6 * sx, cy + 6 * sy, 1.6).fill(primary);
      }
    }
  } else if (corner === "dot") {
    const inset = 34;
    doc.fillColor(primary);
    doc.circle(inset, inset, 2).fill();
    doc.circle(pw - inset, inset, 2).fill();
    doc.circle(inset, ph - inset, 2).fill();
    doc.circle(pw - inset, ph - inset, 2).fill();
  }
  doc.fillColor("#000000").strokeColor("#000000");
}

function drawCertHeader(
  doc: PDFKit.PDFDocument,
  tenant: any,
  logoBuffer: Buffer | null,
  style: CertStyle,
  photoBuffer?: Buffer | null
) {
  const topY = doc.y;
  const logoSize = 48;
  const tenantLogo = logoBuffer;
  if (tenantLogo) {
    try {
      doc.image(tenantLogo, 50, topY, { fit: [logoSize, logoSize], align: "center", valign: "center" });
    } catch {
      drawInitialBadge(doc, 50, topY, logoSize, tenant?.name);
    }
  } else {
    drawInitialBadge(doc, 50, topY, logoSize, tenant?.name);
  }

  // Student photo, top-right — same size as the logo, mirroring it.
  const photoSize = 48;
  if (photoBuffer) {
    try {
      doc.rect(545 - photoSize, topY, photoSize, photoSize).lineWidth(0.75).stroke(style.secondary);
      doc.image(photoBuffer, 545 - photoSize, topY, { fit: [photoSize, photoSize], align: "center", valign: "center" });
    } catch {
      /* ignore corrupt photo — rest of the header still prints fine */
    }
  }

  const centerX = 50 + logoSize + 10;
  const centerW = 545 - 50 - logoSize - 10 - (photoBuffer ? photoSize + 10 : 0);
  doc.fontSize(16).font("Helvetica-Bold").fillColor(style.primary).text((tenant?.name || "School Name").toUpperCase(), centerX, topY, {
    width: centerW,
    align: "center",
  });
  let y = doc.y;
  if (tenant?.address) {
    doc.fontSize(9).font("Helvetica").fillColor(style.secondary).text(tenant.address, centerX, y + 1, { width: centerW, align: "center" });
    y = doc.y;
  }
  const contactLine = [
    tenant?.affiliationNo ? `Affiliation No: ${tenant.affiliationNo}` : "",
    tenant?.phone ? `Ph: ${tenant.phone}` : "",
    tenant?.email || "",
  ].filter(Boolean).join("  |  ");
  if (contactLine) {
    doc.fontSize(8).font("Helvetica").fillColor(style.secondary).text(contactLine, centerX, y + 1, { width: centerW, align: "center" });
    y = doc.y;
  }

  const lineY = Math.max(topY + logoSize + 8, y + 8);
  doc.moveTo(50, lineY).lineTo(545, lineY).lineWidth(1).strokeColor(style.primary).stroke();
  doc.fillColor("#000000");
  doc.y = lineY + 10;
  doc.x = 50;
}

// ─── Certificate title — plain centered text, or on a colored banner bar
// when the style calls for one (style.banner). ───
function drawCertTitle(doc: PDFKit.PDFDocument, title: string, style: CertStyle) {
  if (style.banner && style.ribbon) {
    // A true ribbon shape: a flat center bar with notched/pointed ends,
    // instead of a plain rectangle — this is the visual difference between
    // the "ornate" styles and the plain banner styles (e.g. Corporate Navy).
    const barY = doc.y - 2;
    const barH = 26;
    const notch = 10;
    const left = 50, right = 545;
    doc.save();
    doc.path(
      `M ${left} ${barY} L ${right} ${barY} L ${right - notch} ${barY + barH / 2} L ${right} ${barY + barH} L ${left} ${barY + barH} L ${left + notch} ${barY + barH / 2} Z`
    ).fill(style.primary);
    doc.restore();
    doc.fillColor("#FFFFFF").fontSize(15).font("Helvetica-Bold").text(title.toUpperCase(), left, barY + 7, { width: right - left, align: "center" });
    doc.y = barY + barH + 6;
  } else if (style.banner) {
    const barY = doc.y - 2;
    const barH = 26;
    doc.rect(50, barY, 495, barH).fill(style.primary);
    doc.fillColor("#FFFFFF").fontSize(15).font("Helvetica-Bold").text(title.toUpperCase(), 50, barY + 7, { width: 495, align: "center" });
    doc.y = barY + barH + 6;
  } else {
    doc.fontSize(16).font("Helvetica-Bold").fillColor(style.primary).text(title.toUpperCase(), { align: "center" });
    doc.moveDown(0.3);
  }
  doc.fillColor("#000000");
  doc.x = 50;
}

// ─── Boxed info strip (Book No. / Sr. No. / Admission No. / PEN-SR No.) ───
// Only drawn when style.boxed is true — a structural layout difference
// (not just a color swap) matching the classic bordered TC format.
function drawCertInfoStrip(
  doc: PDFKit.PDFDocument,
  style: CertStyle,
  fields: Array<[string, string]>
) {
  const y = doc.y;
  const h = 22;
  doc.rect(50, y, 495, h).lineWidth(0.75).stroke(style.secondary);
  const colW = 495 / fields.length;
  fields.forEach(([label, value], i) => {
    const x = 50 + i * colW;
    if (i > 0) doc.moveTo(x, y).lineTo(x, y + h).lineWidth(0.5).strokeColor(style.secondary).stroke();
    doc.fontSize(7).font("Helvetica").fillColor(style.secondary).text(label, x + 4, y + 3, { width: colW - 8, align: "left" });
    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#000000").text(value, x + 4, y + 11, { width: colW - 8, align: "left" });
  });
  doc.fillColor("#000000").strokeColor("#000000");
  doc.x = 50;
  doc.y = y + h + 10;
}

// ─── Shared certificate footer (page number + computer-generated note) ───
function drawCertFooter(doc: PDFKit.PDFDocument) {
  const range = doc.bufferedPageRange();
  // Must stay comfortably inside the page's bottom margin (doc was created with
  // margin: 50) or PDFKit's auto-pagination pushes this text onto a NEW page.
  const footerLineY = doc.page.height - 75;
  const footerTextY = footerLineY + 6;
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.moveTo(50, footerLineY).lineTo(doc.page.width - 50, footerLineY).lineWidth(0.5).strokeColor("#cbd5e1").stroke();
    doc.fontSize(7).font("Helvetica").fillColor("#94a3b8").text(
      "This is a computer-generated certificate.",
      50,
      footerTextY,
      { width: 250, align: "left", lineBreak: false }
    );
    doc.text(
      `Page ${i + 1} of ${range.count}`,
      doc.page.width - 150 - 50,
      footerTextY,
      { width: 150, align: "right", lineBreak: false }
    );
  }
}

// ─── Signature block (image + name/designation) for the bottom of a certificate ───
// Draws the uploaded authorized-signature image (when one is set up in
// Settings > Signatures) above the role line, so the certificate shows a
// real digital signature instead of just blank space for a physical one.
function drawSignatureBlock(
  doc: PDFKit.PDFDocument,
  signature: { personName: string; designation: string; buf: Buffer | null } | null,
  fallbackRole: string,
  style?: CertStyle
) {
  // Everything below — image AND both text lines — is pinned to this same
  // fixed right-aligned column (by explicit x/width), instead of relying on
  // the document's ambient cursor position. Without that, .text(..., {align:
  // "right"}) right-aligns inside whatever box the PREVIOUS content left
  // doc.x/doc.y at, which can differ from the image's fixed x — making the
  // signature image and the name/designation text drift apart.
  // Image and BOTH text lines use the exact same box (x, blockW) and the
  // SAME "center" alignment, so the signature sits directly above the name
  // regardless of the uploaded image's own aspect ratio (a wide-and-short
  // signature scaled with "fit" does not fill its box evenly, so right-
  // aligning the box is not enough — centering the image inside the box via
  // PDFKit's align/valign options is what actually keeps it lined up with
  // the centered text below).
  const blockW = 160;
  const rightEdge = doc.page.width - 50;
  const x = rightEdge - blockW;
  let y = doc.y;

  if (style?.seal) {
    const cx = x + blockW / 2;
    const cy = y + 20;
    doc.save();
    doc.lineWidth(1).dash(2, { space: 1.5 }).strokeColor(style.primary);
    doc.circle(cx, cy, 34).stroke();
    doc.undash();
    doc.restore();
  }

  if (signature?.buf) {
    const h = 40;
    try {
      doc.image(signature.buf, x, y, { fit: [blockW, h], align: "center", valign: "center" });
      y = y + h + 2;
    } catch {
      /* ignore corrupt image, fall through to text-only at the same y */
    }
  }

  doc.fontSize(10).font("Helvetica-Bold").fillColor("#000000").text(
    signature?.personName || fallbackRole,
    x, y,
    { width: blockW, align: "center" }
  );
  y = doc.y;
  doc.fontSize(9).font("Helvetica").fillColor("#475569").text(
    signature?.designation || "(Seal & Signature)",
    x, y + 1,
    { width: blockW, align: "center" }
  );
  y = doc.y;

  doc.fillColor("#000000").strokeColor("#000000");
  doc.x = 50; // restore the normal left margin for anything drawn after (footer, etc.)
  doc.y = y + 4;
}

// Multi-signature row (Class Teacher | Checked By | Principal) used on the
// Leaving/Transfer Certificate, matching the standard TC layout with three
// sign-off columns instead of a single signatory.
function drawSignatureRow(
  doc: PDFKit.PDFDocument,
  columns: Array<{ label: string; sig: { personName: string; designation: string; buf: Buffer | null } | null }>,
  style?: CertStyle
) {
  // Every line (image slot / name / designation) sits at a FIXED offset from
  // topY, the SAME for all columns — never computed from doc.y after a
  // previous call, which can drift a few points between columns depending on
  // whether that column drew an image and on font-metric differences. Fixed
  // offsets are what actually guarantees all 3 columns land on one line.
  const totalW = 495;
  const colW = totalW / columns.length;
  const startX = 50;
  const topY = doc.y;
  const IMG_SLOT_H = 34;   // space reserved for the signature image (or left blank)
  const NAME_Y = topY + IMG_SLOT_H;
  const DESIG_Y = NAME_Y + 13;
  const rowBottom = DESIG_Y + 12;

  for (let i = 0; i < columns.length; i++) {
    const { label, sig } = columns[i];
    const x = startX + i * colW;
    const isPrincipalCol = /principal|head/i.test(label);

    // Circular seal ring behind the Principal's column — a genuine layout
    // feature (not a color), only drawn for styles that have style.seal set.
    if (isPrincipalCol && style?.seal) {
      const cx = x + colW / 2;
      const cy = topY + IMG_SLOT_H / 2 + 4;
      const r = Math.min(colW, IMG_SLOT_H + 20) / 2;
      doc.save();
      doc.lineWidth(1).dash(2, { space: 1.5 }).strokeColor(style.primary);
      doc.circle(cx, cy, r).stroke();
      doc.undash();
      doc.restore();
    }

    if (sig?.buf) {
      try {
        doc.image(sig.buf, x, topY, { fit: [colW - 10, IMG_SLOT_H - 2], align: "center", valign: "center" });
      } catch {
        /* ignore corrupt image — name/designation still print below */
      }
    }

    doc.fontSize(9).font("Helvetica-Bold").fillColor("#000000").text(
      sig?.personName || label,
      x, NAME_Y,
      { width: colW, align: "center" }
    );
    doc.fontSize(8).font("Helvetica").fillColor("#475569").text(
      sig?.designation || label,
      x, DESIG_Y,
      { width: colW, align: "center" }
    );
  }

  doc.fillColor("#000000").strokeColor("#000000");
  doc.x = 50;
  doc.y = rowBottom;
}

// ══════════════════════════════════════════════════════════════════
// STUDENT CERTIFICATE CONTROLLER
// ══════════════════════════════════════════════════════════════════

// Helper: Get student data for certificate generation
async function getStudentForCertificate(studentId: string, tenantId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    include: {
      enrollments: {
        where: { isDeleted: false, status: "active" },
        include: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          academicYear: { select: { name: true } },
        },
        take: 1,
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!student) throw new Error("Student not found");

  const enrollment = student.enrollments?.[0];
  return {
    ...student,
    className: enrollment?.class?.name || "",
    sectionName: enrollment?.section?.name || "",
    academicYearName: enrollment?.academicYear?.name || "",
  };
}

// Helper: Get tenant info for certificate header
async function getTenantInfo(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, address: true, phone: true, email: true, logoUrl: true, affiliationNo: true },
  });
  return tenant;
}

// Helper: Generate certificate number
async function generateCertificateNo(tenantId: string, type: string): Promise<string> {
  const count = await (prisma.certificate as any).count({
    where: { tenantId, type },
  }).catch(() => 0);

  const prefix = type.substring(0, 3).toUpperCase();
  const num = (count + 1).toString().padStart(5, "0");
  const year = new Date().getFullYear().toString().slice(-2);
  return `${prefix}/${year}/${num}`;
}

// Helper: Save certificate record
async function saveCertificateRecord(
  tenantId: string, studentId: string, type: string,
  certificateNo: string, generatedBy: string, metadata?: any
) {
  return (prisma.certificate as any).create({
    data: {
      tenantId,
      studentId,
      type,
      certificateNo,
      generatedBy,
      generatedAt: new Date(),
      status: "ISSUED",
      metadata: metadata || {},
    },
  }).catch(() => null);
}

// Saves the generated PDF itself (Cloudinary, falling back to local disk —
// same as every other upload in this app, see config/cloudinary.ts) so a
// past certificate can be opened again exactly as it was issued, by date,
// instead of only remembering that one was generated.
async function saveCertificatePdf(pdfBuffer: Buffer, studentId: string, type: string, certificateNo: string): Promise<string | null> {
  try {
    const safeNo = String(certificateNo).replace(/[^a-zA-Z0-9_-]/g, "_");
    const fileName = `${type}_${studentId}_${safeNo}.pdf`;
    return await saveAsset(pdfBuffer, "certificates", fileName, false);
  } catch {
    // Saving the file is a nice-to-have on top of certificate generation —
    // never fail the certificate itself because storage hiccupped.
    return null;
  }
}

/**
 * POST /api/students/certificates/:id/certificate/bonafide
 * Body: { purpose?: string, date?: string }
 */
export const generateBonafideHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const { purpose, date, customText } = req.body;

    const student = await getStudentForCertificate(studentId, tenantId);
    const tenant = await getTenantInfo(tenantId);
    const [logoBuffer, photoBuffer, signature, style] = await Promise.all([
      getImageBuffer(tenant?.logoUrl),
      getImageBuffer((student as any).photoUrl),
      getActiveSignature(tenantId),
      getCertStyleForTenant(tenantId),
    ]);
    const certificateNo = await generateCertificateNo(tenantId, "bonafide");
    const issueDate = date ? new Date(date) : new Date();

    // Generate PDF
    const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));

    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    // Header
    drawCertBorder(doc, style);
    drawCertHeader(doc, tenant, logoBuffer, style, photoBuffer);

    // Title
    drawCertTitle(doc, "BONAFIDE CERTIFICATE", style);
    doc.moveDown(0.5);
    doc.fontSize(10).font("Helvetica").text(`Certificate No: ${certificateNo}`, { align: "right" });
    doc.text(`Date: ${issueDate.toLocaleDateString("en-IN")}`, { align: "right" });
    doc.moveDown(1.5);

    // Body
    const studentName = student.fullName || `${student.firstName} ${student.lastName}`;
    const fatherName = student.fatherName || "N/A";
    const dob = new Date(student.dob).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

    doc.fontSize(12).font("Helvetica");
    const bonafideDefaultText =
      `This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, ` +
      `Date of Birth: {{dob}}, is a bonafide student of this institution. ` +
      `He/She is presently studying in Class {{class_name}} Section {{section_name}} ` +
      `for the Academic Session {{academic_year}}.`;
    doc.text(
      fillCertPlaceholders(customText && customText.trim() ? customText : bonafideDefaultText, {
        student_name: studentName, father_name: fatherName, dob,
        class_name: student.className, section_name: student.sectionName,
        academic_year: student.academicYearName, admission_no: student.admissionNo,
        roll_number: student.rollNumber || "",
      }),
      { align: "justify", lineGap: 5 }
    );

    doc.moveDown(1);
    doc.text(`Admission No: ${student.admissionNo}`);
    if (student.rollNumber) doc.text(`Roll No: ${student.rollNumber}`);
    doc.moveDown(1);

    if (purpose) {
      doc.text(`This certificate is issued for the purpose of: ${purpose}`, { align: "justify" });
      doc.moveDown(1);
    }

    doc.text("We wish him/her all the best in future endeavors.", { align: "justify" });
    doc.moveDown(3);

    // Signature
    drawSignatureBlock(doc, signature, "Principal/Head of Institution", style);

    drawCertFooter(doc);
    doc.end();
    const pdfBuffer = await pdfPromise;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "bonafide", certificateNo);

    // Save record
    await saveCertificateRecord(tenantId, studentId, "bonafide", certificateNo, req.user?.name || "Admin", { purpose, fileUrl });

    // Add to timeline
    await prisma.studentTimelineEntry.create({
      data: {
        studentId, tenantId, type: "certificate",
        title: "Bonafide Certificate Generated",
        description: `Certificate No: ${certificateNo}`,
        createdBy: req.user?.name || "Admin",
      },
    }).catch(() => null);

    // Send PDF response
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="bonafide_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/:id/certificate/character
 * Body: { conductRating?: string, date?: string }
 */
export const generateCharacterHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const { conductRating, date, customText } = req.body;

    const student = await getStudentForCertificate(studentId, tenantId);
    const tenant = await getTenantInfo(tenantId);
    const [logoBuffer, photoBuffer, signature, style] = await Promise.all([
      getImageBuffer(tenant?.logoUrl),
      getImageBuffer((student as any).photoUrl),
      getActiveSignature(tenantId),
      getCertStyleForTenant(tenantId),
    ]);
    const certificateNo = await generateCertificateNo(tenantId, "character");
    const issueDate = date ? new Date(date) : new Date();

    const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));
    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    // Header
    drawCertBorder(doc, style);
    drawCertHeader(doc, tenant, logoBuffer, style, photoBuffer);

    // Title
    drawCertTitle(doc, "CHARACTER CERTIFICATE", style);
    doc.moveDown(0.5);
    doc.fontSize(10).font("Helvetica").text(`Certificate No: ${certificateNo}`, { align: "right" });
    doc.text(`Date: ${issueDate.toLocaleDateString("en-IN")}`, { align: "right" });
    doc.moveDown(1.5);

    // Body
    const studentName = student.fullName || `${student.firstName} ${student.lastName}`;
    const gender = String(student.gender || "").trim().toLowerCase().startsWith("m") ? "He" : "She";
    const rating = conductRating || "Good";

    doc.fontSize(12).font("Helvetica");
    const possessive = gender.toLowerCase() === "he" ? "his" : "her";
    const characterDefaultText =
      `This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, ` +
      `has been a student of this institution. During {{possessive}} stay in the institution, ` +
      `{{pronoun_lc}} bore a {{conduct_rating}} moral character. {{pronoun}} was regular and punctual in attendance. ` +
      `{{pronoun}} has not been involved in any kind of ragging or anti-social activities.`;
    doc.text(
      fillCertPlaceholders(customText && customText.trim() ? customText : characterDefaultText, {
        student_name: studentName, father_name: student.fatherName, possessive,
        pronoun: gender, pronoun_lc: gender.toLowerCase(), conduct_rating: rating,
        class_name: student.className, section_name: student.sectionName,
      }),
      { align: "justify", lineGap: 5 }
    );

    doc.moveDown(1);
    doc.text(`Class: ${student.className} | Section: ${student.sectionName}`);
    doc.text(`Admission No: ${student.admissionNo}`);
    doc.text(`Academic Year: ${student.academicYearName}`);
    doc.text(`Character & Conduct: ${rating}`);
    doc.moveDown(1);

    doc.text("We wish the student all the best in future endeavors.", { align: "justify" });
    doc.moveDown(3);

    drawSignatureBlock(doc, signature, "Principal/Head of Institution", style);

    drawCertFooter(doc);
    doc.end();
    const pdfBuffer = await pdfPromise;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "character", certificateNo);

    await saveCertificateRecord(tenantId, studentId, "character", certificateNo, req.user?.name || "Admin", { conductRating: rating, fileUrl });

    await prisma.studentTimelineEntry.create({
      data: {
        studentId, tenantId, type: "certificate",
        title: "Character Certificate Generated",
        description: `Certificate No: ${certificateNo}`,
        createdBy: req.user?.name || "Admin",
      },
    }).catch(() => null);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="character_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/:id/certificate/leaving
 * Body: { reason?: string, date?: string, conductRating?: string }
 */
export const generateLeavingHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const { reason, date, conductRating, customText } = req.body;

    const student = await getStudentForCertificate(studentId, tenantId);
    const tenant = await getTenantInfo(tenantId);
    const [logoBuffer, photoBuffer, signature, style] = await Promise.all([
      getImageBuffer(tenant?.logoUrl),
      getImageBuffer((student as any).photoUrl),
      getActiveSignature(tenantId),
      getCertStyleForTenant(tenantId),
    ]);
    const certificateNo = await generateCertificateNo(tenantId, "leaving");
    const issueDate = date ? new Date(date) : new Date();

    const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));
    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    drawCertBorder(doc, style);
    drawCertHeader(doc, tenant, logoBuffer, style, photoBuffer);

    drawCertTitle(doc, "LEAVING CERTIFICATE / TRANSFER CERTIFICATE", style);
    doc.moveDown(0.5);
    doc.fontSize(10).font("Helvetica").text(`Certificate No: ${certificateNo}`, { align: "right" });
    doc.text(`Date: ${issueDate.toLocaleDateString("en-IN")}`, { align: "right" });
    doc.moveDown(1);

    const studentName = student.fullName || `${student.firstName} ${student.lastName}`;
    const dob = new Date(student.dob).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
    const admDate = new Date(student.admissionDate).toLocaleDateString("en-IN");

    // Boxed info strip (Book No. / Sr. No. / Admission No. / PEN-SR No.) —
    // a genuine layout feature of the "boxed" styles, not just a color.
    if (style.boxed) {
      const serialMatch = certificateNo.match(/(\d+)$/);
      drawCertInfoStrip(doc, style, [
        ["Book No.", "-"],
        ["Sr. No.", serialMatch ? serialMatch[1] : "-"],
        ["Admission No.", student.admissionNo || "-"],
        ["PEN / SR No.", (student as any).srNo || "N/A"],
      ]);
    }

    // Numbered field list (1. Name of Pupil, 2. Father's Name, ... — the
    // standard TC layout) instead of a plain two-column table.
    doc.fontSize(10.5).font("Helvetica");
    const fields = [
      ["Name of Pupil", studentName],
      ["Father's Name", student.fatherName],
      ["Mother's Name", student.motherName],
      ["Date of Birth", dob],
      ["Admission No", student.admissionNo],
      ["Date of Admission", admDate],
      ["Class at Admission", student.previousClass || student.className],
      ["Class at Leaving", student.className],
      ["Academic Year", student.academicYearName],
      ["Nationality", student.nationality || "Indian"],
      ["Category", student.category || "General"],
      ["Reason for Leaving", reason || "As per parents' request"],
      ["Character & Conduct", conductRating || "Good"],
      ["Date of Leaving", issueDate.toLocaleDateString("en-IN")],
      ["Fees Paid Up To", issueDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" })],
    ];

    let y = doc.y;
    fields.forEach(([label, value], idx) => {
      const numLabel = `${idx + 1}. ${label}:`;
      doc.font("Helvetica-Bold").text(numLabel, 50, y, { width: 230, continued: false });
      doc.font("Helvetica").text(String(value), 285, y, { width: 210 });
      y = Math.max(y + 18, doc.y);
    });

    doc.y = y + 14;
    const leavingDefaultText = "This certificate is issued on the request of the parent/guardian. No fee dues are pending.";
    doc.font("Helvetica").text(
      fillCertPlaceholders(customText && customText.trim() ? customText : leavingDefaultText, {
        student_name: studentName, father_name: student.fatherName, admission_no: student.admissionNo,
        class_name: student.className, academic_year: student.academicYearName,
        reason: reason || "As per parents' request", date_of_leaving: issueDate.toLocaleDateString("en-IN"),
      }),
      { align: "justify" }
    );
    doc.moveDown(2);

    // QR code (bottom-left) encoding the certificate details, for a quick
    // visual/manual verification check alongside the certificate number.
    const qrY = doc.y;
    try {
      const qrBuffer = await QRCode.toBuffer(
        `Certificate No: ${certificateNo}\nStudent: ${studentName}\nAdmission No: ${student.admissionNo}\nSchool: ${tenant?.name || ""}`,
        { width: 70, margin: 1 }
      );
      doc.image(qrBuffer, 50, qrY, { fit: [70, 70] });
      doc.fontSize(7).font("Helvetica").fillColor("#94a3b8").text("Scan to verify", 50, qrY + 72, { width: 70, align: "center" });
      doc.fillColor("#000000");
    } catch {
      /* QR generation failed — certificate still prints fine without it */
    }
    doc.y = Math.max(qrY, doc.y) + 10;

    // Three sign-off columns, as on a standard Transfer Certificate.
    const [classTeacherSig, clerkSig] = await Promise.all([
      getActiveSignatureByRole(tenantId, /class.?teacher|teacher/i),
      getActiveSignatureByRole(tenantId, /clerk|office|admin/i),
    ]);
    drawSignatureRow(doc, [
      { label: "Class Teacher", sig: classTeacherSig },
      { label: "Checked By", sig: clerkSig },
      { label: "Principal/Head of Institution", sig: signature },
    ], style);

    drawCertFooter(doc);
    doc.end();
    const pdfBuffer = await pdfPromise;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "leaving", certificateNo);

    await saveCertificateRecord(tenantId, studentId, "leaving", certificateNo, req.user?.name || "Admin", { reason, conductRating, fileUrl });

    await prisma.studentTimelineEntry.create({
      data: {
        studentId, tenantId, type: "certificate",
        title: "Leaving Certificate Generated",
        description: `Certificate No: ${certificateNo}. Reason: ${reason || "Parent request"}`,
        createdBy: req.user?.name || "Admin",
      },
    }).catch(() => null);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="leaving_certificate_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/:id/certificate/migration
 * Body: { destinationBoard?: string, date?: string }
 */
export const generateMigrationHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const { destinationBoard, date, customText } = req.body;

    const student = await getStudentForCertificate(studentId, tenantId);
    const tenant = await getTenantInfo(tenantId);
    const [logoBuffer, photoBuffer, signature, style] = await Promise.all([
      getImageBuffer(tenant?.logoUrl),
      getImageBuffer((student as any).photoUrl),
      getActiveSignature(tenantId),
      getCertStyleForTenant(tenantId),
    ]);
    const certificateNo = await generateCertificateNo(tenantId, "migration");
    const issueDate = date ? new Date(date) : new Date();

    const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));
    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    drawCertBorder(doc, style);
    drawCertHeader(doc, tenant, logoBuffer, style, photoBuffer);

    drawCertTitle(doc, "MIGRATION CERTIFICATE", style);
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Certificate No: ${certificateNo}`, { align: "right" });
    doc.text(`Date: ${issueDate.toLocaleDateString("en-IN")}`, { align: "right" });
    doc.moveDown(1.5);

    const studentName = student.fullName || `${student.firstName} ${student.lastName}`;
    doc.fontSize(12).font("Helvetica");
    const migrationDefaultText =
      `This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, ` +
      `bearing Admission No. {{admission_no}}, was a student of Class {{class_name}} ` +
      `Section {{section_name}} of this institution during the Academic Year {{academic_year}}.`;
    doc.text(
      fillCertPlaceholders(customText && customText.trim() ? customText : migrationDefaultText, {
        student_name: studentName, father_name: student.fatherName, admission_no: student.admissionNo,
        class_name: student.className, section_name: student.sectionName, academic_year: student.academicYearName,
      }),
      { align: "justify", lineGap: 5 }
    );
    doc.moveDown(1);

    doc.text(
      `The student is hereby granted this Migration Certificate for the purpose of seeking admission ` +
      `${destinationBoard ? `to an institution affiliated with ${destinationBoard} Board` : "in another institution"}.`,
      { align: "justify", lineGap: 5 }
    );
    doc.moveDown(1);

    doc.text(`Board Registration No: ${(student as any).boardRegNo || "N/A"}`);
    doc.text(`Character & Conduct: Good`);
    doc.moveDown(1);

    doc.text("This certificate is issued on the request of the student/parent/guardian.", { align: "justify" });
    doc.moveDown(3);

    drawSignatureBlock(doc, signature, "Principal/Head of Institution", style);

    drawCertFooter(doc);
    doc.end();
    const pdfBuffer = await pdfPromise;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "migration", certificateNo);

    await saveCertificateRecord(tenantId, studentId, "migration", certificateNo, req.user?.name || "Admin", { destinationBoard, fileUrl });

    await prisma.studentTimelineEntry.create({
      data: {
        studentId, tenantId, type: "certificate",
        title: "Migration Certificate Generated",
        description: `Certificate No: ${certificateNo}`,
        createdBy: req.user?.name || "Admin",
      },
    }).catch(() => null);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="migration_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/:id/certificate/study
 * Body: { purpose?: string, fromDate?: string, toDate?: string }
 */
export const generateStudyHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const { purpose, fromDate, toDate, customText } = req.body;

    const student = await getStudentForCertificate(studentId, tenantId);
    const tenant = await getTenantInfo(tenantId);
    const [logoBuffer, photoBuffer, signature, style] = await Promise.all([
      getImageBuffer(tenant?.logoUrl),
      getImageBuffer((student as any).photoUrl),
      getActiveSignature(tenantId),
      getCertStyleForTenant(tenantId),
    ]);
    const certificateNo = await generateCertificateNo(tenantId, "study");
    const issueDate = new Date();

    const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));
    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    drawCertBorder(doc, style);
    drawCertHeader(doc, tenant, logoBuffer, style, photoBuffer);

    drawCertTitle(doc, "STUDY CERTIFICATE", style);
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Certificate No: ${certificateNo}`, { align: "right" });
    doc.text(`Date: ${issueDate.toLocaleDateString("en-IN")}`, { align: "right" });
    doc.moveDown(1.5);

    const studentName = student.fullName || `${student.firstName} ${student.lastName}`;
    const from = fromDate ? new Date(fromDate).toLocaleDateString("en-IN") : new Date(student.admissionDate).toLocaleDateString("en-IN");
    const to = toDate ? new Date(toDate).toLocaleDateString("en-IN") : issueDate.toLocaleDateString("en-IN");

    doc.fontSize(12).font("Helvetica");
    const studyDefaultText =
      `This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, ` +
      `has been studying in this institution from {{from_date}} to {{to_date}}. ` +
      `The student is currently enrolled in Class {{class_name}}, Section {{section_name}} ` +
      `for the Academic Year {{academic_year}}.`;
    doc.text(
      fillCertPlaceholders(customText && customText.trim() ? customText : studyDefaultText, {
        student_name: studentName, father_name: student.fatherName, from_date: from, to_date: to,
        class_name: student.className, section_name: student.sectionName, academic_year: student.academicYearName,
        admission_no: student.admissionNo, roll_number: student.rollNumber || "",
      }),
      { align: "justify", lineGap: 5 }
    );
    doc.moveDown(1);

    doc.text(`Admission No: ${student.admissionNo}`);
    if (student.rollNumber) doc.text(`Roll No: ${student.rollNumber}`);
    doc.moveDown(1);

    if (purpose) {
      doc.text(`This certificate is issued for the purpose of: ${purpose}`);
      doc.moveDown(1);
    }

    doc.moveDown(3);
    drawSignatureBlock(doc, signature, "Principal/Head of Institution", style);

    drawCertFooter(doc);
    doc.end();
    const pdfBuffer = await pdfPromise;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "study", certificateNo);

    await saveCertificateRecord(tenantId, studentId, "study", certificateNo, req.user?.name || "Admin", { purpose, fileUrl });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="study_cert_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/:id/certificate/custom
 * Body: { templateId?: string, title: string, body: string, variables?: object }
 */
export const generateCustomCertificateHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const { title, body: certBody, variables } = req.body;

    if (!title || !certBody) {
      return res.status(400).json({ success: false, message: "Title and body are required" });
    }

    const student = await getStudentForCertificate(studentId, tenantId);
    const tenant = await getTenantInfo(tenantId);
    const [logoBuffer, photoBuffer, signature, style] = await Promise.all([
      getImageBuffer(tenant?.logoUrl),
      getImageBuffer((student as any).photoUrl),
      getActiveSignature(tenantId),
      getCertStyleForTenant(tenantId),
    ]);
    const certificateNo = await generateCertificateNo(tenantId, "custom");

    // Replace variables in body
    let processedBody = certBody
      .replace(/{{student_name}}/g, student.fullName || `${student.firstName} ${student.lastName}`)
      .replace(/{{father_name}}/g, student.fatherName)
      .replace(/{{mother_name}}/g, student.motherName)
      .replace(/{{class}}/g, student.className)
      .replace(/{{section}}/g, student.sectionName)
      .replace(/{{admission_no}}/g, student.admissionNo)
      .replace(/{{academic_year}}/g, student.academicYearName)
      .replace(/{{dob}}/g, new Date(student.dob).toLocaleDateString("en-IN"))
      .replace(/{{date}}/g, new Date().toLocaleDateString("en-IN"));

    // Apply custom variables
    if (variables && typeof variables === "object") {
      for (const [key, value] of Object.entries(variables)) {
        processedBody = processedBody.replace(new RegExp(`{{${key}}}`, "g"), String(value));
      }
    }

    const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true });
    const buffers: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => buffers.push(chunk));
    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(buffers)));
    });

    drawCertBorder(doc, style);
    drawCertHeader(doc, tenant, logoBuffer, style, photoBuffer);

    drawCertTitle(doc, title, style);
    doc.moveDown(0.5);
    doc.fontSize(10).text(`Certificate No: ${certificateNo}`, { align: "right" });
    doc.text(`Date: ${new Date().toLocaleDateString("en-IN")}`, { align: "right" });
    doc.moveDown(1.5);

    doc.fontSize(12).font("Helvetica").text(processedBody, { align: "justify", lineGap: 5 });
    doc.moveDown(3);

    drawSignatureBlock(doc, signature, "Authorized Signatory", style);

    drawCertFooter(doc);
    doc.end();
    const pdfBuffer = await pdfPromise;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "custom", certificateNo);

    await saveCertificateRecord(tenantId, studentId, "custom", certificateNo, req.user?.name || "Admin", { title, variables, fileUrl });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="certificate_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/students/certificates/:id/certificate-history
 */
export const getCertificateHistoryHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;

    const certificates = await (prisma.certificate as any).findMany({
      where: { tenantId, studentId },
      orderBy: { generatedAt: "desc" },
      select: {
        id: true, type: true, certificateNo: true,
        generatedBy: true, generatedAt: true, status: true, metadata: true,
      },
    }).catch(() => []);

    res.json({ success: true, data: certificates });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ══════════════════════════════════════════════════════════════════
// YN-UDP CUSTOM DESIGN TEMPLATES — user-designed certificates
// (See custom-certificate.service.ts for the full integration notes:
// requires the yn-udp server running + a shared JWT_SECRET.)
// ══════════════════════════════════════════════════════════════════

/**
 * GET /api/students/certificates/designer-session-token
 * Mints a short-lived token the Template Designer (yn-udp) app accepts,
 * so it can authenticate with its own server. yn-udp's client has no login
 * screen of its own — the main ERP hands it this token via a URL param
 * (?token=...) when the user clicks "Open Template Designer".
 */
export const getDesignerSessionTokenHandler = async (req: any, res: Response) => {
  try {
    const token = generateToken({ tenantId: req.tenantId, userId: req.user?.userId, role: req.user?.role });
    res.json({ success: true, data: { token } });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/students/certificates/design-templates?type=certificate
 * Lists this tenant's saved YN-UDP designs, proxied server-side so the
 * frontend never needs to talk to the yn-udp service directly.
 */
export const listDesignTemplatesHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const type = (req.query.type as string) || "certificate";
    const templates = await listDesignTemplates(tenantId, type);
    res.json({ success: true, data: templates });
  } catch (err: any) {
    // The yn-udp service being offline is an operational detail, not a
    // certificate-generation bug — report it plainly so the UI can hide
    // the "custom design" option instead of showing a scary 500.
    res.status(503).json({
      success: false,
      message: "Template Designer service is unavailable. " + (err.message || ""),
    });
  }
};

/**
 * GET /api/students/certificates/design-templates/:templateId
 * Fetches one full saved design (including canvasJSON) — used by pages
 * (ID cards, report cards, etc.) that render a preview of the selected
 * custom design before generating/printing.
 */
export const getDesignTemplateHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;
    const template = await getDesignTemplate(tenantId, templateId);
    res.json({ success: true, data: template });
  } catch (err: any) {
    res.status(404).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/design-templates/:templateId/duplicate
 */
export const duplicateDesignTemplateHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;
    const duplicate = await duplicateDesignTemplate(tenantId, templateId);
    res.status(201).json({ success: true, data: duplicate });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/students/certificates/design-templates/:templateId
 */
export const deleteDesignTemplateHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { templateId } = req.params;
    await deleteDesignTemplate(tenantId, templateId);
    res.json({ success: true, message: "Template deleted" });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/:id/design-template/:templateId
 * Body: { purpose?: string }
 * Generates a real PDF from a user-designed YN-UDP template, with this
 * student's and school's data substituted for every {{placeholder}}.
 */
// If the template has any {{exam_name}}/{{marks_obtained}}/{{grade}}/... field,
// the caller can pass examId to fill those with a real result — otherwise
// they stay blank (there's no single exam to report on a student's behalf).
async function getExamPlaceholderData(examId: string | undefined, studentId: string, tenantId: string): Promise<Record<string, any>> {
  if (!examId) return {};
  try {
    const { getReportCardService } = require("../exam/exam.service");
    const rc: any = await getReportCardService(examId, studentId, tenantId);
    const firstSubject = rc.subjectMarks?.[0];
    return {
      exam_name: rc.exam?.name || "",
      exam_date: "",
      subject_name: firstSubject?.subjectName || "",
      marks_obtained: firstSubject?.marksObtained ?? "",
      max_marks: firstSubject?.maxMarks ?? "",
      grade: rc.summary?.grade || "",
      percentage: rc.summary?.percentage ?? "",
      rank: rc.summary?.rank ?? "",
      result_status: rc.summary?.status || "",
      total_marks: rc.summary?.totalMarks ?? "",
      pass_marks: "",
      remarks: "",
    };
  } catch {
    return {}; // exam not found / no results yet — leave the fields blank, don't fail the certificate
  }
}

// Best-effort: the student's most recent fee payment, used to fill
// {{total_fee}}/{{receipt_no}}/... when the template has fee fields. No
// selection UI for this one — unlike exams (several exams can exist for a
// class), "most recent payment" is an unambiguous, reasonable default.
async function getLatestFeePlaceholderData(studentId: string, tenantId: string): Promise<Record<string, any>> {
  try {
    const enrollment = await (prisma as any).enrollment.findFirst({
      where: { studentId, tenantId, isDeleted: false },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (!enrollment) return {};
    // Model is "Payment" (not "FeePayment") — see schema.prisma's
    // StudentFee.payments relation. Each Payment is one receipt; the
    // totals/balance live on its related StudentFee.
    const payment = await (prisma as any).payment.findFirst({
      where: { tenantId, isDeleted: false, studentFee: { enrollmentId: enrollment.id } },
      orderBy: { paymentDate: "desc" },
      include: { studentFee: true },
    });
    if (!payment) return {};
    const sf = payment.studentFee;
    return {
      total_fee: sf?.totalAmount ?? "",
      paid_amount: sf?.paidAmount ?? payment.amount ?? "",
      balance_amount: sf?.balanceAmount ?? "",
      due_date: sf?.dueDate ? new Date(sf.dueDate).toLocaleDateString("en-IN") : "",
      receipt_no: payment.receiptNo || "",
      payment_mode: payment.method || "",
      payment_date: payment.paymentDate ? new Date(payment.paymentDate).toLocaleDateString("en-IN") : "",
      fee_month: "",
      fee_type: "",
      discount: sf?.discountAmount ?? "",
      fine_amount: sf?.fineAmount ?? "",
      transaction_id: payment.reference || "",
    };
  } catch {
    return {}; // no fee data available — leave the fields blank, don't fail the certificate
  }
}

// Builds the full {{placeholder}}: value map for a student — every field
// the YN-UDP designer's DB Fields panel / AI Generate can insert. Shared by
// the "preview fields before generating" endpoint and the actual generate
// endpoint, so what the user reviews is exactly what gets used.
async function buildCertificateDataForStudent(
  studentId: string,
  tenantId: string,
  opts: { purpose?: string; examId?: string }
): Promise<Record<string, any>> {
  const student = await getStudentForCertificate(studentId, tenantId);
  const tenant = await getTenantInfo(tenantId);
  const [photoBuffer, principalSig, examData, feeData] = await Promise.all([
    getImageBuffer((student as any).photoUrl),
    getActiveSignature(tenantId),
    getExamPlaceholderData(opts.examId, studentId, tenantId),
    getLatestFeePlaceholderData(studentId, tenantId),
  ]);

  const toDataUri = (buf: Buffer | null) => (buf ? `data:image/png;base64,${buf.toString("base64")}` : "");
  let qrDataUri = "";
  try {
    const qrBuf = await QRCode.toBuffer(
      `Student: ${student.fullName || student.firstName}\nAdmission No: ${student.admissionNo}\nSchool: ${tenant?.name || ""}`,
      { width: 120, margin: 1 }
    );
    qrDataUri = toDataUri(qrBuf);
  } catch {
    /* QR is optional — template just won't have it filled in */
  }

  const s: any = student;
  const t: any = tenant;
  // Covers every {{placeholder}} the YN-UDP designer's "DB Fields" panel
  // (and its AI Generate feature) can insert — see yn-udp/client's
  // CanvasEditor.tsx DB_FIELDS and yn-udp/server's ai.routes.ts
  // AVAILABLE_FIELDS. A field with no real data in a certificate's
  // context (exam/fee/attendance/transport/library) falls back to an
  // empty string rather than being left as a literal "{{field}}".
  return {
    // Student
    student_name: student.fullName || `${student.firstName} ${student.lastName}`,
    first_name: s.firstName || "",
    last_name: s.lastName || "",
    father_name: student.fatherName || "",
    mother_name: student.motherName || "",
    dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
    gender: s.gender || "",
    class_name: student.className || "",
    section_name: student.sectionName || "",
    roll_number: s.rollNumber || "",
    admission_no: student.admissionNo || "",
    sr_no: s.srNo || "",
    phone: s.phone || s.fatherPhone || "",
    email: s.email || "",
    address: s.address || "",
    city: s.city || "",
    state: s.state || "",
    pincode: s.pincode || "",
    blood_group: s.bloodGroup || "",
    category: s.category || "General",
    religion: s.religion || "",
    caste: s.caste || "",
    nationality: s.nationality || "Indian",
    aadhar_no: s.aadharNo || "",
    emergency_contact: s.emergencyContact || s.fatherPhone || "",
    // Parent
    guardian_name: s.guardianName || student.fatherName || "",
    father_occupation: s.fatherOccupation || "",
    mother_occupation: s.motherOccupation || "",
    father_phone: s.fatherPhone || "",
    mother_phone: s.motherPhone || "",
    father_email: s.fatherEmail || "",
    mother_email: s.motherEmail || "",
    parent_address: s.address || "",
    annual_income: s.annualIncome || "",
    // School
    school_name: tenant?.name || "",
    school_address: tenant?.address || "",
    school_phone: tenant?.phone || "",
    school_email: tenant?.email || "",
    school_website: t.website || "",
    principal_name: principalSig?.personName || "",
    principal_signature: toDataUri(principalSig?.buf || null),
    school_affiliation: tenant?.affiliationNo || "",
    school_code: t.code || t.schoolCode || "",
    district: t.district || "",
    board_name: t.boardName || "",
    school_logo: toDataUri(await getImageBuffer(tenant?.logoUrl)),
    // Academic / general
    academic_year: student.academicYearName || "",
    current_date: new Date().toLocaleDateString("en-IN"),
    session: student.academicYearName || "",
    purpose: opts.purpose || "Official use",
    photo: toDataUri(photoBuffer),
    qr_code: qrDataUri,
    serial_number: "",
    barcode: "",
    page_number: "1",
    watermark_text: "",
    term: "",
    month_year: new Date().toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    // Exam / Fee / Attendance / Teacher / Transport / Library — no data in
    // a certificate's context; left blank instead of showing "{{...}}".
    exam_name: "", exam_type: "", subject_name: "", marks_obtained: "", max_marks: "",
    grade: "", percentage: "", rank: "", result_status: "", total_marks: "", pass_marks: "", exam_date: "", remarks: "",
    total_fee: "", paid_amount: "", balance_amount: "", due_date: "", receipt_no: "", payment_mode: "",
    payment_date: "", fee_month: "", fee_type: "", discount: "", fine_amount: "", transaction_id: "",
    total_days: "", present_days: "", absent_days: "", attendance_percentage: "", leave_days: "", late_days: "", month_name: "",
    teacher_name: "", teacher_phone: "", teacher_email: "", teacher_subject: "", teacher_designation: "", teacher_qualification: "", employee_id: "",
    bus_number: "", route_name: "", stop_name: "", driver_name: "", driver_phone: "", pickup_time: "", drop_time: "",
    book_name: "", book_id: "", issue_date: "", return_date: "", fine: "", author_name: "", isbn: "",
    // Real exam/fee data (when available) overrides the blanks above.
    ...examData,
    ...feeData,
  };
}

/**
 * GET /api/students/certificates/:id/design-template/:templateId/fields?examId=
 * Returns only the {{placeholders}} THIS template actually uses, each with
 * its auto-computed value — so the UI can show an editable form (with every
 * relevant field pre-filled) before the user generates the certificate.
 */
export const getDesignTemplateFieldsHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const templateId = req.params.templateId;
    const examId = req.query.examId as string | undefined;

    const [template, data] = await Promise.all([
      getDesignTemplate(tenantId, templateId),
      buildCertificateDataForStudent(studentId, tenantId, { examId }),
    ]);

    const usedKeys = extractPlaceholderKeys(template.canvasJSON);
    const fields = usedKeys
      // Image fields (photo/logo/signature/QR) are auto-filled pictures,
      // not something to type into a text box — skip them in the form.
      .filter((k) => !["photo", "school_logo", "principal_signature", "qr_code", "barcode"].includes(k))
      .map((key) => ({ key, value: data[key] ?? "" }));

    res.json({ success: true, data: { fields, templateName: template.name } });
  } catch (err: any) {
    res.status(err.message === "Template not found" ? 404 : 500).json({ success: false, message: err.message });
  }
};

export const generateFromDesignTemplateHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const studentId = req.params.id;
    const templateId = req.params.templateId;
    const { purpose, examId, overrides } = req.body || {};

    const data = await buildCertificateDataForStudent(studentId, tenantId, { purpose, examId });
    // Whatever the user edited in the review form wins over the auto-computed value.
    if (overrides && typeof overrides === "object") {
      for (const key of Object.keys(overrides)) {
        if (overrides[key] !== undefined && overrides[key] !== null) data[key] = overrides[key];
      }
    }

    const student = await getStudentForCertificate(studentId, tenantId);
    const { pdfBuffer, templateName } = await generateCustomCertificatePDF(tenantId, templateId, data);
    const certNo = `CD-${Date.now()}`;
    const fileUrl = await saveCertificatePdf(pdfBuffer, studentId, "custom-design", certNo);

    await saveCertificateRecord(tenantId, studentId, "CUSTOM", certNo, req.user?.name || "Admin", {
      templateId,
      templateName,
      fileUrl,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="certificate_${student.admissionNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    res.status(err.message === "Template not found" ? 404 : 500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/students/certificates/bulk-certificate
 * Body: { studentIds: string[], type: "bonafide"|"character"|"study", options?: object }
 */
export const bulkCertificateHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { studentIds, type, options } = req.body;

    if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ success: false, message: "studentIds array is required" });
    }
    if (!type) {
      return res.status(400).json({ success: false, message: "Certificate type is required" });
    }

    // Was: 1 getStudentForCertificate() + 1 generateCertificateNo() (count query)
    // + 2 writes, ALL awaited one student at a time (N+1, 4N queries in series).
    // Fix: batch-fetch all students in ONE query, reserve certificate numbers
    // from a SINGLE count query (assigned sequentially in memory so parallel
    // writes below can't race on the same number), then run the per-student
    // writes concurrently.
    const students = await prisma.student.findMany({
      where: { id: { in: studentIds }, tenantId },
      select: { id: true, fullName: true, firstName: true, lastName: true, admissionNo: true },
    });
    const studentMap = new Map<string, (typeof students)[number]>(
      students.map((s) => [s.id, s])
    );

    const existingCount = await (prisma.certificate as any)
      .count({ where: { tenantId, type } })
      .catch(() => 0);
    const prefix = type.substring(0, 3).toUpperCase();
    const yearSuffix = new Date().getFullYear().toString().slice(-2);

    const errors: { studentId: string; error: string }[] = [];

    const tasks = studentIds.map((studentId: string, idx: number) => {
      const student = studentMap.get(studentId);
      if (!student) {
        errors.push({ studentId, error: "Student not found" });
        return Promise.resolve(null);
      }
      const certificateNo = `${prefix}/${yearSuffix}/${(existingCount + idx + 1).toString().padStart(5, "0")}`;

      return (async () => {
        await saveCertificateRecord(tenantId, studentId, type, certificateNo, req.user?.name || "Admin", options);

        await prisma.studentTimelineEntry.create({
          data: {
            studentId, tenantId, type: "certificate",
            title: `${type.charAt(0).toUpperCase() + type.slice(1)} Certificate Generated (Bulk)`,
            description: `Certificate No: ${certificateNo}`,
            createdBy: req.user?.name || "Admin",
          },
        }).catch(() => null);

        return {
          studentId,
          name: student.fullName || `${student.firstName} ${student.lastName}`,
          certificateNo,
          status: "ISSUED",
        };
      })().catch((e: any) => {
        errors.push({ studentId, error: e.message });
        return null;
      });
    });

    const settled = await Promise.all(tasks);
    const results = settled.filter(Boolean) as { studentId: string; name: string; certificateNo: string; status: string }[];

    res.json({
      success: true,
      data: { generated: results.length, failed: errors.length, results, errors },
      message: `Bulk certificates: ${results.length} generated, ${errors.length} failed`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
