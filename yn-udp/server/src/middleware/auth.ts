import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  // Fail fast at startup rather than silently falling back to a guessable
  // shared secret. This must match the main ERP backend's JWT_SECRET.
  throw new Error(
    "FATAL: JWT_SECRET env var is missing or shorter than 32 characters. " +
      "yn-udp will not start with a weak/default secret."
  );
}

export interface AuthRequest extends Request {
  userId?: string;
  tenantId?: string;
  role?: string;
}

export const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      // No unauthenticated fallback: every request must carry a valid JWT.
      // (Previously this allowed cross-tenant access via ?tenantId=... alone.)
      return res.status(401).json({ success: false, message: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET) as any;

    const tenantId = typeof decoded?.tenantId === "string" ? decoded.tenantId.trim() : "";
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Token missing tenantId" });
    }

    req.userId = decoded.userId ?? decoded.id;
    req.tenantId = tenantId;
    req.role = decoded.role;

    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
};
