import { PrismaClient } from "@prisma/client";
import { Response } from "express";
import { AuthRequest } from "../middleware/auth";

const prisma = new PrismaClient();

// GET /api/templates?type=yyy (tenantId comes strictly from verified JWT)
// Every tenant sees: (a) their own templates, and (b) the shared pre-built
// design library (isDefault: true) — regardless of which tenant it was
// seeded under. This works for ALL tenants automatically, not just one.
export const getTemplates = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { type } = req.query;

    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    const where: any = {
      isDeleted: false,
      OR: [{ tenantId }, { isDefault: true }],
    };

    if (type && type !== "all") {
      where.type = type as string;
    }

    const templates = await prisma.designTemplate.findMany({
      where,
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
      select: {
        id: true,
        name: true,
        type: true,
        category: true,
        pageWidth: true,
        pageHeight: true,
        orientation: true,
        thumbnail: true,
        isDefault: true,
        // Included (designs are small, 10-30 shapes) so the certificate
        // page and any other caller can render a live mini-preview tile
        // without needing a separately-generated thumbnail image.
        canvasJSON: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json({ success: true, data: templates, count: templates.length });
  } catch (error: any) {
    console.error("getTemplates error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/templates/:id
export const getTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    const template = await prisma.designTemplate.findFirst({
      where: { id, isDeleted: false, OR: [{ tenantId }, { isDefault: true }] },
    });

    if (!template) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    res.json({ success: true, data: template });
  } catch (error: any) {
    console.error("getTemplate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/templates
export const createTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { name, type, category, canvasJSON, pageWidth, pageHeight, orientation, thumbnail } = req.body;

    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    if (!name || !type) {
      return res.status(400).json({ success: false, message: "name and type are required" });
    }

    const template = await prisma.designTemplate.create({
      data: {
        name,
        type,
        category: category || null,
        canvasJSON: canvasJSON || {},
        pageWidth: pageWidth || 794,
        pageHeight: pageHeight || 1123,
        orientation: orientation || "portrait",
        tenantId,
        thumbnail: thumbnail || null,
      },
    });

    res.status(201).json({ success: true, data: template });
  } catch (error: any) {
    console.error("createTemplate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// PUT /api/templates/:id
// If the template being saved is a shared default (isDefault: true) that
// this tenant does not own, we fork it into a new template owned by this
// tenant instead of mutating the shared copy — so every tenant can safely
// drag-and-drop customize the pre-built library without affecting others.
export const updateTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    const { name, type, category, canvasJSON, pageWidth, pageHeight, orientation, thumbnail } = req.body;

    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    const existing = await prisma.designTemplate.findFirst({
      where: { id, isDeleted: false, OR: [{ tenantId }, { isDefault: true }] },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    if (existing.tenantId !== tenantId) {
      // Shared default template, not owned by this tenant: fork a personal copy.
      const forked = await prisma.designTemplate.create({
        data: {
          name: name || existing.name,
          type: type || existing.type,
          category: category !== undefined ? category : existing.category,
          canvasJSON: canvasJSON || existing.canvasJSON,
          pageWidth: pageWidth || existing.pageWidth,
          pageHeight: pageHeight || existing.pageHeight,
          orientation: orientation || existing.orientation,
          tenantId,
          thumbnail: thumbnail !== undefined ? thumbnail : existing.thumbnail,
          isDefault: false,
        },
      });
      return res.json({ success: true, data: forked, forked: true });
    }

    const template = await prisma.designTemplate.update({
      where: { id: existing.id },
      data: {
        ...(name && { name }),
        ...(type && { type }),
        ...(category !== undefined && { category }),
        ...(canvasJSON && { canvasJSON }),
        ...(pageWidth && { pageWidth }),
        ...(pageHeight && { pageHeight }),
        ...(orientation && { orientation }),
        ...(thumbnail !== undefined && { thumbnail }),
      },
    });

    res.json({ success: true, data: template });
  } catch (error: any) {
    console.error("updateTemplate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/templates/:id
export const deleteTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    const existing = await prisma.designTemplate.findFirst({
      where: { id, tenantId, isDeleted: false },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    await prisma.designTemplate.update({
      where: { id: existing.id },
      data: { isDeleted: true },
    });

    res.json({ success: true, message: "Template deleted" });
  } catch (error: any) {
    console.error("deleteTemplate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/templates/:id/duplicate
// Works for a tenant's own template OR the shared default library — the
// duplicate always becomes a normal, fully-owned template for the
// requesting tenant (isDefault: false), editable by them forever after.
export const duplicateTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    const existing = await prisma.designTemplate.findFirst({
      where: { id, isDeleted: false, OR: [{ tenantId }, { isDefault: true }] },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    const duplicate = await prisma.designTemplate.create({
      data: {
        name: `${existing.name} (Copy)`,
        type: existing.type,
        category: existing.category,
        canvasJSON: existing.canvasJSON as any,
        pageWidth: existing.pageWidth,
        pageHeight: existing.pageHeight,
        orientation: existing.orientation,
        tenantId,
        thumbnail: existing.thumbnail,
        isDefault: false,
      },
    });

    res.status(201).json({ success: true, data: duplicate });
  } catch (error: any) {
    console.error("duplicateTemplate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/templates/:id/render
export const renderTemplate = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    const { data } = req.body; // Student/Exam/Fee data object

    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
    }

    const template = await prisma.designTemplate.findFirst({
      where: { id, isDeleted: false, OR: [{ tenantId }, { isDefault: true }] },
    });

    if (!template) {
      return res.status(404).json({ success: false, message: "Template not found" });
    }

    // Replace placeholders in canvas JSON
    let canvasStr = JSON.stringify(template.canvasJSON);
    
    if (data && typeof data === "object") {
      Object.keys(data).forEach((key) => {
        const placeholder = `{{${key}}}`;
        const safeValue = JSON.stringify(String(data[key] ?? "")).slice(1, -1);
        canvasStr = canvasStr.replace(new RegExp(placeholder.replace(/[{}]/g, "\\$&"), "g"), safeValue);
      });
    }

    const renderedCanvas = JSON.parse(canvasStr);

    res.json({ success: true, data: { ...template, canvasJSON: renderedCanvas } });
  } catch (error: any) {
    console.error("renderTemplate error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};
