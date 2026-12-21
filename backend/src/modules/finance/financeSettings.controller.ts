import { Response } from "express";
import * as financeSettingsService from "./financeSettings.service";

export const getFinanceSettingsHandler = async (req: any, res: Response) => {
  try {
    const result = await financeSettingsService.getFinanceSettings(req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateFinanceSettingsHandler = async (req: any, res: Response) => {
  try {
    const result = await financeSettingsService.updateFinanceSettings(req.tenantId, req.body);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};
