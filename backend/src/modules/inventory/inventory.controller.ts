import { Response } from "express";
import * as inventoryService from "./inventory.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

const ayId = (req: any): string | undefined => academicYearFilter(req).academicYearId || req.academicYearId;

// ─── Assets ───
export const createAssetHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.createAsset(req.body, req.tenantId, ayId(req), req.user?.userId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getAllAssetsHandler = async (req: any, res: Response) => {
  try {
    const { category, condition, location, status, search, page, limit } = req.query;
    const result = await inventoryService.getAllAssets(req.tenantId, {
      category,
      condition,
      location,
      status,
      search,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getAssetByIdHandler = async (req: any, res: Response) => {
  try {
    const asset = await inventoryService.getAssetById(req.params.id, req.tenantId);
    if (!asset) return res.status(404).json({ success: false, message: "Asset not found" });
    res.json({ success: true, data: asset });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateAssetHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.updateAsset(req.params.id, req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteAssetHandler = async (req: any, res: Response) => {
  try {
    await inventoryService.deleteAsset(req.params.id, req.tenantId);
    res.json({ success: true, message: "Asset deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ─── Stock ───
export const createStockItemHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.createStockItem(req.body, req.tenantId, ayId(req), req.user?.userId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const updateStockItemHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.updateStockItem(req.params.id, req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteStockItemHandler = async (req: any, res: Response) => {
  try {
    await inventoryService.deleteStockItem(req.params.id, req.tenantId);
    res.json({ success: true, message: "Stock item deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getAllStockItemsHandler = async (req: any, res: Response) => {
  try {
    const { category, lowStock, search, page, limit } = req.query;
    const result = await inventoryService.getAllStockItems(req.tenantId, {
      category,
      lowStock: lowStock === "true",
      search,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const recordStockTransactionHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.recordStockTransaction(req.body, req.tenantId, req.user?.userId, ayId(req));
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const restockStockItemHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.restockStockItem(req.params.id, req.body, req.tenantId, req.user?.userId, ayId(req));
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getStockTransactionsHandler = async (req: any, res: Response) => {
  try {
    const { stockItemId, type, fromDate, toDate, search, page, limit } = req.query;
    const result = await inventoryService.getStockTransactions(req.tenantId, {
      stockItemId,
      type,
      fromDate,
      toDate,
      search,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── Issue / Return ───
export const getBorrowersHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.getBorrowers(req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const issueAssetHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.issueAsset(req.body, req.tenantId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const returnAssetHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.returnAsset(req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getIssueHistoryHandler = async (req: any, res: Response) => {
  try {
    const { assetId, issuedTo, status } = req.query;
    const result = await inventoryService.getIssueHistory(req.tenantId, { assetId, issuedTo, status });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── Suppliers ───
export const getAllSuppliersHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.getAllSuppliers(req.tenantId, req.query.search as string);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createSupplierHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.createSupplier(req.body, req.tenantId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const updateSupplierHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.updateSupplier(req.params.id, req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteSupplierHandler = async (req: any, res: Response) => {
  try {
    await inventoryService.deleteSupplier(req.params.id, req.tenantId);
    res.json({ success: true, message: "Supplier deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ─── Dashboard / Stats ───
export const getInventoryStatsHandler = async (req: any, res: Response) => {
  try {
    const result = await inventoryService.getInventoryStats(req.tenantId, ayId(req));
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
