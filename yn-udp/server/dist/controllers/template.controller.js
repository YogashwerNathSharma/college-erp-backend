"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderTemplate = exports.duplicateTemplate = exports.deleteTemplate = exports.updateTemplate = exports.createTemplate = exports.getTemplate = exports.getTemplates = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
// GET /api/templates?type=yyy (tenantId comes strictly from verified JWT)
const getTemplates = async (req, res) => {
    try {
        const tenantId = req.tenantId;
        const { type } = req.query;
        if (!tenantId) {
            return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
        }
        const where = {
            tenantId,
            isDeleted: false,
        };
        if (type && type !== "all") {
            where.type = type;
        }
        const templates = await prisma.designTemplate.findMany({
            where,
            orderBy: { updatedAt: "desc" },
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
                createdAt: true,
                updatedAt: true,
            },
        });
        res.json({ success: true, data: templates, count: templates.length });
    }
    catch (error) {
        console.error("getTemplates error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.getTemplates = getTemplates;
// GET /api/templates/:id
const getTemplate = async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.tenantId;
        if (!tenantId) {
            return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
        }
        const template = await prisma.designTemplate.findFirst({
            where: { id, tenantId, isDeleted: false },
        });
        if (!template) {
            return res.status(404).json({ success: false, message: "Template not found" });
        }
        res.json({ success: true, data: template });
    }
    catch (error) {
        console.error("getTemplate error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.getTemplate = getTemplate;
// POST /api/templates
const createTemplate = async (req, res) => {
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
    }
    catch (error) {
        console.error("createTemplate error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.createTemplate = createTemplate;
// PUT /api/templates/:id
const updateTemplate = async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.tenantId;
        const { name, type, category, canvasJSON, pageWidth, pageHeight, orientation, thumbnail } = req.body;
        if (!tenantId) {
            return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
        }
        const existing = await prisma.designTemplate.findFirst({
            where: { id, tenantId, isDeleted: false },
        });
        if (!existing) {
            return res.status(404).json({ success: false, message: "Template not found" });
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
    }
    catch (error) {
        console.error("updateTemplate error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.updateTemplate = updateTemplate;
// DELETE /api/templates/:id
const deleteTemplate = async (req, res) => {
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
    }
    catch (error) {
        console.error("deleteTemplate error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.deleteTemplate = deleteTemplate;
// POST /api/templates/:id/duplicate
const duplicateTemplate = async (req, res) => {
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
        const duplicate = await prisma.designTemplate.create({
            data: {
                name: `${existing.name} (Copy)`,
                type: existing.type,
                category: existing.category,
                canvasJSON: existing.canvasJSON,
                pageWidth: existing.pageWidth,
                pageHeight: existing.pageHeight,
                orientation: existing.orientation,
                tenantId: existing.tenantId,
                thumbnail: existing.thumbnail,
            },
        });
        res.status(201).json({ success: true, data: duplicate });
    }
    catch (error) {
        console.error("duplicateTemplate error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.duplicateTemplate = duplicateTemplate;
// POST /api/templates/:id/render
const renderTemplate = async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.tenantId;
        const { data } = req.body; // Student/Exam/Fee data object
        if (!tenantId) {
            return res.status(401).json({ success: false, message: "Unauthorized: tenantId missing" });
        }
        const template = await prisma.designTemplate.findFirst({
            where: { id, tenantId, isDeleted: false },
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
    }
    catch (error) {
        console.error("renderTemplate error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.renderTemplate = renderTemplate;
//# sourceMappingURL=template.controller.js.map