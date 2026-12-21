// @ts-nocheck
import prisma from "../../utils/prisma";

export const getFinanceSettings = async (tenantId: string) => {
  let settings = await prisma.financeSettings.findFirst({ where: { tenantId } });
  if (!settings) {
    settings = await prisma.financeSettings.create({ data: { tenantId } });
  }
  return settings;
};

export const updateFinanceSettings = async (tenantId: string, data: any) => {
  const existing = await getFinanceSettings(tenantId);
  return prisma.financeSettings.update({
    where: { id: existing.id },
    data: {
      incomeVoucherPrefix: data.incomeVoucherPrefix ?? existing.incomeVoucherPrefix,
      expenseVoucherPrefix: data.expenseVoucherPrefix ?? existing.expenseVoucherPrefix,
      openingCashBalance: data.openingCashBalance ?? existing.openingCashBalance,
      openingBankBalance: data.openingBankBalance ?? existing.openingBankBalance,
    },
  });
};
