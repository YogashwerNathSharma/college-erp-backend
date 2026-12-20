"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authMiddleware = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
    // Fail fast at startup rather than silently falling back to a guessable
    // shared secret. This must match the main ERP backend's JWT_SECRET.
    throw new Error("FATAL: JWT_SECRET env var is missing or shorter than 32 characters. " +
        "yn-udp will not start with a weak/default secret.");
}
const authMiddleware = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            // No unauthenticated fallback: every request must carry a valid JWT.
            // (Previously this allowed cross-tenant access via ?tenantId=... alone.)
            return res.status(401).json({ success: false, message: "No token provided" });
        }
        const token = authHeader.split(" ")[1];
        const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
        const tenantId = typeof decoded?.tenantId === "string" ? decoded.tenantId.trim() : "";
        if (!tenantId) {
            return res.status(401).json({ success: false, message: "Token missing tenantId" });
        }
        req.userId = decoded.userId ?? decoded.id;
        req.tenantId = tenantId;
        req.role = decoded.role;
        next();
    }
    catch (error) {
        return res.status(401).json({ success: false, message: "Invalid token" });
    }
};
exports.authMiddleware = authMiddleware;
//# sourceMappingURL=auth.js.map