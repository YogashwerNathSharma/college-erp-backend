
// ═══════════════════════════════════════════════════════════
// signature.routes.ts — Signature Master CRUD Routes
// Place at: src/modules/signature/signature.routes.ts
// ═══════════════════════════════════════════════════════════

import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";

import {
  getAllSignatures,
  createSignature,
  updateSignature,
  deleteSignature,
  getDeletedSignatures,
  restoreSignature,
} from "./signature.controller";

import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { allowRoles } from "../../middleware/role.middleware";

const router = Router();

// ============================================================
// Multer Config — Save to uploads/signatures/
// ============================================================


// Ensure directory exists

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req: any, file: any, cb: any) => {
    const allowed = [".png", ".jpg", ".jpeg", ".webp", ".gif"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files allowed (png, jpg, jpeg, webp, gif)"));
    }
  },
});

// ============================================================
// 🔐 Middleware — Auth + Tenant + Admin Only
// ============================================================

router.use(authMiddleware, resolveTenant);

// ============================================================
// ROUTES
// ============================================================

// GET /api/signature — Get all signatures for tenant. Read-only, open to any authenticated
// role (still tenant-scoped by resolveTenant above) -- this is what every print page
// (Students, Exams, Fee Receipts, etc.) calls to put the Principal's signature on a printout,
// so restricting it to ADMIN only (as this used to be) silently blank-printed the signature
// for every other role, e.g. Founder, Principal, Teacher.
router.get("/", getAllSignatures);

// Changing or removing a signature stays ADMIN-only.
router.post("/", allowRoles("ADMIN"), upload.single("image"), createSignature);

router.put("/:id", allowRoles("ADMIN"), upload.single("image"), updateSignature);

// GET /api/signature/recycle-bin — deleted signatures
router.get("/recycle-bin", allowRoles("ADMIN"), getDeletedSignatures);

router.delete("/:id", allowRoles("ADMIN"), deleteSignature);

router.patch("/:id/restore", allowRoles("ADMIN"), restoreSignature);

export default router;
