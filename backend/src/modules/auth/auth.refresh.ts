import { Request, Response } from "express";
import { generateToken, verifyRefreshToken } from "../../utils/jwt";
import prisma from "../../utils/prisma";

/**
 * Refresh Token Handler
 * 
 * Frontend sends expired access token scenario:
 * 1. Client detects 401 (access token expired)
 * 2. Client calls POST /api/auth/refresh-token with { refreshToken }
 * 3. Server verifies refresh token, issues new short-lived access token
 * 
 * This avoids forcing re-login every 15 minutes while keeping
 * access tokens short-lived for security.
 */
export const refreshTokenHandler = async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: "Refresh token is required",
      });
    }

    // Verify refresh token
    const decoded = verifyRefreshToken(refreshToken) as {
      userId: string;
      tenantId: string;
      role: string;
    };

    // Account must still exist and be active; take tenant/role from the DB (not the old token)
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, tenantId: true, role: true, isActive: true, isDeleted: true, status: true },
    });
    const tenantRow = user && user.tenantId && user.role !== "SUPER_ADMIN"
      ? await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { isActive: true, isDeleted: true } })
      : null;
    const tenantOff = !!user && !!user.tenantId && user.role !== "SUPER_ADMIN" && (!tenantRow || tenantRow.isActive === false || tenantRow.isDeleted === true);
    if (tenantOff || !user || user.isActive === false || user.isDeleted === true || ["INACTIVE", "SUSPENDED", "BLOCKED"].includes(String((user as any).status || "").toUpperCase())) {
      return res.status(401).json({
        success: false,
        message: "Account is deactivated. Please contact your administrator.",
      });
    }

    // Generate new short-lived access token
    const newAccessToken = generateToken({
      userId: user.id,
      tenantId: user.tenantId as any,
      role: user.role as any,
    });

    return res.json({
      success: true,
      token: newAccessToken,
    });

  } catch (error: any) {
    // If refresh token is also expired/invalid, force re-login
    return res.status(401).json({
      success: false,
      message: "Refresh token expired or invalid. Please login again.",
    });
  }
};
