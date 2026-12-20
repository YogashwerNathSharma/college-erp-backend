"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const morgan_1 = __importDefault(require("morgan"));
const path_1 = __importDefault(require("path"));
const auth_1 = require("./middleware/auth");
const template_routes_1 = __importDefault(require("./routes/template.routes"));
const ai_routes_1 = __importDefault(require("./routes/ai.routes"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5001;
// Middleware
app.use((0, cors_1.default)({
    origin: true,
    credentials: true,
}));
app.use(express_1.default.json({ limit: "50mb" }));
app.use(express_1.default.urlencoded({ extended: true, limit: "50mb" }));
app.use((0, morgan_1.default)("dev"));
// API Routes (all require a valid shared JWT — NC1)
app.use("/api/templates", auth_1.authMiddleware, template_routes_1.default);
app.use("/api/ai", auth_1.authMiddleware, ai_routes_1.default);
// Health check
app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "yn-udp", timestamp: new Date().toISOString() });
});
// Serve client build (for Render deployment — single service)
const clientDistPath = path_1.default.join(__dirname, "../../client/dist");
app.use(express_1.default.static(clientDistPath));
// SPA fallback — any non-API route serves index.html
app.get("*", (_req, res) => {
    res.sendFile(path_1.default.join(clientDistPath, "index.html"));
});
// Error handler
app.use((err, _req, res, _next) => {
    console.error("❌ Error:", err.message);
    res.status(err.status || 500).json({
        success: false,
        message: err.message || "Internal Server Error",
    });
});
app.listen(PORT, () => {
    console.log(`🎨 YN-UDP Server running on port ${PORT}`);
    console.log(`📡 API: http://localhost:${PORT}/api`);
});
exports.default = app;
//# sourceMappingURL=server.js.map