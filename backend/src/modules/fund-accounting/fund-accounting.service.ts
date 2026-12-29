import { fundRepository } from "./fund-accounting.repository";

// Implementation Blueprint v1.0 §6 standard.

const VALID_ENTRY_TYPES = ["INCOME", "EXPENSE"];

export const createLedgerEntryService = async (data: any, tenantId: string) => {
  if (!data.entryType || !VALID_ENTRY_TYPES.includes(data.entryType)) throw new Error(`entryType must be one of: ${VALID_ENTRY_TYPES.join(", ")}`);
  if (!data.category || !data.amount || !data.entryDate) throw new Error("category, amount, and entryDate are required");
  if (data.grantId) {
    const grant = await fundRepository.grantBelongsToTenant(tenantId, data.grantId);
    if (!grant) throw new Error("Grant not found");
  }
  return fundRepository.createLedgerEntry(tenantId, data);
};

export const getLedgerEntriesService = (tenantId: string, grantId?: string, campusId?: string) =>
  fundRepository.findLedgerEntries(tenantId, { ...(grantId && { grantId }), ...(campusId && { campusId }) });

// Generates a Utilization Certificate from actual EXPENSE ledger entries
// in the period — never a manually-typed total, so a UC can never
// overstate what was actually logged against the grant.
export const generateUcService = async (data: any, tenantId: string) => {
  if (!data.grantId || !data.periodStart || !data.periodEnd) throw new Error("grantId, periodStart, and periodEnd are required");
  const grant = await fundRepository.grantBelongsToTenant(tenantId, data.grantId);
  if (!grant) throw new Error("Grant not found");
  const periodStart = new Date(data.periodStart);
  const periodEnd = new Date(data.periodEnd);
  const totalUtilized = await fundRepository.sumUtilizedForGrantInPeriod(tenantId, data.grantId, periodStart, periodEnd);
  return fundRepository.createUC(tenantId, data.grantId, periodStart, periodEnd, totalUtilized);
};

export const getUcsService = (tenantId: string, grantId?: string) => fundRepository.findUCs(tenantId, grantId);

export const submitUcService = async (id: string, tenantId: string) => {
  const uc = await fundRepository.findUCById(tenantId, id);
  if (!uc) throw new Error("UC not found");
  if (uc.status !== "DRAFT") throw new Error(`UC is already "${uc.status}"`);
  return fundRepository.updateUC(id, "SUBMITTED");
};

export const approveUcService = async (id: string, tenantId: string) => {
  const uc = await fundRepository.findUCById(tenantId, id);
  if (!uc) throw new Error("UC not found");
  if (uc.status !== "SUBMITTED") throw new Error(`UC must be SUBMITTED before approval (currently "${uc.status}")`);
  return fundRepository.updateUC(id, "APPROVED");
};

export const createTenderService = async (data: any, tenantId: string) => {
  if (!data.title || !data.estimatedValue) throw new Error("title and estimatedValue are required");
  return fundRepository.createTender(tenantId, data);
};

export const getTendersService = (tenantId: string, status?: string) => fundRepository.findTenders(tenantId, status);

export const publishTenderService = async (id: string, tenantId: string) => {
  const tender = await fundRepository.findTenderById(tenantId, id);
  if (!tender) throw new Error("Tender not found");
  if (tender.status !== "DRAFT") throw new Error(`Tender is already "${tender.status}"`);
  return fundRepository.updateTender(id, { status: "PUBLISHED", publishedAt: new Date() });
};

export const awardTenderService = async (id: string, tenantId: string) => {
  const tender = await fundRepository.findTenderById(tenantId, id);
  if (!tender) throw new Error("Tender not found");
  if (tender.status !== "PUBLISHED") throw new Error(`Tender must be PUBLISHED before award (currently "${tender.status}")`);
  return fundRepository.updateTender(id, { status: "AWARDED" });
};

// A PO can be raised standalone or against an awarded tender.
export const createPoService = async (data: any, tenantId: string) => {
  if (!data.vendorName || !data.amount) throw new Error("vendorName and amount are required");
  if (data.tenderId) {
    const tender = await fundRepository.findTenderById(tenantId, data.tenderId);
    if (!tender) throw new Error("Tender not found");
    if (tender.status !== "AWARDED") throw new Error(`Tender must be AWARDED to raise a PO against it (currently "${tender.status}")`);
  }
  return fundRepository.createPO(tenantId, data);
};

export const getPosService = (tenantId: string, status?: string) => fundRepository.findPOs(tenantId, status);

// GRN (Goods Receipt Note) acknowledgement per blueprint's PR/PO/GRN flow.
export const recordGrnService = async (id: string, data: any, tenantId: string) => {
  const po = await fundRepository.findPOById(tenantId, id);
  if (!po) throw new Error("Purchase order not found");
  if (po.status === "CLOSED") throw new Error("Purchase order is already closed");
  return fundRepository.updatePO(id, { status: "GRN_RECEIVED", grnDate: new Date(), grnNotes: data.grnNotes || null });
};

export const closePoService = async (id: string, tenantId: string) => {
  const po = await fundRepository.findPOById(tenantId, id);
  if (!po) throw new Error("Purchase order not found");
  if (po.status !== "GRN_RECEIVED") throw new Error("PO must have GRN received before closing");
  return fundRepository.updatePO(id, { status: "CLOSED" });
};

const VALID_STIPEND_TYPES = ["JRF", "SRF"];

export const createStipendService = async (data: any, tenantId: string) => {
  if (!data.scholarId || !data.stipendType || !data.amount || !data.month) throw new Error("scholarId, stipendType, amount, and month are required");
  if (!VALID_STIPEND_TYPES.includes(data.stipendType)) throw new Error(`stipendType must be one of: ${VALID_STIPEND_TYPES.join(", ")}`);
  const scholar = await fundRepository.scholarBelongsToTenant(tenantId, data.scholarId);
  if (!scholar) throw new Error("Scholar not found");
  return fundRepository.createStipend(tenantId, data);
};

export const getStipendsService = (tenantId: string, scholarId?: string) => fundRepository.findStipends(tenantId, scholarId);

export const payStipendService = async (id: string, tenantId: string) => {
  const stipend = await fundRepository.findStipendById(tenantId, id);
  if (!stipend) throw new Error("Stipend record not found");
  if (stipend.status === "PAID") throw new Error("Stipend is already paid");
  return fundRepository.markStipendPaid(id);
};
