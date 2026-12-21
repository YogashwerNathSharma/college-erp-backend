import { Router } from "express";

// ═══════════════════════════════════════════════════════════════════════════
// FINANCE MODULE — root router
// Mirrors fees.routes.ts's style of mounting sub-module routers under one
// base path. Mounted in app.ts as:
//   app.use("/api/finance", moduleGate("finance"), financeRoutes);
// ═══════════════════════════════════════════════════════════════════════════
import financeHeadRoutes from "./financeHead.routes";
import incomeRoutes from "./income.routes";
import expenseRoutes from "./expense.routes";
import financeSettingsRoutes from "./financeSettings.routes";
import financeReportsRoutes from "./financeReports.routes";

const router = Router();

router.use("/heads", financeHeadRoutes);
router.use("/income", incomeRoutes);
router.use("/expense", expenseRoutes);
router.use("/settings", financeSettingsRoutes);
router.use("/reports", financeReportsRoutes);

export default router;
