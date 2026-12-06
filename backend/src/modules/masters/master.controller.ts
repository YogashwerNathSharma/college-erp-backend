// ═══════════════════════════════════════════════════════════════════
// MASTER MODULE - GENERIC CRUD CONTROLLER
// Handles all 95+ master collections via dynamic model resolution
// ═══════════════════════════════════════════════════════════════════

import { Request, Response } from 'express';
import prisma from '../../utils/prisma';
import { MASTER_CATEGORIES, getMasterConfig, getAllMasterKeys } from './master.config';

// ─────────────────────────────────────────────────────────────────
// Helper: Get Prisma model delegate dynamically
// ─────────────────────────────────────────────────────────────────
function getPrismaDelegate(modelName: string): any {
  const key = modelName.charAt(0).toLowerCase() + modelName.slice(1);
  return (prisma as any)[key];
}

// ─────────────────────────────────────────────────────────────────
// Helper: Discover which fields a Prisma model actually accepts by
// introspecting the DMMF (Prisma's internal data-model metadata).
// Returns a Set of writeable scalar field names for the given model.
// ─────────────────────────────────────────────────────────────────
function getModelFields(modelName: string): Set<string> {
  try {
    const dmmf = (prisma as any)._baseDmmf || (prisma as any)._dmmf;
    const model = dmmf?.modelMap?.[modelName]
      || dmmf?.datamodel?.models?.find?.((m: any) => m.name === modelName);
    if (model?.fields) {
      return new Set(model.fields.filter((f: any) => f.kind === 'scalar').map((f: any) => f.name));
    }
  } catch (e) {
    console.warn(`Could not introspect fields for ${modelName}:`, e);
  }
  return new Set(); // empty = skip filtering (allow all, let Prisma validate)
}

// Helper: strip keys from `data` that the Prisma model does not recognise
function filterToModelFields(data: Record<string, any>, modelName: string): Record<string, any> {
  const fields = getModelFields(modelName);
  if (fields.size === 0) return data; // introspection unavailable → pass through
  const filtered: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (fields.has(key)) filtered[key] = value;
  }
  return filtered;
}
// ─────────────────────────────────────────────────────────────────
// Helper: Probe whether a Prisma model accepts a given field.
// Uses a lightweight count query so it never returns real data.
// ─────────────────────────────────────────────────────────────────
async function modelHasField(delegate: any, field: string, tenantId?: string): Promise<boolean> {
  try {
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    where[field] = undefined;          // Prisma rejects unknown keys
    await delegate.count({ where });   // if field is valid → succeeds
    return true;
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────
// GET /api/masters/categories
// Returns all master categories with model counts
// ─────────────────────────────────────────────────────────────────
export async function getCategories(req: Request, res: Response) {
  try {
    const categories = MASTER_CATEGORIES.map(cat => ({
      id: cat.id,
      label: cat.label,
      icon: cat.icon,
      description: cat.description,
      modelCount: cat.models.length,
      models: cat.models.map(m => ({
        key: m.key,
        label: m.label,
        icon: m.icon,
        description: m.description,
      })),
    }));

    res.json({ success: true, data: categories });
  } catch (error: any) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// GET /api/masters/:modelName
// List all entries with pagination, search, sort, and filters
// ─────────────────────────────────────────────────────────────────
export async function listEntries(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);
    if (!delegate) {
      return res.status(400).json({ success: false, message: `Prisma model not found: ${config.model}` });
    }

    // Query parameters
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 25;
    const search = (req.query.search as string) || '';
    const sortField = (req.query.sortField as string) || 'createdAt';
    const sortOrder = (req.query.sortOrder as string) || 'desc';
    const showInactive = req.query.showInactive === 'true';

    const skip = (page - 1) * limit;

    // Build where clause
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    if (req.query.academicYearId) where.academicYearId = req.query.academicYearId as string;
    // Generic class filter — applies to any master that has a classId field
    // (Student Skill, Timetable Slot, etc.), so admins can scope by class.
    if (req.query.classId) where.classId = req.query.classId as string;

    // Safely attempt the full query; fall back without isActive/orderBy if model lacks them
    let hasIsActive = true;
    try {
      // Only show active unless explicitly requested
      if (!showInactive) {
        where.isActive = true;
      }
    } catch { /* field may not exist */ }

    // Search across configured search fields (wrap in try to handle missing fields)
    if (search && config.searchFields?.length > 0) {
      try {
        where.OR = config.searchFields.map(field => ({
          [field]: { contains: search, mode: 'insensitive' },
        }));
      } catch { /* ignore invalid search fields */ }
    }

    // Execute query with pagination
    let entries: any[] = [];
    let total = 0;
    try {
      [entries, total] = await Promise.all([
        delegate.findMany({
          where,
          skip,
          take: limit,
          orderBy: { [sortField]: sortOrder },
        }),
        delegate.count({ where }),
      ]);
    } catch (queryErr: any) {
      // If the query failed (e.g. unknown isActive or createdAt), retry without them
      console.warn(`Master query for ${config.model} failed, retrying without isActive/orderBy:`, queryErr.message);
      const safeWhere: any = {};
      if (tenantId) safeWhere.tenantId = tenantId;
      if (search && config.searchFields?.length > 0) {
        safeWhere.OR = config.searchFields.map(field => ({
          [field]: { contains: search, mode: 'insensitive' },
        }));
      }
      try {
        [entries, total] = await Promise.all([
          delegate.findMany({ where: safeWhere, skip, take: limit }),
          delegate.count({ where: safeWhere }),
        ]);
      } catch (retryErr: any) {
        // Last resort: no filters at all
        console.warn(`Master retry for ${config.model} also failed:`, retryErr.message);
        try {
          entries = await delegate.findMany({ skip, take: limit });
          total = await delegate.count();
        } catch (finalErr: any) {
          return res.status(500).json({ success: false, message: `Cannot query ${config.label}: ${finalErr.message}` });
        }
      }
    }

    // Attach academic year name for scoped masters (so the table can show it).
    if (Array.isArray(entries) && entries.some((e: any) => e && e.academicYearId)) {
      const yearIds = [...new Set(entries.map((e: any) => e.academicYearId).filter(Boolean))];
      const years = await prisma.academicYear.findMany({
        where: { id: { in: yearIds as string[] }, tenantId },
        select: { id: true, name: true },
      });
      const nameById = new Map(years.map((y: any) => [y.id, y.name]));
      entries = entries.map((e: any) => ({
        ...e,
        academicYearName: nameById.get(e.academicYearId) || "",
      }));
    }

    res.json({
      success: true,
      data: entries,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
      config: {
        key: config.key,
        label: config.label,
        fields: config.fields,
        requiredFields: config.requiredFields,
      },
    });
  } catch (error: any) {
    console.error('Error listing entries:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// GET /api/masters/:modelName/:id
// Get single entry by ID
// ─────────────────────────────────────────────────────────────────
export async function getEntry(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const id = req.params.id as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);
    const entry = await delegate.findFirst({
      where: { id, tenantId },
    });

    if (!entry) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    res.json({ success: true, data: entry });
  } catch (error: any) {
    console.error('Error fetching entry:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// POST /api/masters/:modelName
// Create a new entry
// ─────────────────────────────────────────────────────────────────
export async function createEntry(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    // Validate required fields
    const missingFields = config.requiredFields.filter(f => !req.body[f]);
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`,
      });
    }

    const delegate = getPrismaDelegate(config.model);

    // Build data object - only include fields defined in config
    const allowedFields = config.fields.map(f => f.name);
    const data: any = {};
    if (tenantId) data.tenantId = tenantId;
    // Only set isActive if the config has an isActive-like field or the model likely supports it
    // Most master models have isActive; the create will silently ignore unknown fields in try/catch
    data.isActive = true;

    for (const field of allowedFields) {
      if (req.body[field] !== undefined && req.body[field] !== '') {
        const fieldConfig = config.fields.find(f => f.name === field);

        // Type conversion
        if (fieldConfig?.type === 'number') {
          data[field] = Number(req.body[field]);
        } else if (fieldConfig?.type === 'boolean') {
          data[field] = Boolean(req.body[field]);
        } else if (fieldConfig?.type === 'date' || fieldConfig?.type === 'datetime') {
          data[field] = new Date(req.body[field]);
        } else if (fieldConfig?.type === 'array') {
          data[field] = Array.isArray(req.body[field])
            ? req.body[field]
            : req.body[field].split(',').map((s: string) => s.trim());
        } else if (fieldConfig?.type === 'select' && fieldConfig.options?.length && 
          fieldConfig.options.every(opt => !isNaN(Number(opt.value)))) {
          // Select fields where ALL option values are numeric (e.g., dayOfWeek: 0-6) — store as number
          data[field] = Number(req.body[field]);
        } else {
          data[field] = req.body[field];
        }
      }
    }

    // Strip fields the Prisma model does not recognise (config may define
    // aspirational fields that haven't been added to the schema yet).
    const safeData = filterToModelFields(data, config.model);

    let entry;
    try {
      entry = await delegate.create({ data: safeData });
    } catch (createErr: any) {
      // If isActive is not a valid field, retry without it
      if (createErr.message?.includes('isActive')) {
        delete safeData.isActive;
        entry = await delegate.create({ data: safeData });
      } else {
        throw createErr;
      }
    }

    res.status(201).json({ success: true, data: entry, message: 'Entry created successfully' });
  } catch (error: any) {
    console.error('Error creating entry:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'Duplicate entry. This record already exists.' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// PUT /api/masters/:modelName/:id
// Update an existing entry
// ─────────────────────────────────────────────────────────────────
export async function updateEntry(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const id = req.params.id as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);

    // Verify ownership
    const existing = await delegate.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    // Build update data
    const allowedFields = config.fields.map(f => f.name);
    const data: any = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        const fieldConfig = config.fields.find(f => f.name === field);

        if (fieldConfig?.type === 'number') {
          data[field] = Number(req.body[field]);
        } else if (fieldConfig?.type === 'boolean') {
          data[field] = Boolean(req.body[field]);
        } else if (fieldConfig?.type === 'date' || fieldConfig?.type === 'datetime') {
          data[field] = new Date(req.body[field]);
        } else if (fieldConfig?.type === 'array') {
          data[field] = Array.isArray(req.body[field])
            ? req.body[field]
            : req.body[field].split(',').map((s: string) => s.trim());
        } else if (fieldConfig?.type === 'select' && fieldConfig.options?.length && 
          fieldConfig.options.every(opt => !isNaN(Number(opt.value)))) {
          data[field] = Number(req.body[field]);
        } else {
          data[field] = req.body[field];
        }
      }
    }

    // Strip fields the Prisma model does not recognise
    const safeData = filterToModelFields(data, config.model);

    const entry = await delegate.update({
      where: { id },
      data: safeData,
    });

    res.json({ success: true, data: entry, message: 'Entry updated successfully' });
  } catch (error: any) {
    console.error('Error updating entry:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// DELETE /api/masters/:modelName/:id
// Soft delete (set isActive: false)
// ─────────────────────────────────────────────────────────────────
export async function deleteEntry(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const id = req.params.id as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);

    // Verify ownership
    const existing = await delegate.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    // Soft delete
    try {
      await delegate.update({
        where: { id },
        data: { isActive: false },
      });
    } catch (delErr: any) {
      // If model doesn't support isActive, just delete the record
      if (delErr.message?.includes('isActive')) {
        await delegate.delete({ where: { id } });
      } else {
        throw delErr;
      }
    }

    res.json({ success: true, message: 'Entry deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting entry:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// PUT /api/masters/:modelName/:id/toggle
// Toggle isActive status
// ─────────────────────────────────────────────────────────────────
export async function toggleEntry(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const id = req.params.id as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);

    const existing = await delegate.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    let entry;
    try {
      entry = await delegate.update({
        where: { id },
        data: { isActive: !existing.isActive },
      });
    } catch (toggleErr: any) {
      if (toggleErr.message?.includes('isActive')) {
        return res.status(400).json({ success: false, message: 'This model does not support active/inactive toggle' });
      }
      throw toggleErr;
    }

    res.json({
      success: true,
      data: entry,
      message: `Entry ${entry.isActive ? 'activated' : 'deactivated'} successfully`,
    });
  } catch (error: any) {
    console.error('Error toggling entry:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// POST /api/masters/:modelName/bulk
// Bulk create entries from import
// ─────────────────────────────────────────────────────────────────
export async function bulkCreate(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const { entries } = req.body;
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ success: false, message: 'entries array is required' });
    }

    // Raised from 500: a common real case is N remarks/skills × every class
    // in the school (e.g. 50 remarks × 12 classes = 600), which used to be
    // rejected outright. 2000 comfortably covers that while still bounding
    // a single request's payload/DB-write size.
    if (entries.length > 2000) {
      return res.status(400).json({ success: false, message: 'Maximum 2000 entries per batch' });
    }

    const delegate = getPrismaDelegate(config.model);
    const allowedFields = config.fields.map(f => f.name);

    const results = { success: 0, failed: 0, errors: [] as any[] };

    for (let i = 0; i < entries.length; i++) {
      try {
        const row = entries[i];

        // Validate required fields
        const missing = config.requiredFields.filter(f => !row[f]);
        if (missing.length > 0) {
          results.failed++;
          results.errors.push({ row: i + 1, error: `Missing: ${missing.join(', ')}` });
          continue;
        }

        // Build data
        const data: any = {};
        if (tenantId) data.tenantId = tenantId;
        data.isActive = true;
        for (const field of allowedFields) {
          if (row[field] !== undefined && row[field] !== '') {
            data[field] = row[field];
          }
        }

        const safeData = filterToModelFields(data, config.model);

        try {
          await delegate.create({ data: safeData });
        } catch (createErr: any) {
          if (createErr.message?.includes('isActive')) {
            delete safeData.isActive;
            await delegate.create({ data: safeData });
          } else {
            throw createErr;
          }
        }
        results.success++;
      } catch (err: any) {
        results.failed++;
        // Prisma unique-constraint violation (P2002) reads as a raw Mongo
        // error otherwise — give a message the admin can act on.
        // err.meta?.target can be an array, a string, or missing depending
        // on the Mongo/Prisma version, so normalise before joining.
        let friendly = err.message;
        if (err.code === 'P2002') {
          const target = err.meta?.target;
          const targetStr = Array.isArray(target) ? target.join(', ') : (target ? String(target) : '');
          friendly = `Already exists for this combination${targetStr ? ` (${targetStr})` : ''}`;
        }
        results.errors.push({ row: i + 1, error: friendly });
      }
    }

    res.json({
      success: true,
      message: `Imported ${results.success} entries. ${results.failed} failed.`,
      data: results,
    });
  } catch (error: any) {
    console.error('Error bulk creating:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// GET /api/masters/:modelName/export
// Export all entries as JSON
// ─────────────────────────────────────────────────────────────────
export async function exportEntries(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);

    let entries;
    try {
      entries = await delegate.findMany({
        where: { tenantId, isActive: true },
        orderBy: { createdAt: 'desc' },
      });
    } catch {
      // Fallback without isActive/orderBy
      try {
        entries = await delegate.findMany({
          where: { tenantId },
        });
      } catch {
        entries = await delegate.findMany();
      }
    }

    // Remove internal fields for export
    const exportData = entries.map((entry: any) => {
      const { id, tenantId: _tid, isActive, createdAt, updatedAt, ...rest } = entry;
      return rest;
    });

    res.json({
      success: true,
      data: exportData,
      meta: {
        model: config.label,
        count: exportData.length,
        exportedAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('Error exporting entries:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// POST /api/masters/:modelName/:id/clone
// Clone an existing entry
// ─────────────────────────────────────────────────────────────────
export async function cloneEntry(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const id = req.params.id as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);

    const existing = await delegate.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Entry not found' });
    }

    // Remove system fields and create a copy
    const { id: _id, createdAt, updatedAt, ...data } = existing;

    // Append " (Copy)" to name field if exists
    if (data.name) {
      data.name = `${data.name} (Copy)`;
    }

    // Strip any non-schema fields that might have been populated on the existing record
    const safeData = filterToModelFields(data, config.model);
    const clone = await delegate.create({ data: safeData });

    res.status(201).json({ success: true, data: clone, message: 'Entry cloned successfully' });
  } catch (error: any) {
    console.error('Error cloning entry:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// PUT /api/masters/:modelName/reorder
// Reorder entries (if model has 'order' field)
// ─────────────────────────────────────────────────────────────────
export async function reorderEntries(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const tenantId = (req as any).tenantId as string;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ success: false, message: 'orderedIds array is required' });
    }

    const delegate = getPrismaDelegate(config.model);

    // Update order for each entry
    const updates = orderedIds.map((id: string, index: number) =>
      delegate.update({
        where: { id },
        data: { order: index + 1 },
      })
    );

    await Promise.all(updates);

    res.json({ success: true, message: 'Reorder successful' });
  } catch (error: any) {
    console.error('Error reordering:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// GET /api/masters/:modelName/dropdown
// Get entries as dropdown options (id + name only)
// ─────────────────────────────────────────────────────────────────
export async function getDropdown(req: Request, res: Response) {
  try {
    const modelKey = req.params.modelName as string;
    const tenantId = (req as any).tenantId as string;
    const academicYearId = (req.query.academicYearId as string) || undefined;

    const config = getMasterConfig(modelKey);
    if (!config) {
      return res.status(400).json({ success: false, message: `Unknown master: ${modelKey}` });
    }

    const delegate = getPrismaDelegate(config.model);

    // Not all models have 'code' field — try with code first, fall back without.
    // For models that carry date ranges (e.g. ExamTerm), also return
    // startDate/endDate so the client can auto-fill dependent fields.
    let entries;
    try {
      entries = await delegate.findMany({
        where: { tenantId, isActive: true, ...(academicYearId && { academicYearId }) },
        select: { id: true, name: true, code: true, startDate: true, endDate: true },
        orderBy: { name: 'asc' },
      });
    } catch {
      try {
        entries = await delegate.findMany({
          where: { tenantId, isActive: true, ...(academicYearId && { academicYearId }) },
          select: { id: true, name: true, code: true },
          orderBy: { name: 'asc' },
        });
      } catch {
      try {
        // Keep startDate/endDate even when `code` is absent (e.g. ExamTerm).
        // Previously a single failed select discarded the dates too, which
        // broke auto-filling exam Start/End Date from the selected term.
        entries = await delegate.findMany({
          where: { tenantId, isActive: true, ...(academicYearId && { academicYearId }) },
          select: { id: true, name: true, startDate: true, endDate: true },
          orderBy: { name: 'asc' },
        });
      } catch {
      try {
        entries = await delegate.findMany({
          where: { tenantId, isActive: true, ...(academicYearId && { academicYearId }) },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        });
      } catch {
        try {
          entries = await delegate.findMany({
            where: { tenantId, ...(academicYearId && { academicYearId }) },
            select: { id: true, name: true },
          });
        } catch {
          // Absolute fallback: just return all IDs
          entries = await delegate.findMany({
            where: tenantId ? { tenantId } : {},
          });
        }
      }
      }
      }
    }

    res.json({ success: true, data: entries });
  } catch (error: any) {
    console.error('Error fetching dropdown:', error);
    res.status(500).json({ success: false, message: error.message });
  }
}

// ─────────────────────────────────────────────────────────────────
// POST /api/masters/seed-defaults
// Seeds common master data for a tenant (Categories, Religions, etc.)
// ─────────────────────────────────────────────────────────────────
export async function seedDefaults(req: Request, res: Response) {
  try {
    const tenantId = (req as any).tenantId as string;
    const results: Record<string, number> = {};

    // Categories
    const categories = ["General", "OBC", "SC", "ST", "EWS"];
    for (const name of categories) {
      await (prisma as any).category.upsert({
        where: { tenantId_code: { tenantId, code: name.toUpperCase() } },
        update: {},
        create: { tenantId, name, code: name.toUpperCase(), isActive: true },
      });
    }
    results.categories = categories.length;

    // Religions
    const religions = ["Hindu", "Muslim", "Christian", "Sikh", "Buddhist", "Jain", "Other"];
    for (const name of religions) {
      const existing = await (prisma as any).religion.findFirst({ where: { tenantId, name } });
      if (!existing) {
        await (prisma as any).religion.create({ data: { tenantId, name, code: name.toUpperCase(), isActive: true } });
      }
    }
    results.religions = religions.length;

    // Blood Groups
    const bloodGroups = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
    for (const name of bloodGroups) {
      const code = name.replace("+", "_POSITIVE").replace("-", "_NEGATIVE");
      const existing = await (prisma as any).bloodGroupLookup.findFirst({ where: { tenantId, name } });
      if (!existing) {
        await (prisma as any).bloodGroupLookup.create({ data: { tenantId, name, code, isActive: true } });
      }
    }
    results.bloodGroups = bloodGroups.length;

    // Nationalities
    const nationalities = ["Indian", "Nepali", "Bhutanese", "Other"];
    for (const name of nationalities) {
      const existing = await (prisma as any).nationality.findFirst({ where: { tenantId, name } });
      if (!existing) {
        await (prisma as any).nationality.create({ data: { tenantId, name, code: name.toUpperCase(), isActive: true } });
      }
    }
    results.nationalities = nationalities.length;

    // Castes (common)
    const castes = ["General", "OBC", "SC", "ST", "Other"];
    // Castes need a categoryId - use "General" category
    const generalCat = await (prisma as any).category.findFirst({ where: { tenantId, code: "GENERAL" } });
    if (generalCat) {
      for (const name of castes) {
        const existing = await (prisma as any).caste.findFirst({ where: { tenantId, name } });
        if (!existing) {
          await (prisma as any).caste.create({ data: { tenantId, name, categoryId: generalCat.id, isActive: true } });
        }
      }
      results.castes = castes.length;
    }

    res.json({ success: true, message: "Default master data seeded", data: results });
  } catch (error: any) {
    console.error("Seed defaults error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}
