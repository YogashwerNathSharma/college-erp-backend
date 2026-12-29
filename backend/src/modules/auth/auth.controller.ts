import { Request, Response } from "express";
import { randomInt } from "crypto";
import { uploadToCloudinary } from "../../config/cloudinary";
import prisma from "../../utils/prisma";
import bcrypt from "bcrypt";
import { generateSecurePassword } from "../../utils/password";
import { loginService, registerService, googleLoginService, generateMfaSetupService, verifyMfaSetupService, disableMfaService, loginVerifyMfaService } from "./auth.service";
import { sendEmail } from "../communication/helpers/email.helper";
import { autoAssignFreePlanService, checkFreePlanAlreadyUsed } from "../subscription/subscription.service";
import { autoAssignDefaultModulesForNewTenant } from "../modules/tenant-modules.service";
import { z } from "zod";
import { auditLogin } from "../../middleware/auditMiddleware";
import jwt from "jsonwebtoken";

// Shared password policy — same as auth.service.ts
const passwordPolicy = z.string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character");

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_REQUEST_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCK_MS = 15 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

interface ResetOtpState { hash: string; attempts: number; requestedAt: number; lockedUntil?: number; }
interface LoginFailureState { count: number; firstFailureAt: number; lockedUntil?: number; }

const resetOtpStates = new Map<string, ResetOtpState>();
const loginFailureStates = new Map<string, LoginFailureState>();

const parseResetOtpState = (value: string | null): ResetOtpState | null => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed?.hash !== "string" || typeof parsed?.attempts !== "number" || typeof parsed?.requestedAt !== "number") return null;
    return parsed as ResetOtpState;
  } catch { return null; }
};

const genericForgotPasswordResponse = (res: Response) => res.json({
  success: true,
  message: "If an account exists for this email, a password reset OTP has been sent.",
});

const getClientIp = (req: Request) => {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") return forwarded.split(",")[0].trim();
  return req.ip || req.socket.remoteAddress || "unknown";
};
const getLoginKey = (req: Request, email: string) => `${getClientIp(req)}:${email.toLowerCase().trim()}`;

const isLoginLocked = (key: string, now = Date.now()) => {
  const state = loginFailureStates.get(key);
  if (!state) return false;
  if (state.lockedUntil && state.lockedUntil > now) return true;
  if (now - state.firstFailureAt >= LOGIN_WINDOW_MS) loginFailureStates.delete(key);
  return false;
};
const recordLoginFailure = (key: string, now = Date.now()) => {
  const current = loginFailureStates.get(key);
  if (!current || now - current.firstFailureAt >= LOGIN_WINDOW_MS) {
    loginFailureStates.set(key, { count: 1, firstFailureAt: now });
    return;
  }
  const count = current.count + 1;
  loginFailureStates.set(key, { ...current, count, lockedUntil: count >= LOGIN_MAX_FAILURES ? now + LOGIN_LOCK_MS : current.lockedUntil });
};
const clearLoginFailures = (key: string) => loginFailureStates.delete(key);

/////////////////////////
// LOGIN
/////////////////////////
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password, rememberMe } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password required" });
    const normalizedEmail = String(email).toLowerCase().trim();
    const loginKey = getLoginKey(req, normalizedEmail);
    const now = Date.now();

    if (isLoginLocked(loginKey, now)) return res.status(429).json({ success: false, message: "Too many login attempts. Please try again later." });

    try {
      const result = await loginService(normalizedEmail, String(password), rememberMe !== false);
      clearLoginFailures(loginKey);

      // MFA required — do NOT issue tokens yet. Not an audit-worthy
      // "successful login" (no session exists until the TOTP step passes).
      if ((result as any).mfaRequired) {
        return res.json({ success: true, mfaRequired: true, mfaToken: (result as any).mfaToken });
      }

      // Audit successful login
      const userData = result.user || {};
      if (userData.tenantId) {
        auditLogin(userData.tenantId, userData.id, userData.name || userData.email || normalizedEmail, userData.role || "UNKNOWN", req, true);
      }

      return res.json({
        success: true,
        token: result.token,
        refreshToken: result.refreshToken,
        forcePasswordChange: result.forcePasswordChange,
        subscriptionExpired: result.subscriptionExpired || false,
        tenant: (result as any).tenant || null,
        data: result.user,
      });
    } catch (loginError: any) {
      // Deactivated account (only thrown after the password was correct) gets a clear message
      if (String(loginError?.message || "").startsWith("Account is deactivated")) {
        return res.status(403).json({ success: false, message: "Your account is deactivated. Please contact your administrator." });
      }
      recordLoginFailure(loginKey, now);
      // Audit failed login (fire and forget — no tenantId available)
      auditLogin("unknown", "unknown", normalizedEmail, "UNKNOWN", req, false, "Invalid credentials");
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }
  } catch {
    return res.status(500).json({ success: false, message: "Login failed" });
  }
};

/////////////////////////
// GOOGLE LOGIN — user-requested ("login by gmail" for every tenant type).
// Signs in an EXISTING user (matched by Google-verified email) without a
// password. Reuses the same login-failure rate limiting as password
// login since it's keyed by the same IP+email pair.
/////////////////////////
export const googleLogin = async (req: Request, res: Response) => {
  try {
    const { idToken, rememberMe } = req.body;
    if (!idToken) return res.status(400).json({ success: false, message: "Google ID token is required" });

    try {
      const result = await googleLoginService(String(idToken), rememberMe !== false);
      if ((result as any).mfaRequired) {
        return res.json({ success: true, mfaRequired: true, mfaToken: (result as any).mfaToken });
      }
      const userData = result.user || {};
      if (userData.tenantId) {
        auditLogin(userData.tenantId, userData.id, userData.name || userData.email || "google-user", userData.role || "UNKNOWN", req, true);
      }
      return res.json({
        success: true,
        token: result.token,
        refreshToken: result.refreshToken,
        forcePasswordChange: result.forcePasswordChange,
        subscriptionExpired: result.subscriptionExpired || false,
        tenant: (result as any).tenant || null,
        data: result.user,
      });
    } catch (err: any) {
      return res.status(401).json({ success: false, message: err?.message || "Google sign-in failed" });
    }
  } catch {
    return res.status(500).json({ success: false, message: "Google sign-in failed" });
  }
};

/////////////////////////
// REGISTER USER
/////////////////////////
export const register = async (req: Request, res: Response) => {
  try {
    const authenticatedUser = req.user;
    if (!authenticatedUser?.userId || !authenticatedUser.tenantId) return res.status(403).json({ success: false, message: "Tenant administrator access required" });
    if (authenticatedUser.role !== "ADMIN") return res.status(403).json({ success: false, message: "Only tenant administrators can create users" });
    if (req.body?.tenantId && req.body.tenantId !== authenticatedUser.tenantId) return res.status(403).json({ success: false, message: "Cross-tenant user creation is not allowed" });

    const user = await registerService({ ...req.body, tenantId: authenticatedUser.tenantId });
    return res.status(201).json({ success: true, data: user });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/////////////////////////
// REGISTER TENANT + ADMIN
/////////////////////////
export const registerTenant = async (req: Request, res: Response) => {
  try {
    let { schoolName, name, email, phone, address } = req.body;
    if (!schoolName || !name || !email) return res.status(400).json({ success: false, message: "All fields required" });
    email = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ success: false, message: "Email already registered" });

    // Random temp password (Critical fix NC2 — was a hardcoded "123456"
    // shared across every self-registered tenant admin).
    const initialPassword = generateSecurePassword();

    // Do the slow external HTTP upload to Cloudinary BEFORE opening the DB
    // transaction, not inside it. A $transaction holds a DB connection/lock
    // for its whole duration — doing network I/O inside it risks the
    // transaction timing out or starving the connection pool under load.
    const files = (req as any).files || {};
    const logoFile = files?.logo?.[0] || null;
    const bgFile = files?.background?.[0] || null;
    let logoUrl: string | null = null;
    let bgUrl: string | null = null;
    try { if (logoFile) logoUrl = await uploadToCloudinary(logoFile.buffer, "tenants"); } catch (e: any) { console.warn("Logo upload failed (Cloudinary):", e.message); }
    try { if (bgFile) bgUrl = await uploadToCloudinary(bgFile.buffer, "tenants"); } catch (e: any) { console.warn("Background upload failed (Cloudinary):", e.message); }

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({ data: { name: schoolName, type: "SCHOOL", isDeleted: false, isActive: true, logoUrl, backgroundUrl: bgUrl } });

      // Every new tenant must start with an isolated current academic year.
      // This is required by year-scoped ERP modules and prevents a freshly
      // registered tenant from having an unusable dashboard/context.
      const now = new Date();
      const yearStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      const academicYearName = `${yearStart}-${String(yearStart + 1).slice(-2)}`;
      await tx.academicYear.create({
        data: {
          tenantId: tenant.id,
          name: academicYearName,
          startDate: new Date(`${yearStart}-04-01T00:00:00.000Z`),
          endDate: new Date(`${yearStart + 1}-03-31T23:59:59.999Z`),
          isActive: true,
          isCurrent: true,
          isDeleted: false,
        },
      });

      const hashedPassword = await bcrypt.hash(initialPassword, 12);
      const user = await tx.user.create({ data: { name, email, password: hashedPassword, role: "ADMIN", tenantId: tenant.id, isFirstLogin: true } });
      return { tenant, user };
    });

    let freeTrialAssigned = false;
    const freePlan = await prisma.subscriptionPlan.findFirst({ where: { price: 0, isActive: true } });
    if (freePlan) {
      const ipAddress = req.ip || req.headers["x-forwarded-for"] || req.connection?.remoteAddress || null;
      const deviceFingerprint = req.headers["x-device-fingerprint"] || null;
      const userAgent = req.headers["user-agent"] || null;
      const fraudResult = await checkFreePlanAlreadyUsed({ tenantId: result.tenant.id, userId: result.user.id, email, phone: phone || null, name: name || null, address: address || null, ipAddress: typeof ipAddress === "string" ? ipAddress : null, deviceFingerprint: typeof deviceFingerprint === "string" ? deviceFingerprint : null });
      if (!fraudResult.used) {
        await autoAssignFreePlanService(result.tenant.id, { userId: result.user.id, email, phone: phone || null, name: name || null, address: address || null, ipAddress: typeof ipAddress === "string" ? ipAddress : null, deviceFingerprint: typeof deviceFingerprint === "string" ? deviceFingerprint : null, userAgent: typeof userAgent === "string" ? userAgent : null });
        freeTrialAssigned = true;
      }
    }

    // 🌱 Auto-assign default modules for this institution type (Phase T1).
    // Self-register always creates type="SCHOOL" today, so this currently
    // mirrors the Super-Admin-create path — never throws, never blocks
    // tenant creation, and is a no-op if modules were already assigned.
    const moduleAutoAssign = await autoAssignDefaultModulesForNewTenant(result.tenant.id, result.tenant.type);
    console.log(`[TenantSelfRegister] module auto-assign for ${result.tenant.id} (${result.tenant.type}):`, moduleAutoAssign);

    const { password: _, ...safeUser } = result.user;
    const agreementToken = process.env.JWT_SECRET
      ? jwt.sign(
          {
            purpose: "TENANT_AGREEMENT_ACCEPT",
            tenantId: result.tenant.id,
            userId: result.user.id,
            email: result.user.email,
          },
          process.env.JWT_SECRET,
          { expiresIn: "15m" }
        )
      : undefined;
    return res.status(201).json({ success: true, message: "Tenant created successfully", tenantId: result.tenant.id, adminPassword: initialPassword, freeTrialAssigned, agreementToken, data: safeUser });
  } catch (error: any) {
    console.error("Tenant registration failed:", error?.message || error);
    return res.status(500).json({ success: false, message: error?.message || "Tenant creation failed" });
  }
};

/////////////////////////
// CHANGE PASSWORD
/////////////////////////
export const changePassword = async (req: Request, res: Response) => {
  try {
    const { newPassword } = req.body;
    const userId = req.user?.userId;
    if (!newPassword) return res.status(400).json({ success: false, message: "New password required" });
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
    try { passwordPolicy.parse(newPassword.trim()); } catch (e: any) {
      return res.status(400).json({ success: false, message: e.errors?.[0]?.message || "Password does not meet security requirements" });
    }
    const hashed = await bcrypt.hash(newPassword.trim(), 12);
    await prisma.user.update({ where: { id: userId }, data: { password: hashed, isFirstLogin: false } });
    return res.json({ success: true, message: "Password updated successfully" });
  } catch { return res.status(500).json({ success: false, message: "Password update failed" }); }
};

/////////////////////////
// REGISTER SUPER ADMIN
/////////////////////////
export const registerSuperAdmin = async (req: Request, res: Response) => {
  try {
    let { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ success: false, message: "All fields required" });
    email = email.toLowerCase().trim();
    try { passwordPolicy.parse(password.trim()); } catch (e: any) {
      return res.status(400).json({ success: false, message: e.errors?.[0]?.message || "Password does not meet security requirements" });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ success: false, message: "Email already registered" });
    const hashedPassword = await bcrypt.hash(password.trim(), 12);
    const user = await prisma.user.create({ data: { name, email, password: hashedPassword, role: "SUPER_ADMIN", tenantId: null, isFirstLogin: false } });
    const { password: _, ...safeUser } = user;
    return res.status(201).json({ success: true, message: "Super admin created", data: safeUser });
  } catch { return res.status(500).json({ success: false, message: "Super admin creation failed" }); }
};

/////////////////////////
// FORGOT PASSWORD
/////////////////////////
export const forgotPassword = async (req: Request, res: Response) => {
  try {
    let { email } = req.body;
    if (!email) return genericForgotPasswordResponse(res);
    email = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return genericForgotPasswordResponse(res);

    const now = Date.now();
    const memoryState = resetOtpStates.get(user.id);
    if (memoryState?.lockedUntil && memoryState.lockedUntil > now) return genericForgotPasswordResponse(res);
    if (memoryState?.requestedAt && now - memoryState.requestedAt < OTP_REQUEST_COOLDOWN_MS) return genericForgotPasswordResponse(res);

    const otp = randomInt(100000, 1000000).toString();
    const otpExpiry = new Date(now + OTP_TTL_MS);
    const otpHash = await bcrypt.hash(otp, 10);
    await sendEmail({ to: email, subject: "School ERP - Password Reset OTP", body: `Your password reset OTP is: ${otp}\n\nThis OTP will expire in 10 minutes. You have a maximum of ${OTP_MAX_ATTEMPTS} verification attempts. If you did not request a password reset, ignore this email.` });

    const state: ResetOtpState = { hash: otpHash, attempts: 0, requestedAt: now };
    resetOtpStates.set(user.id, state);
    await prisma.user.update({ where: { id: user.id }, data: { resetOtp: JSON.stringify(state), resetOtpExpiry: otpExpiry } });
    return genericForgotPasswordResponse(res);
  } catch (error: any) {
    console.error("Password reset request failed:", error?.message || error);
    return genericForgotPasswordResponse(res);
  }
};

/////////////////////////
// RESET PASSWORD
/////////////////////////
export const resetPassword = async (req: Request, res: Response) => {
  try {
    let { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) return res.status(400).json({ success: false, message: "Email, OTP, and new password are required" });
    email = email.toLowerCase().trim();
    try { passwordPolicy.parse(newPassword.trim()); } catch (e: any) {
      return res.status(400).json({ success: false, message: e.errors?.[0]?.message || "Password does not meet security requirements" });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(400).json({ success: false, message: "Invalid or expired OTP" });

    const now = Date.now();
    const state = parseResetOtpState(user.resetOtp) || resetOtpStates.get(user.id) || null;
    if (!state || !user.resetOtpExpiry || user.resetOtpExpiry.getTime() <= now) return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    if (state.lockedUntil && state.lockedUntil > now) return res.status(429).json({ success: false, message: "Too many OTP attempts. Please request a new OTP later" });

    if (state.attempts >= OTP_MAX_ATTEMPTS) {
      const lockedState = { ...state, lockedUntil: now + OTP_LOCK_MS };
      resetOtpStates.set(user.id, lockedState);
      await prisma.user.update({ where: { id: user.id }, data: { resetOtp: JSON.stringify(lockedState) } });
      return res.status(429).json({ success: false, message: "Too many OTP attempts. Please request a new OTP later" });
    }

    const validOtp = await bcrypt.compare(String(otp).trim(), state.hash);
    if (!validOtp) {
      const nextAttempts = state.attempts + 1;
      const failedState = { ...state, attempts: nextAttempts, lockedUntil: nextAttempts >= OTP_MAX_ATTEMPTS ? now + OTP_LOCK_MS : undefined };
      resetOtpStates.set(user.id, failedState);
      await prisma.user.update({ where: { id: user.id }, data: { resetOtp: JSON.stringify(failedState) } });
      return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }

    const hashedPassword = await bcrypt.hash(newPassword.trim(), 12);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashedPassword, resetOtp: null, resetOtpExpiry: null, isFirstLogin: false } });
    resetOtpStates.delete(user.id);
    return res.json({ success: true, message: "Password reset successful" });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message || "Password reset failed" });
  }
};

/////////////////////////
// LOGOUT — records logout time + closes active sessions
/////////////////////////
export const logout = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(200).json({ success: true, message: "Logged out" });
    }

    // Record logout time on the user.
    await prisma.user
      .update({ where: { id: userId }, data: { lastLogoutAt: new Date() } })
      .catch((e) => console.error("lastLogoutAt update failed:", e.message));

    // Close this user's active sessions (optionally only the current token).
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : undefined;

    await prisma.session
      .updateMany({
        where: token
          ? { userId, token, isActive: true }
          : { userId, isActive: true },
        data: { isActive: false },
      })
      .catch((e) => console.error("session close failed:", e.message));

    return res.json({ success: true, message: "Logged out successfully" });
  } catch (error: any) {
    return res.status(200).json({ success: true, message: "Logged out" });
  }
};

/////////////////////////
// REAL TOTP MFA
/////////////////////////
export const mfaSetup = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const data = await generateMfaSetupService(userId);
    return res.json({ success: true, data });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const mfaVerifySetup = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const data = await verifyMfaSetupService(userId, req.body?.token);
    return res.json({ success: true, data });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const mfaDisable = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const data = await disableMfaService(userId, req.body?.password);
    return res.json({ success: true, data });
  } catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

// Public — the user has no session yet at this point (mfaToken is the
// only credential, scoped and short-lived).
export const mfaLoginVerify = async (req: Request, res: Response) => {
  try {
    const { mfaToken, totpCode, rememberMe } = req.body;
    if (!mfaToken || !totpCode) return res.status(400).json({ success: false, message: "mfaToken and totpCode are required" });
    const result = await loginVerifyMfaService(String(mfaToken), String(totpCode), rememberMe !== false);
    const userData = (result as any).user || {};
    if (userData.tenantId) {
      auditLogin(userData.tenantId, userData.id, userData.name || userData.email || "unknown", userData.role || "UNKNOWN", req, true);
    }
    return res.json({
      success: true,
      token: (result as any).token,
      refreshToken: (result as any).refreshToken,
      forcePasswordChange: (result as any).forcePasswordChange,
      subscriptionExpired: (result as any).subscriptionExpired || false,
      tenant: (result as any).tenant || null,
      data: userData,
    });
  } catch (error: any) { return res.status(401).json({ success: false, message: error.message }); }
};
