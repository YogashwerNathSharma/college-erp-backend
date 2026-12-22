import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import prisma from "../../utils/prisma";

export const TENANT_AGREEMENT_VERSION = "1.0";
export const TENANT_AGREEMENT_TITLE = "YN Software School ERP SaaS Subscription & License Agreement";

const ADMIN_AGREEMENT_ROLES = new Set(["ADMIN", "TENANT_ADMIN", "FOUNDER", "PRINCIPAL"]);

const extractBearerToken = (req: Request): string | null => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
};

export const acceptTenantAgreement = async (req: Request, res: Response) => {
  try {
    const { tenantId, name, email, agreementVersion, agreementToken } = req.body || {};

    if (!tenantId || !name || !email) {
      return res.status(400).json({
        success: false,
        message: "Tenant ID, name and email are required to accept the agreement.",
      });
    }

    if (agreementVersion && agreementVersion !== TENANT_AGREEMENT_VERSION) {
      return res.status(400).json({
        success: false,
        message: "This agreement version is no longer current. Please refresh and try again.",
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ success: false, message: "Server authentication is not configured." });
    }

    const targetTenantId = String(tenantId).trim();
    const normalizedEmail = String(email).toLowerCase().trim();

    let isAuthorizedAdmin = false;
    let isOnboardingToken = false;

    const bearer = extractBearerToken(req);
    if (bearer) {
      try {
        const decoded: any = jwt.verify(bearer, secret);
        const role = String(decoded?.role || "").toUpperCase();
        if (role === "SUPER_ADMIN") {
          isAuthorizedAdmin = true;
        } else if (
          ADMIN_AGREEMENT_ROLES.has(role) &&
          String(decoded?.tenantId || "") === targetTenantId
        ) {
          isAuthorizedAdmin = true;
        }
      } catch {
        return res.status(401).json({ success: false, message: "Invalid or expired authentication token." });
      }
    } else if (agreementToken) {
      try {
        const decoded: any = jwt.verify(String(agreementToken), secret);
        if (
          decoded?.purpose === "TENANT_AGREEMENT_ACCEPT" &&
          String(decoded?.tenantId || "") === targetTenantId &&
          String(decoded?.email || "").toLowerCase().trim() === normalizedEmail
        ) {
          isOnboardingToken = true;
        } else {
          return res.status(403).json({ success: false, message: "Agreement token does not match this tenant or administrator." });
        }
      } catch {
        return res.status(401).json({ success: false, message: "Invalid or expired agreement token." });
      }
    }

    if (!isAuthorizedAdmin && !isOnboardingToken) {
      return res.status(401).json({
        success: false,
        message: "Authentication or a valid registration agreement token is required.",
      });
    }

    const user = await prisma.user.findFirst({
      where: { email: normalizedEmail, tenantId: targetTenantId },
      select: { id: true, name: true, email: true, tenantId: true, role: true },
    });

    if (!user) {
      return res.status(403).json({
        success: false,
        message: "The registered administrator could not be verified for this tenant.",
      });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: targetTenantId },
      select: { id: true, name: true },
    });

    if (!tenant) {
      return res.status(404).json({ success: false, message: "Tenant not found." });
    }

    const existing = await prisma.tenantAgreement.findFirst({
      where: { tenantId: targetTenantId, agreementVersion: TENANT_AGREEMENT_VERSION },
    });

    // Prevent overwriting an already-accepted legal record using an onboarding token.
    if (existing && !isAuthorizedAdmin) {
      return res.status(409).json({
        success: false,
        message: "The tenant agreement has already been accepted and cannot be overwritten without administrator authentication.",
      });
    }

    const forwarded = req.headers["x-forwarded-for"];
    const ipAddress = typeof forwarded === "string"
      ? forwarded.split(",")[0].trim()
      : req.ip || req.socket.remoteAddress || null;

    const agreementData = {
      tenantId: targetTenantId,
      agreementVersion: TENANT_AGREEMENT_VERSION,
      agreementTitle: TENANT_AGREEMENT_TITLE,
      acceptedAt: new Date(),
      acceptedByName: String(name).trim(),
      acceptedByEmail: normalizedEmail,
      acceptedByUserId: user.id,
      acceptedIp: ipAddress,
      userAgent: req.get("user-agent") || null,
    };

    const agreement = existing
      ? await prisma.tenantAgreement.update({ where: { id: existing.id }, data: agreementData })
      : await prisma.tenantAgreement.create({ data: agreementData });

    return res.status(200).json({
      success: true,
      message: "Tenant agreement accepted and recorded successfully.",
      agreement: {
        id: agreement.id,
        version: agreement.agreementVersion,
        acceptedAt: agreement.acceptedAt,
        tenantId: tenant.id,
        tenantName: tenant.name,
      },
    });
  } catch (error: any) {
    console.error("Tenant agreement acceptance failed:", error?.message || error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to record tenant agreement acceptance.",
    });
  }
};

export const getTenantAgreementStatus = async (req: Request, res: Response) => {
  try {
    const isSuperAdmin = req.user?.role === "SUPER_ADMIN";
    const callerTenantId = String(req.user?.tenantId || "").trim();
    const requestedTenantId = String(req.query.tenantId || "").trim();

    if (!isSuperAdmin) {
      if (!callerTenantId) {
        return res.status(403).json({ success: false, message: "Forbidden: Missing tenant context." });
      }
      if (requestedTenantId && requestedTenantId !== callerTenantId) {
        return res.status(403).json({ success: false, message: "Forbidden: Cannot view another tenant's agreement." });
      }
    }

    const tenantId = isSuperAdmin ? (requestedTenantId || callerTenantId) : callerTenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant ID is required." });

    const agreement = await prisma.tenantAgreement.findFirst({
      where: { tenantId, agreementVersion: TENANT_AGREEMENT_VERSION },
      select: {
        id: true,
        agreementVersion: true,
        agreementTitle: true,
        acceptedAt: true,
        acceptedByName: true,
        acceptedByEmail: true,
      },
    });

    return res.json({ success: true, version: TENANT_AGREEMENT_VERSION, agreement: agreement || null });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error?.message || "Unable to fetch agreement status." });
  }
};
