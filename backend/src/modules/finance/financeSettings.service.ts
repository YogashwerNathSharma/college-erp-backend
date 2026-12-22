// @ts-nocheck
import prisma from "../../utils/prisma";
import { invalidateFinanceCache } from "./financeReports.service";

export const getFinanceSettings = async (tenantId: string) => {
  let settings = await prisma.financeSettings.findFirst({ where: { tenantId } });
  if (!settings) {
    settings = await prisma.financeSettings.create({ data: { tenantId } });
  }
  return settings;
};

export const updateFinanceSettings = async (tenantId: string, data: any) => {
  const existing = await getFinanceSettings(tenantId);
  const updated = await prisma.financeSettings.update({
    where: { id: existing.id },
    data: {
      incomeVoucherPrefix: data.incomeVoucherPrefix ?? existing.incomeVoucherPrefix,
      expenseVoucherPrefix: data.expenseVoucherPrefix ?? existing.expenseVoucherPrefix,
      openingCashBalance: data.openingCashBalance ?? existing.openingCashBalance,
      openingBankBalance: data.openingBankBalance ?? existing.openingBankBalance,
    },
  });
  invalidateFinanceCache(tenantId);
  return updated;
};
