"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const template_controller_1 = require("../controllers/template.controller");
const router = (0, express_1.Router)();
router.get("/", template_controller_1.getTemplates);
router.get("/:id", template_controller_1.getTemplate);
router.post("/", template_controller_1.createTemplate);
router.put("/:id", template_controller_1.updateTemplate);
router.delete("/:id", template_controller_1.deleteTemplate);
router.post("/:id/duplicate", template_controller_1.duplicateTemplate);
router.post("/:id/render", template_controller_1.renderTemplate);
exports.default = router;
//# sourceMappingURL=template.routes.js.map