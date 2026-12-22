import { z } from "zod";

// ═══════════════════════════════════════════════════════════════
// FINANCE HEAD (chart-of-accounts style master)
// ═══════════════════════════════════════════════════════════════
export const createFinanceHeadSchema = z.object({
  name: z.string().min(1, "Head name is required").trim(),
  type: z.enum(["INCOME", "EXPENSE"]),
  code: z.string().optional(),
  category: z.string().optional(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const updateFinanceHeadSchema = createFinanceHeadSchema.partial();

// ═══════════════════════════════════════════════════════════════
// INCOME ENTRY
// ═══════════════════════════════════════════════════════════════
export const createIncomeEntrySchema = z.object({
  headId: z.string().min(1, "Income head is required"),
  date: z.string().min(1, "Date is required"),
  amount: z.number().positive("Amount must be greater than 0"),
  mode: z.enum(["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"]).default("CASH"),
  referenceNo: z.string().optional(),
  receivedFrom: z.string().optional(),
  description: z.string().optional(),
  attachmentUrl: z.string().optional(),
});

export const updateIncomeEntrySchema = createIncomeEntrySchema.partial();

// ═══════════════════════════════════════════════════════════════
// EXPENSE ENTRY
// ═══════════════════════════════════════════════════════════════
export const createExpenseEntrySchema = z.object({
  headId: z.string().min(1, "Expense head is required"),
  date: z.string().min(1, "Date is required"),
  amount: z.number().positive("Amount must be greater than 0"),
  mode: z.enum(["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"]).default("CASH"),
  referenceNo: z.string().optional(),
  paidTo: z.string().optional(),
  billNo: z.string().optional(),
  description: z.string().optional(),
  attachmentUrl: z.string().optional(),
  approvedBy: z.string().optional(),
});

export const updateExpenseEntrySchema = createExpenseEntrySchema.partial();

// ═══════════════════════════════════════════════════════════════
// FINANCE SETTINGS
// ═══════════════════════════════════════════════════════════════
export const financeSettingsSchema = z.object({
  incomeVoucherPrefix: z.string().min(1).optional(),
  expenseVoucherPrefix: z.string().min(1).optional(),
  openingCashBalance: z.number().min(0).optional(),
  openingBankBalance: z.number().min(0).optional(),
});
