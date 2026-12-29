import crypto from "crypto";
import { studyMaterialsRepository } from "./study-materials.repository";

// Implementation Blueprint v1.0 §6 standard — BOM validation, barcode
// generation, and stock decrement all live here.

const VALID_DISPATCH_STATUSES = ["PENDING", "DISPATCHED", "DELIVERED"];

export const createKitService = async (data: any, tenantId: string) => {
  if (!data.name) throw new Error("name is required");
  if (data.items !== undefined && !Array.isArray(data.items)) throw new Error("items must be an array of { itemName, quantity }");
  return studyMaterialsRepository.createKit(tenantId, data);
};

export const getKitsService = (tenantId: string) => studyMaterialsRepository.findKits(tenantId);

// Barcode format: KIT-<8 hex chars>-<epoch base36> — unique enough per
// tenant without needing a sequence counter; uniqueness is still
// enforced by the DB (@@unique([tenantId, barcodeCode])).
const generateBarcode = () => `KIT-${crypto.randomBytes(4).toString("hex").toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

export const issueKitService = async (data: { kitId: string; studentId: string }, tenantId: string) => {
  const { kitId, studentId } = data;
  if (!kitId || !studentId) throw new Error("kitId and studentId are required");
  const kit = await studyMaterialsRepository.findKitById(tenantId, kitId);
  if (!kit) throw new Error("Kit not found");
  if (!kit.isActive) throw new Error("This kit is inactive");
  if (kit.stockQuantity <= 0) throw new Error(`"${kit.name}" is out of stock`);
  const student = await studyMaterialsRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  const barcodeCode = generateBarcode();
  const issue = await studyMaterialsRepository.createIssue(tenantId, kitId, studentId, barcodeCode);
  await studyMaterialsRepository.decrementStock(kitId);
  return issue;
};

export const updateDispatchService = async (issueId: string, data: any, tenantId: string) => {
  const issue = await studyMaterialsRepository.findIssueById(tenantId, issueId);
  if (!issue) throw new Error("Issue not found");
  if (!data.dispatchStatus || !VALID_DISPATCH_STATUSES.includes(data.dispatchStatus)) {
    throw new Error(`dispatchStatus must be one of: ${VALID_DISPATCH_STATUSES.join(", ")}`);
  }
  const updateData: any = { dispatchStatus: data.dispatchStatus };
  if (data.courierName !== undefined) updateData.courierName = data.courierName || null;
  if (data.trackingNumber !== undefined) updateData.trackingNumber = data.trackingNumber || null;
  if (data.dispatchStatus === "DISPATCHED") updateData.dispatchedAt = new Date();
  if (data.dispatchStatus === "DELIVERED") updateData.deliveredAt = new Date();
  return studyMaterialsRepository.updateDispatch(issueId, updateData);
};

// "GET /inventory" per blueprint §6 — kit list with live stock +
// issued-count, so an admin can see what's running low.
export const getInventoryService = async (tenantId: string) => {
  const kits = await studyMaterialsRepository.findKits(tenantId);
  return Promise.all(
    kits.map(async (kit) => ({
      id: kit.id,
      name: kit.name,
      courseTag: kit.courseTag,
      stockQuantity: kit.stockQuantity,
      issuedCount: await studyMaterialsRepository.countIssuesForKit(tenantId, kit.id),
      isActive: kit.isActive,
    }))
  );
};

export const getIssuesForKitService = (tenantId: string, kitId: string) => studyMaterialsRepository.findIssuesForKit(tenantId, kitId);
