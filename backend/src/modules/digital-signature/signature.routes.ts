import { Router } from "express";
import {
  uploadSignature,
  listSignatures,
  getSignature,
  signDocument,
  verifySignature,
  revokeSignature,
  deleteSignature,
  getSignedDocuments,
} from "./signature.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { allowRoles } from "../../middleware/role.middleware";

const router = Router();
const SIGNATURE_WRITE_ROLES = allowRoles("ADMIN", "TENANT_ADMIN", "FOUNDER", "PRINCIPAL", "SUPER_ADMIN");

// Public verification endpoint (no auth needed)
router.get("/verify/:code", verifySignature);

// Authenticated routes
router.use(authMiddleware);
router.use(resolveTenant);

// Signature management
router.post("/upload", SIGNATURE_WRITE_ROLES, uploadSignature);
router.get("/", listSignatures);
router.get("/documents", getSignedDocuments);
router.get("/:id", getSignature);
router.post("/sign/:documentId", SIGNATURE_WRITE_ROLES, signDocument);
router.post("/revoke/:signedDocId", SIGNATURE_WRITE_ROLES, revokeSignature);
router.delete("/:id", SIGNATURE_WRITE_ROLES, deleteSignature);

export default router;
