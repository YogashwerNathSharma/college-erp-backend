// ─────────────────────────────────────────────────────────────────────────
// YN-UDP Template Designer — shared frontend helpers.
//
// yn-udp has no login screen of its own: every request to it needs a
// short-lived session token minted server-side by THIS ERP's backend
// (GET /api/students/certificates/designer-session-token — the name says
// "certificates" for historical reasons, but it's generic: any tenant/role
// can use it for any template type). Calling yn-udp directly from the
// browser without that token always fails with "No token provided".
//
// Use these helpers instead of hand-rolling yn-udp URLs/fetches in each
// page — that duplication is exactly how the designer ended up broken in
// 10 different places (hardcoded localhost, missing auth tokens).
// ─────────────────────────────────────────────────────────────────────────
import axios from "axios";
import { API_BASE_URL } from "../config/api";

function authHeaders() {
  return { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } };
}

// Dev mode -> local yn-udp dev server; a real build (Render) -> the deployed yn-udp service.
export const getYnUdpDesignerUrl = (): string =>
  (import.meta as any).env?.VITE_YN_UDP_URL ||
  ((import.meta as any).env?.DEV ? "http://localhost:5173" : "https://college-erp-backend-gdyz.onrender.com");

// Fetches a fresh one-time token and opens the designer (optionally a
// specific template's editor) in a new tab, properly authenticated.
export async function openYnUdpDesigner(templateId?: string): Promise<void> {
  try {
    const res = await axios.get(
      `${API_BASE_URL}/api/students/certificates/designer-session-token`,
      authHeaders()
    );
    const token = res.data?.data?.token;
    const base = getYnUdpDesignerUrl();
    const path = templateId ? `${base}/editor/${templateId}` : base;
    window.open(token ? `${path}?token=${encodeURIComponent(token)}` : path, "_blank");
  } catch {
    window.open(getYnUdpDesignerUrl(), "_blank");
  }
}

// Lists this tenant's saved + shared-default YN-UDP designs of a given
// type, via this ERP's own backend (already authenticated) — never calls
// yn-udp directly from the browser.
export async function listYnUdpTemplates(type: string): Promise<any[]> {
  const res = await axios.get(
    `${API_BASE_URL}/api/students/certificates/design-templates?type=${encodeURIComponent(type)}`,
    authHeaders()
  );
  return res.data?.data || [];
}

// Fetches one full template (including canvasJSON) by id, via the backend proxy.
export async function getYnUdpTemplate(templateId: string): Promise<any> {
  const res = await axios.get(
    `${API_BASE_URL}/api/students/certificates/design-templates/${templateId}`,
    authHeaders()
  );
  return res.data?.data;
}

// Duplicates a saved design (works for the tenant's own OR the shared
// default library — the copy always becomes fully owned by this tenant).
export async function duplicateYnUdpTemplate(templateId: string): Promise<any> {
  const res = await axios.post(
    `${API_BASE_URL}/api/students/certificates/design-templates/${templateId}/duplicate`,
    {},
    authHeaders()
  );
  return res.data?.data;
}

// Deletes a template this tenant owns (shared defaults can't be deleted —
// the backend enforces that, this call will just fail for those).
export async function deleteYnUdpTemplate(templateId: string): Promise<void> {
  await axios.delete(
    `${API_BASE_URL}/api/students/certificates/design-templates/${templateId}`,
    authHeaders()
  );
}
