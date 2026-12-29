import { digitalRepoRepository } from "./digital-repository.repository";

// Implementation Blueprint v1.0 §6 standard.

const VALID_ITEM_TYPES = ["THESIS", "BOOK", "JOURNAL", "E_RESOURCE"];
const VALID_VISIBILITY = ["PUBLIC", "RESTRICTED"];

export const createItemService = async (data: any, tenantId: string) => {
  if (!data.title || !data.author || !data.itemType) throw new Error("title, author, and itemType are required");
  if (!VALID_ITEM_TYPES.includes(data.itemType)) throw new Error(`itemType must be one of: ${VALID_ITEM_TYPES.join(", ")}`);
  if (data.visibility && !VALID_VISIBILITY.includes(data.visibility)) throw new Error(`visibility must be one of: ${VALID_VISIBILITY.join(", ")}`);
  if (data.campusId) {
    const campus = await digitalRepoRepository.campusBelongsToTenant(tenantId, data.campusId);
    if (!campus) throw new Error("Campus not found");
  }
  return digitalRepoRepository.createItem(tenantId, data);
};

export const getItemsService = (tenantId: string, itemType?: string, campusId?: string) =>
  digitalRepoRepository.findItems(tenantId, { ...(itemType && { itemType }), ...(campusId && { campusId }) });

export const updateItemService = async (id: string, data: any, tenantId: string) => {
  const item = await digitalRepoRepository.findItemById(tenantId, id);
  if (!item) throw new Error("Repository item not found");
  if (data.visibility && !VALID_VISIBILITY.includes(data.visibility)) throw new Error(`visibility must be one of: ${VALID_VISIBILITY.join(", ")}`);
  return digitalRepoRepository.updateItem(id, data);
};

// Inter-library loan — requesting campus must differ from the item's
// owning campus (borrowing from yourself makes no sense), and a
// university-wide (campusId null) item can be requested by any campus.
export const requestLoanService = async (data: any, tenantId: string) => {
  if (!data.itemId || !data.requestingCampusId) throw new Error("itemId and requestingCampusId are required");
  const item = await digitalRepoRepository.findItemById(tenantId, data.itemId);
  if (!item) throw new Error("Repository item not found");
  const campus = await digitalRepoRepository.campusBelongsToTenant(tenantId, data.requestingCampusId);
  if (!campus) throw new Error("Requesting campus not found");
  if (item.campusId && item.campusId === data.requestingCampusId) throw new Error("Cannot request inter-library loan from the item's own campus");
  return digitalRepoRepository.createLoan(tenantId, data.itemId, data.requestingCampusId);
};

export const getLoansService = (tenantId: string, itemId?: string, requestingCampusId?: string, status?: string) =>
  digitalRepoRepository.findLoans(tenantId, { ...(itemId && { itemId }), ...(requestingCampusId && { requestingCampusId }), ...(status && { status }) });

export const approveLoanService = async (id: string, data: any, tenantId: string) => {
  const loan = await digitalRepoRepository.findLoanById(tenantId, id);
  if (!loan) throw new Error("Loan request not found");
  if (loan.status !== "REQUESTED") throw new Error(`Loan is already "${loan.status}"`);
  return digitalRepoRepository.updateLoan(id, { status: "APPROVED", dueDate: data.dueDate ? new Date(data.dueDate) : null });
};

export const rejectLoanService = async (id: string, tenantId: string) => {
  const loan = await digitalRepoRepository.findLoanById(tenantId, id);
  if (!loan) throw new Error("Loan request not found");
  if (loan.status !== "REQUESTED") throw new Error(`Loan is already "${loan.status}"`);
  return digitalRepoRepository.updateLoan(id, { status: "REJECTED" });
};

export const dispatchLoanService = async (id: string, tenantId: string) => {
  const loan = await digitalRepoRepository.findLoanById(tenantId, id);
  if (!loan) throw new Error("Loan request not found");
  if (loan.status !== "APPROVED") throw new Error("Loan must be APPROVED before dispatch");
  return digitalRepoRepository.updateLoan(id, { status: "DISPATCHED" });
};

export const returnLoanService = async (id: string, tenantId: string) => {
  const loan = await digitalRepoRepository.findLoanById(tenantId, id);
  if (!loan) throw new Error("Loan request not found");
  if (loan.status !== "DISPATCHED") throw new Error("Loan must be DISPATCHED before it can be returned");
  return digitalRepoRepository.updateLoan(id, { status: "RETURNED", returnedAt: new Date() });
};
