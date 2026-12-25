// ══════════════════════════════════════════════════════════════════════════════
// CUSTOM CERTIFICATE SERVICE — bridges the YN-UDP visual template designer
// (a separate microservice: yn-udp/client on :5173, yn-udp/server on :5001)
// into certificate generation, so a user-designed template actually produces
// a real, downloadable PDF — not just a canvas preview.
//
// YN-UDP's own API only returns canvas JSON with {{placeholders}} replaced
// (see yn-udp/server/src/controllers/template.controller.ts -> renderTemplate).
// It does not — yet — turn that into a PDF file. This service does that part:
// it fetches the template, substitutes real student/school data, and draws
// every element (rect/circle/line/text/field/image) onto a PDFKit document.
//
// REQUIREMENTS for this to work at runtime (cannot be set up from here):
//   1. The yn-udp server must be running (cd yn-udp && npm run dev, or just
//      yn-udp/server with `npm run dev`) and reachable at YN_UDP_API_URL
//      (defaults to http://localhost:5001).
//   2. yn-udp/server/.env's JWT_SECRET must be the SAME value as this
//      backend's JWT_SECRET (its own auth middleware enforces this).
//   3. yn-udp/server/.env's DATABASE_URL should point at the SAME MongoDB
//      as this backend, so tenantId values line up.
//
// KNOWN LIMITATION: PDFKit's built-in fonts (Helvetica etc.) only render
// Latin-script text. A template with Hindi/other non-Latin text will show
// blank/garbled glyphs until a Unicode-supporting .ttf font is added to the
// backend and registered with doc.registerFont() — ask to add this next if
// you need Hindi certificates.
// ══════════════════════════════════════════════════════════════════════════════

import axios from "axios";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { generateToken } from "../../utils/jwt";

const YN_UDP_API_URL = process.env.YN_UDP_API_URL || "http://localhost:5001";

// Server-to-server call into yn-udp, authenticated with a short-lived token
// this backend mints itself (same JWT_SECRET) — no end-user token needed.
async function callYnUdp(path: string, tenantId: string): Promise<any> {
  const token = generateToken({ tenantId, userId: "system", role: "ADMIN" });
  const resp = await axios.get(`${YN_UDP_API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 8000,
  });
  return resp.data;
}

// Same server-to-server auth as callYnUdp, for POST/DELETE calls (e.g.
// duplicate/delete a design) that the GET-only helper above can't make.
async function callYnUdpMutate(method: "post" | "delete", path: string, tenantId: string): Promise<any> {
  const token = generateToken({ tenantId, userId: "system", role: "ADMIN" });
  const resp = await axios.request({
    method,
    url: `${YN_UDP_API_URL}${path}`,
    headers: { Authorization: `Bearer ${token}` },
    timeout: 8000,
  });
  return resp.data;
}

// POST /api/templates/:id/duplicate
export async function duplicateDesignTemplate(tenantId: string, templateId: string): Promise<any> {
  const data = await callYnUdpMutate("post", `/api/templates/${templateId}/duplicate`, tenantId);
  if (!data?.success) throw new Error(data?.message || "Failed to duplicate template");
  return data.data;
}

// DELETE /api/templates/:id
export async function deleteDesignTemplate(tenantId: string, templateId: string): Promise<void> {
  const data = await callYnUdpMutate("delete", `/api/templates/${templateId}`, tenantId);
  if (!data?.success) throw new Error(data?.message || "Failed to delete template");
}

export interface DesignTemplateSummary {
  id: string;
  name: string;
  type: string;
  category?: string | null;
  thumbnail?: string | null;
  pageWidth: number;
  pageHeight: number;
  orientation: string;
  // Present so the frontend can draw a live mini-preview tile without a
 // separately-generated thumbnail image.
  canvasJSON?: any;
}

// GET /api/templates?type=... — list this tenant's saved designs.
export async function listDesignTemplates(tenantId: string, type: string = "certificate"): Promise<DesignTemplateSummary[]> {
  const data = await callYnUdp(`/api/templates?type=${encodeURIComponent(type)}`, tenantId);
  return data?.data || [];
}

// GET /api/templates/:id — the raw template (canvasJSON still has {{placeholders}}).
export async function getDesignTemplate(tenantId: string, templateId: string): Promise<any> {
  const data = await callYnUdp(`/api/templates/${templateId}`, tenantId);
  if (!data?.success || !data?.data) throw new Error("Template not found");
  return data.data;
}

// The YN-UDP designer's "DB FIELDS" panel lets {{photo}}, {{school_logo}},
// and {{qr_code}} be inserted into a plain text/field element — there is
// no separate "bind an image field" step, so a user who clicks one from
// that list ends up with a text box, not an image box. Auto-upgrade those
// specific elements to type "image" before substitution runs, so the
// certificate shows the actual picture instead of leaving it blank (or,
// before the earlier fix, printing the raw base64 as runaway text).
const IMAGE_PLACEHOLDER_KEYS = ["photo", "school_logo", "qr_code", "principal_signature"];

// Every distinct {{field}} name actually referenced anywhere in a
// template's elements — used to build a "review before you generate" form
// that only shows fields this specific design uses (not all 70+ possible
// ones).
export function extractPlaceholderKeys(canvasJSON: any): string[] {
  const keys = new Set<string>();
  const str = JSON.stringify(canvasJSON || {});
  const re = /\{\{(\w+)\}\}/g;
  let m;
  while ((m = re.exec(str))) keys.add(m[1]);
  return Array.from(keys);
}

function autoFixImageFields(canvasJSON: any): any {
  if (!canvasJSON || !Array.isArray(canvasJSON.elements)) return canvasJSON;
  const elements = canvasJSON.elements.map((el: any) => {
    if ((el.type === "text" || el.type === "field") && typeof el.text === "string") {
      const match = el.text.trim().match(/^\{\{(\w+)\}\}$/);
      if (match && IMAGE_PLACEHOLDER_KEYS.includes(match[1])) {
        return { ...el, type: "image", imageSrc: el.text };
      }
    }
    return el;
  });
  return { ...canvasJSON, elements };
}

// Same placeholder-substitution approach as yn-udp's own renderTemplate
// controller (safe JSON-string replace), so behaviour matches what the
// designer's own "Preview" already does.
function substitutePlaceholders(canvasJSON: any, data: Record<string, any>): any {
  let canvasStr = JSON.stringify(canvasJSON || {});
  for (const key of Object.keys(data)) {
    const placeholder = `{{${key}}}`;
    const safeValue = JSON.stringify(String(data[key] ?? "")).slice(1, -1);
    canvasStr = canvasStr.replace(new RegExp(placeholder.replace(/[{}]/g, "\\$&"), "g"), safeValue);
  }
  try {
    return JSON.parse(canvasStr);
  } catch {
    // A substituted value contained characters that broke JSON (e.g. an
    // un-escaped quote in a name) — fail safe to the un-substituted canvas
    // rather than crashing certificate generation.
    return canvasJSON;
  }
}

function applyFillStroke(doc: PDFKit.PDFDocument, el: any) {
  const hasFill = el.fill && el.fill !== "transparent";
  const hasStroke = el.stroke && el.stroke !== "transparent" && (el.strokeWidth || 0) > 0;
  if (el.strokeWidth) doc.lineWidth(el.strokeWidth);
  if (hasFill && hasStroke) {
    doc.fillColor(el.fill).strokeColor(el.stroke).fillAndStroke(el.fill, el.stroke);
  } else if (hasFill) {
    doc.fillColor(el.fill).fill();
  } else if (hasStroke) {
    doc.strokeColor(el.stroke).stroke();
  }
}

async function drawElement(doc: PDFKit.PDFDocument, el: any) {
  const x = el.x || 0, y = el.y || 0, w = el.width || 0, h = el.height || 0;
  doc.save();
  doc.opacity(el.opacity !== undefined ? el.opacity : 1);
  if (el.rotation) {
    doc.rotate(el.rotation, { origin: [x + w / 2, y + h / 2] });
  }

  try {
    switch (el.type) {
      case "rect": {
        if (el.borderRadius) doc.roundedRect(x, y, w, h, el.borderRadius);
        else doc.rect(x, y, w, h);
        applyFillStroke(doc, el);
        break;
      }
      case "circle": {
        const r = Math.min(w, h) / 2;
        doc.circle(x + w / 2, y + h / 2, r);
        applyFillStroke(doc, el);
        break;
      }
      case "line": {
        doc.moveTo(x, y + h / 2).lineTo(x + w, y + h / 2);
        doc.lineWidth(el.strokeWidth || 1).strokeColor(el.stroke || "#000000").stroke();
        break;
      }
      case "text":
      case "field": {
        const text = String(el.text ?? "");
        // If an image placeholder (e.g. {{photo}}) was dropped into a
        // text/field element instead of an image element's imageSrc, the
        // substituted value is a giant base64 data URI. Printing that as
        // text makes PDFKit wrap it across thousands of pages. Skip it —
        // there is nothing sensible to show as text here anyway.
        if (/^data:image\//i.test(text) || text.length > 500) {
          break;
        }
        doc.fillColor(el.color || "#000000");
        doc.font(el.fontWeight === "bold" ? "Helvetica-Bold" : "Helvetica");

        // Auto-shrink-to-fit: the designer lets a user bump a field's font
        // size up without resizing its box. PDFKit would then wrap that
        // text onto a 2nd line, which overflows into whatever is
        // positioned below it (fixed-position elements don't reflow).
        // Shrinking the font so the text stays on ONE line within its box
        // keeps the rest of the layout intact — same idea as PowerPoint's
        // "shrink text on overflow".
        let fontSize = el.fontSize || 12;
        if (w && text) {
          doc.fontSize(fontSize);
          const MIN_FONT_SIZE = 6;
          while (fontSize > MIN_FONT_SIZE && doc.widthOfString(text) > w) {
            fontSize -= 1;
            doc.fontSize(fontSize);
          }
        } else {
          doc.fontSize(fontSize);
        }

        if (el.curve) {
          // Same arc-text approach as the designer's canvas preview, so
          // the printed certificate matches what was designed.
          const centerX = x + w / 2;
          const radius = Math.max(40, 20000 / Math.abs(el.curve));
          const sign = el.curve > 0 ? -1 : 1;
          const centerY = y + fontSize + sign * radius;
          const totalWidth = doc.widthOfString(text);
          const totalAngle = totalWidth / radius;
          let angle = -totalAngle / 2;
          for (const ch of text) {
            const chWidth = doc.widthOfString(ch);
            const chAngle = chWidth / radius;
            const theta = angle + chAngle / 2;
            const px = centerX + radius * Math.sin(theta);
            const py = centerY - sign * radius * Math.cos(theta);
            doc.save();
            doc.rotate((sign * theta * 180) / Math.PI, { origin: [px, py] });
            doc.text(ch, px - chWidth / 2, py - fontSize / 2, { lineBreak: false });
            doc.restore();
            angle += chAngle;
          }
        } else {
          doc.text(text, x, y, {
            width: w || undefined,
            align: (el.textAlign as any) || "left",
            lineBreak: false,
          });
        }
        break;
      }
      case "image": {
        if (typeof el.imageSrc === "string" && el.imageSrc.startsWith("data:")) {
          const base64 = el.imageSrc.split(",")[1];
          if (base64) {
            const buf = Buffer.from(base64, "base64");
            // "fit" (not width/height) preserves the photo/logo's own aspect
            // ratio within the box instead of stretching it.
            doc.image(buf, x, y, { fit: [w || 100, h || 100], align: "center", valign: "center" });
          }
        }
        break;
      }
      case "qr": {
        const value = String(el.text ?? "").trim();
        if (value && !/\{\{/.test(value)) {
          try {
            const dataUrl = await QRCode.toDataURL(value, { margin: 1, width: 256 });
            const base64 = dataUrl.split(",")[1];
            if (base64) doc.image(Buffer.from(base64, "base64"), x, y, { fit: [w || 100, h || 100] });
          } catch { /* skip a bad QR value rather than failing the whole PDF */ }
        }
        break;
      }
      case "barcode": {
        // No server-side barcode renderer yet — show the encoded value as
        // monospace text so the data is still on the printed page.
        const value = String(el.text ?? "").trim();
        if (value && !/\{\{/.test(value)) {
          doc.rect(x, y, w || 160, h || 50).strokeColor("#333333").lineWidth(1).stroke();
          doc.fontSize(10).font("Helvetica").fillColor("#111111")
            .text(value, x, y + (h || 50) / 2 - 5, { width: w || 160, align: "center", lineBreak: false });
        }
        break;
      }
      case "table": {
        const rows = el.rows || 3, cols = el.cols || 3;
        const cellW = (w || 300) / cols, cellH = (h || 150) / rows;
        const data: string[][] = el.cellText || [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = x + c * cellW, cy = y + r * cellH;
            const isHeader = el.headerRow && r === 0;
            doc.rect(cx, cy, cellW, cellH).fillColor(isHeader ? (el.fill || "#1e3a8a") : "#ffffff").fill();
            doc.rect(cx, cy, cellW, cellH).strokeColor(el.stroke || "#d1d5db").lineWidth(el.strokeWidth || 1).stroke();
            const txt = data[r]?.[c] || "";
            doc.fontSize(el.fontSize || 10).font(isHeader ? "Helvetica-Bold" : "Helvetica")
              .fillColor(isHeader ? "#ffffff" : (el.color || "#111827"))
              .text(txt, cx + 3, cy + cellH / 2 - (el.fontSize || 10) / 2, { width: cellW - 6, align: "center", lineBreak: false });
          }
        }
        break;
      }
      default:
        break; // unknown/container element types (e.g. "certificate" metadata) are skipped
    }
  } catch {
    /* one bad element should never take down the whole certificate */
  }

  doc.restore();
}

// Draws a resolved (placeholders-already-substituted) canvasJSON.elements[]
// design onto a brand-new PDF page and returns the PDF bytes.
export async function renderDesignTemplateToPDF(
  canvasJSON: any,
  pageWidth: number,
  pageHeight: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [pageWidth || 794, pageHeight || 1123], margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageBg = canvasJSON?.pageBg;
    if (pageBg && pageBg !== "transparent") {
      doc.rect(0, 0, pageWidth || 794, pageHeight || 1123).fill(pageBg);
      doc.fillColor("#000000");
    }

    const elements: any[] = Array.isArray(canvasJSON?.elements) ? canvasJSON.elements : [];
    // drawElement is async (QR codes need a network-free but async encode
    // step) — the Promise executor above isn't async, so run the element
    // loop in an IIFE and call doc.end() only once every element is drawn.
    (async () => {
      for (const el of elements) {
        await drawElement(doc, el);
      }
      doc.end();
    })();
  });
}

// Convenience: fetch + substitute + render, in one call.
export async function generateCustomCertificatePDF(
  tenantId: string,
  templateId: string,
  data: Record<string, any>
): Promise<{ pdfBuffer: Buffer; templateName: string }> {
  const template = await getDesignTemplate(tenantId, templateId);
  const fixedCanvas = autoFixImageFields(template.canvasJSON);
  const resolvedCanvas = substitutePlaceholders(fixedCanvas, data);
  const pdfBuffer = await renderDesignTemplateToPDF(resolvedCanvas, template.pageWidth, template.pageHeight);
  return { pdfBuffer, templateName: template.name };
}
