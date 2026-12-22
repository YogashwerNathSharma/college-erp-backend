// ══════════════════════════════════════════════════════════════════════════════
// STUDENT SEARCH ROUTES — Advanced Search & Saved Filters
// Mount at: app.use("/api/students/search", studentSearchRoutes)
// ══════════════════════════════════════════════════════════════════════════════

import { Router, Response } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import {
  advancedSearch,
  quickSearchStudents,
  scanDuplicateStudents,
  manualCheckDuplicates,
  checkDuplicate,
  getSavedFilters,
  createSavedFilter,
  updateSavedFilter,
  toggleDefaultSavedFilter,
  deleteSavedFilter,
  getDeletedSavedFilters,
  restoreSavedFilter,
} from "./student-search.service";

const router = Router();
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ── Quick Search (Top Navbar / Global Search) ────────────────────────────────
router.get("/quick", async (req: any, res: Response) => {
  try {
    const q = String(req.query.q || "").trim();
    const academicYearId = String(req.query.academicYearId || req.academicYearId || "").trim() || undefined;
    const limit = Number(req.query.limit) || 10;
    const results = await quickSearchStudents(req.tenantId, q, academicYearId, limit);
    res.json({ success: true, results });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Advanced Search ──────────────────────────────────────────────────────────
router.post("/advanced", async (req: any, res: Response) => {
  try {
    const result = await advancedSearch(req.tenantId, req.body);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Check Duplicate / Full Scan ──────────────────────────────────────────────
router.get("/check-duplicate", async (req: any, res: Response) => {
  try {
    const { scan, manual, aadharNo, phone, email, admissionNo } = req.query;

    // Full DB duplicate scan for Duplicate Manager UI
    if (String(scan) === "true" || String(scan) === "1") {
      const groups = await scanDuplicateStudents(req.tenantId);
      return res.json({ success: true, data: groups });
    }

    // Manual field lookup for Duplicate Manager UI (returns full student rows)
    if (String(manual) === "true" || String(manual) === "1") {
      const rows = await manualCheckDuplicates(req.tenantId, {
        aadharNo: aadharNo as string,
        phone: phone as string,
        email: email as string,
        admissionNo: admissionNo as string,
      });
      return res.json({ success: true, data: rows });
    }

    // Legacy pre-admission check format
    const result = await checkDuplicate(req.tenantId, {
      aadharNo: aadharNo as string,
      phone: phone as string,
      email: email as string,
      admissionNo: admissionNo as string,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Get Saved Filters ────────────────────────────────────────────────────────
router.get("/saved-filters", async (req: any, res: Response) => {
  try {
    const filters = await getSavedFilters(req.tenantId, req.user.userId);
    res.json({ success: true, data: filters });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Recycle Bin: deleted saved filters (MUST be before :id routes) ──────────
router.get("/saved-filters/recycle-bin", async (req: any, res: Response) => {
  try {
    const filters = await getDeletedSavedFilters(req.tenantId, req.user.userId);
    res.json({ success: true, data: filters });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Create Saved Filter ──────────────────────────────────────────────────────
router.post("/saved-filters", async (req: any, res: Response) => {
  try {
    const { name, description, filters, isDefault, isShared } = req.body;
    if (!name || !filters) {
      return res.status(400).json({ success: false, message: "Name and filters are required" });
    }
    const result = await createSavedFilter(req.tenantId, req.user.userId, {
      name, description, filters, isDefault, isShared,
    });
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── Toggle Default Saved Filter ──────────────────────────────────────────────
router.put("/saved-filters/:id/default", async (req: any, res: Response) => {
  try {
    const result = await toggleDefaultSavedFilter(req.params.id, req.tenantId, req.user.userId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── Update Saved Filter ──────────────────────────────────────────────────────
router.put("/saved-filters/:id", async (req: any, res: Response) => {
  try {
    const result = await updateSavedFilter(req.params.id, req.tenantId, req.user.userId, req.body);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── Delete Saved Filter ──────────────────────────────────────────────────────
router.delete("/saved-filters/:id", async (req: any, res: Response) => {
  try {
    await deleteSavedFilter(req.params.id, req.tenantId, req.user.userId);
    res.json({ success: true, message: "Filter moved to Recycle Bin" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── Restore a saved filter ──────────────────────────────────────────────────
router.patch("/saved-filters/:id/restore", async (req: any, res: Response) => {
  try {
    await restoreSavedFilter(req.params.id, req.tenantId, req.user.userId);
    res.json({ success: true, message: "Filter restored" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

export default router;
