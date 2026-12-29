
import prisma from "../../utils/prisma";
import { getInstitutionTerminology } from "../tenant/institution-type.config";
import axios from "axios";
import bcrypt from "bcrypt";
import { generateToken, generateRefreshToken } from "../../utils/jwt";
import jwt from "jsonwebtoken";
import { generateTotpSecret, verifyTotp, buildOtpAuthUrl } from "../../utils/totp";
import { encryptMfaSecret, decryptMfaSecret } from "../../utils/mfaEncryption";
import QRCode from "qrcode";
import { z } from "zod";
import { getPortalConfig } from "./portal.service";

// ⚡ Perf: during a login burst every user of a tenant asks for the SAME
// tenant row and the SAME subscription. Cache 60s + share in-flight lookups.
// Subscription: only an ACTIVE, not-yet-ended one is cached; endDate is
// re-checked on every login, so expiry is never missed.
const _loginTenantCache = new Map<string, { data: any; expires: number }>();
const _loginTenantInflight = new Map<string, Promise<any>>();
const _loginSubCache = new Map<string, { data: any; expires: number }>();
const _loginSubInflight = new Map<string, Promise<any>>();
const LOGIN_CACHE_TTL_MS = 60 * 1000;

// ⚡ Multi-Tenant Multi-SaaS Phase T2: cheap "has this tenant's module setup
// been done yet" flag — ONLY computed for ADMIN logins of a NON-school
// tenant (see call site below), so School logins and every non-ADMIN role
// (Teacher/Student/Parent/etc., on any tenant) never pay this extra query.
// Indexed count on `tenantId` (TenantModule.@@index([tenantId])) — O(1),
// cached 60s same as the tenant/subscription lookups above.
const _loginModuleSetupCache = new Map<string, { data: boolean; expires: number }>();
const _loginModuleSetupInflight = new Map<string, Promise<boolean>>();

const loadLoginSetupComplete = (tenantId: string): Promise<boolean> => {
  const hit = _loginModuleSetupCache.get(tenantId);
  if (hit && hit.expires > Date.now()) return Promise.resolve(hit.data);
  let p = _loginModuleSetupInflight.get(tenantId);
  if (!p) {
    p = prisma.tenantModule
      .count({ where: { tenantId } })
      .then((count) => {
        const complete = count > 0;
        _loginModuleSetupCache.set(tenantId, { data: complete, expires: Date.now() + LOGIN_CACHE_TTL_MS });
        return complete;
      })
      .finally(() => _loginModuleSetupInflight.delete(tenantId));
    _loginModuleSetupInflight.set(tenantId, p);
  }
  return p;
};

const loadLoginTenant = (tenantId: string): Promise<any> => {
  const hit = _loginTenantCache.get(tenantId);
  if (hit && hit.expires > Date.now()) return Promise.resolve(hit.data);
  let p = _loginTenantInflight.get(tenantId);
  if (!p) {
    p = Promise.resolve(
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, type: true, logoUrl: true, backgroundUrl: true, address: true, phone: true, email: true, affiliationNo: true, primaryColor: true },
      })
    )
      .then((data) => {
        if (data) _loginTenantCache.set(tenantId, { data, expires: Date.now() + LOGIN_CACHE_TTL_MS });
        return data;
      })
      .finally(() => _loginTenantInflight.delete(tenantId));
    _loginTenantInflight.set(tenantId, p);
  }
  return p;
};

const loadLoginSubscription = (tenantId: string): Promise<any> => {
  const hit = _loginSubCache.get(tenantId);
  if (hit && hit.expires > Date.now() && new Date(hit.data.endDate) >= new Date()) return Promise.resolve(hit.data);
  let p = _loginSubInflight.get(tenantId);
  if (!p) {
    p = Promise.resolve(
      prisma.tenantSubscription.findFirst({
        where: { tenantId, isActive: true, status: "ACTIVE" },
      })
    )
      .then((sub: any) => {
        if (sub && new Date(sub.endDate) >= new Date()) {
          _loginSubCache.set(tenantId, { data: sub, expires: Date.now() + LOGIN_CACHE_TTL_MS });
        } else {
          _loginSubCache.delete(tenantId);
        }
        return sub;
      })
      .finally(() => _loginSubInflight.delete(tenantId));
    _loginSubInflight.set(tenantId, p);
  }
  return p;
};

// bcrypt cost for login re-hash (10 = OWASP minimum, ~4x faster than 12)
const LOGIN_HASH_ROUNDS = 10;

// "Remember Me" — the refresh token's lifetime when NOT remembered.
// Omitting rememberMe (every pre-existing caller) keeps the default 30d
// refresh token exactly as before — zero change for old clients.
const SHORT_REFRESH_EXPIRY = "1d";

/////////////////////////
// PASSWORD STRENGTH VALIDATION
/////////////////////////
const passwordSchema = z.string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character");

/////////////////////////
// REGISTER SERVICE (SECURED)
/////////////////////////
export const registerService = async (data: any) => {
  let { name, email, password, tenantId, role } = data;
  email = email.toLowerCase().trim();

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) throw new Error("Email already registered");

  const allowedRoles = ["ADMIN", "TEACHER", "STUDENT", "PRINCIPAL", "FOUNDER", "ACCOUNTANT", "LIBRARIAN", "TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN", "HR_MANAGER", "RECEPTIONIST", "PARENT", "STAFF"];
  if (!allowedRoles.includes(role)) role = "ADMIN";

  const finalPassword = (password || "").trim();
  if (!finalPassword) {
    throw new Error("Password is required");
  }

  // Validate password strength
  passwordSchema.parse(finalPassword);

  // bcrypt cost factor 12 (stronger hashing)
  const hashed = await bcrypt.hash(finalPassword, 12);

  const user = await prisma.user.create({
    data: { name, email, password: hashed, role, tenantId, isFirstLogin: true },
  });

  const { password: _, ...safeUser } = user;
  return safeUser;
};

/////////////////////////
// Shared login finalization — used by BOTH password login and Google
// login once a valid, active User has already been identified by each
// method's own means (password match, or a Google-verified email).
// Everything in here is the EXACT, unchanged tail of the original
// loginService — this refactor only gives it a name so a second entry
// point (Google) can reuse it instead of duplicating it.
/////////////////////////
// `mfaVerified` — set true ONLY by loginVerifyMfaService after a correct
// TOTP code was already checked. Every other caller omits it (defaults
// false), so the MFA gate below applies to every normal login attempt.
const finalizeLoginForUser = async (user: any, rememberMe?: boolean, mfaVerified: boolean = false) => {
  if (user.tenantId && user.role !== "SUPER_ADMIN") {
    const t = await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { isActive: true, isDeleted: true } });
    if (!t || t.isActive === false || t.isDeleted === true) {
      throw new Error("Account is deactivated. Your institution's access is disabled.");
    }
  }
  if (user.isActive === false || user.isDeleted === true || ["INACTIVE", "SUSPENDED", "BLOCKED"].includes(String((user as any).status || "").toUpperCase())) {
    throw new Error("Account is deactivated. Please contact your administrator.");
  }

  // Real TOTP MFA gate (Phase 4 Hardening follow-up — "God Mode MFA" was
  // previously just a stored flag, never actually enforced anywhere).
  // Only fires for a user who has COMPLETED setup (twoFactorEnabled AND
  // has a stored secret) — a user who merely toggled the flag without
  // finishing setup is never locked out. Issues a short-lived (5 min)
  // "mfa_pending" token instead of real access/refresh tokens; the
  // caller must present this + a valid TOTP code to /api/auth/mfa/verify
  // to get real tokens (see loginVerifyMfaService below).
  if (user.twoFactorEnabled && user.totpSecretEncrypted && !mfaVerified) {
    const mfaToken = jwt.sign({ userId: user.id, purpose: "mfa_pending" }, process.env.JWT_SECRET!, { expiresIn: "5m" });
    return { mfaRequired: true, mfaToken, user: { id: user.id, email: user.email, name: user.name } };
  }

  // Record last login time (fire-and-forget; must not block login).
  prisma.user
    .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    .catch((e) => console.error("lastLoginAt update failed:", e.message));

  // ⚡ Perf: tenant lookup runs in parallel with the subscription check
  const tenantPromise = user.tenantId ? loadLoginTenant(user.tenantId) : Promise.resolve(null);
  tenantPromise.catch(() => {}); // avoid unhandled rejection; awaited below

  if (user.role !== "SUPER_ADMIN") {
    const activeSubscription = await loadLoginSubscription(user.tenantId!);

    if (!activeSubscription || new Date(activeSubscription.endDate) < new Date()) {
      if (activeSubscription) {
        _loginSubCache.delete(user.tenantId!);
        await prisma.tenantSubscription.update({
          where: { id: activeSubscription.id },
          data: { isActive: false, status: "EXPIRED" },
        });
      }

      const fullTenant = await tenantPromise;
      const tenant = fullTenant
        ? { id: fullTenant.id, name: fullTenant.name, type: fullTenant.type, terminology: getInstitutionTerminology(fullTenant.type) }
        : null;

      const token = generateToken({ userId: user.id, tenantId: user.tenantId, role: user.role });
      return {
        user: { ...user, password: undefined },
        token,
        refreshToken: undefined,
        forcePasswordChange: false,
        subscriptionExpired: true,
        tenant,
      };
    }
  }

  // Generate short-lived access token (15 min) + refresh token (30d, or
  // 1d when "Remember Me" was explicitly unchecked).
  const token = generateToken({ userId: user.id, tenantId: user.tenantId, role: user.role });
  const refreshToken = generateRefreshToken(
    { userId: user.id, tenantId: user.tenantId, role: user.role },
    rememberMe === false ? SHORT_REFRESH_EXPIRY : undefined
  );

  // Create an active session record so Super Admin can see who is logged in.
  // Fire-and-forget: must never block or break login.
  prisma.session
    .create({
      data: {
        userId: user.id,
        tenantId: user.tenantId || undefined,
        token,
        isActive: true,
        lastActivity: new Date(),
        expiresAt: new Date(Date.now() + (rememberMe === false ? 1 : 30) * 24 * 60 * 60 * 1000),
      },
    })
    .catch((e) => console.error("session create failed:", e.message));

  const { password: _, ...safeUser } = user;

  const tenant = await tenantPromise;

  // Get portal config for the user's role
  const portal = getPortalConfig(user.role);

  // 🏫 Multi-Tenant Multi-SaaS Phase T2 — only for ADMIN logins of a
  // non-school tenant: tell the frontend whether this tenant's module
  // setup is done yet, so it can land on a type-aware "setup" screen
  // instead of a half-empty /dashboard. School tenants (and every other
  // role) are NEVER touched — `tenant` object is returned exactly as
  // before for them, so nothing about today's login flow changes.
  // Attach institution-type vocabulary to every tenant response (School
  // included — getInstitutionTerminology() returns the exact School
  // defaults for type "school", so nothing visually changes for School).
  let tenantForResponse = tenant ? { ...tenant, terminology: getInstitutionTerminology(tenant.type) } : tenant;
  if (tenantForResponse && user.role === "ADMIN" && String(tenant!.type || "").toLowerCase() !== "school") {
    const setupComplete = await loadLoginSetupComplete(user.tenantId!);
    tenantForResponse = { ...tenantForResponse, setupComplete };
  }

  return {
    user: safeUser,
    token,
    refreshToken,
    forcePasswordChange: user.isFirstLogin || false,
    subscriptionExpired: false,
    tenant: tenantForResponse,
    portal,
  };
};

/////////////////////////
// LOGIN SERVICE (WITH SUBSCRIPTION CHECK — SECURED)
// `rememberMe` is OPTIONAL — every existing caller that doesn't pass it
// gets EXACTLY today's behavior (30-day refresh token). Only an explicit
// `rememberMe: false` from the "Remember Me" checkbox shortens it.
/////////////////////////
export const loginService = async (email: string, password: string, rememberMe?: boolean) => {
  const normalizedEmail = email.toLowerCase().trim();
  const cleanPassword = password.trim();

  let user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  // Fallback: older rows may have been saved with mixed-case email
  if (!user) {
    user = await prisma.user.findFirst({ where: { email: { equals: normalizedEmail, mode: "insensitive" }, isDeleted: false } });
  }

  // ── Fallback: STUDENT PORTAL USERNAME LOGIN ──
  // Student credentials (generated by Admin or Class Teacher) are issued as a
  // short "username" (e.g. admission-number based, like "1284") — NOT an
  // email. The underlying User record is still keyed by email, so when the
  // primary email lookup above finds nothing, try resolving the input as a
  // StudentCredential.username instead, and fall through into the SAME
  // existing flow below once the real User is found. This only runs when
  // the normal email login would otherwise fail — it never changes behavior
  // for any already-working email-based login (Admin/Teacher/Student-by-email).
  if (!user) {
    // NOTE: `username` is only unique together with tenantId
    // (`@@unique([username, tenantId])`), never on its own — so
    // `findUnique({ where: { username } })` is rejected by Prisma at
    // runtime (no single/compound unique match), which was silently
    // swallowed into "Invalid credentials" below. Use findFirst instead.
    const credential = await prisma.studentCredential.findFirst({ where: { username: normalizedEmail } });
    if (credential && credential.isActive) {
      const credentialMatch = await bcrypt.compare(cleanPassword, credential.passwordHash);
      if (credentialMatch) {
        // The current username FORMAT is itself an email address (e.g.
        // "aayush1284@tenant.com") — in that case it already IS the
        // User.email to look up. Only older, short-form usernames (e.g.
        // "1284", generated before this format changed) need the legacy
        // "@student.local" derivation.
        const student = await prisma.student.findFirst({ where: { id: credential.studentId }, select: { email: true } });
        const usernameIsEmail = credential.username.includes("@");
        const derivedEmail = (
          usernameIsEmail ? credential.username : (student?.email || `${credential.username}@student.local`)
        ).toLowerCase();
        user = await prisma.user.findUnique({ where: { email: derivedEmail } });
      }
    }
  }

  if (!user) throw new Error("Invalid credentials");
  const isMatch = await bcrypt.compare(cleanPassword, user.password);
  if (!isMatch) throw new Error("Invalid credentials");

  // ⚡ Perf (free-tier CPU): old hashes use cost 12 (~4x slower to verify).
  // After a successful login, silently re-hash the SAME password at cost 10.
  // Password does not change; next login of this user is ~4x cheaper on CPU.
  try {
    if (bcrypt.getRounds(user.password) > LOGIN_HASH_ROUNDS) {
      const uid = user.id;
      bcrypt
        .hash(cleanPassword, LOGIN_HASH_ROUNDS)
        .then((h) => prisma.user.update({ where: { id: uid }, data: { password: h } }))
        .catch((e) => console.error("password rehash failed:", e.message));
    }
  } catch {
    /* not a bcrypt hash — leave untouched */
  }

  return finalizeLoginForUser(user, rememberMe);
};

/////////////////////////
// REAL TOTP MFA — setup, verify-setup, disable, and the login-time
// second step. "God Mode MFA" per the blueprint, actually enforced now
// (the pre-existing `twoFactorEnabled` flag used to do nothing).
/////////////////////////

// Step 1 of setup: generate a new secret, store it UNVERIFIED (encrypted),
// return a QR code + manual-entry key. twoFactorEnabled stays false until
// verifySetup succeeds — so a half-finished setup never locks anyone out.
export const generateMfaSetupService = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");

  const secret = generateTotpSecret();
  await prisma.user.update({ where: { id: userId }, data: { totpSecretEncrypted: encryptMfaSecret(secret), twoFactorEnabled: false } });

  const otpauthUrl = buildOtpAuthUrl(secret, user.email, "College ERP");
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
  return { secret, otpauthUrl, qrCodeDataUrl };
};

// Step 2 of setup: user enters the code their authenticator app shows —
// only THIS flips twoFactorEnabled to true.
export const verifyMfaSetupService = async (userId: string, token: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.totpSecretEncrypted) throw new Error("No MFA setup in progress. Start setup first.");
  const secret = decryptMfaSecret(user.totpSecretEncrypted);
  if (!verifyTotp(secret, token)) throw new Error("Invalid code. Please try again.");
  await prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });
  return { success: true };
};

// Disabling requires the CURRENT password — prevents a stolen/unlocked
// session from silently turning off MFA protection.
export const disableMfaService = async (userId: string, password: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");
  const isMatch = await bcrypt.compare(String(password || ""), user.password);
  if (!isMatch) throw new Error("Incorrect password");
  await prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, totpSecretEncrypted: null } });
  return { success: true };
};

// The login-time second step — called with the short-lived mfaToken
// `finalizeLoginForUser` issued, plus the 6-digit code from the user's
// authenticator app. Re-verifies the token's purpose/expiry itself
// (independent of authMiddleware, since the user has no real session
// yet at this point), then re-runs finalization with mfaVerified=true
// so the gate is skipped and real tokens are issued this time.
export const loginVerifyMfaService = async (mfaToken: string, totpCode: string, rememberMe?: boolean) => {
  let decoded: any;
  try {
    decoded = jwt.verify(mfaToken, process.env.JWT_SECRET!);
  } catch {
    throw new Error("Your MFA session has expired. Please log in again.");
  }
  if (!decoded || decoded.purpose !== "mfa_pending" || !decoded.userId) {
    throw new Error("Invalid MFA session. Please log in again.");
  }
  const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
  if (!user || !user.totpSecretEncrypted) throw new Error("Invalid MFA session. Please log in again.");
  const secret = decryptMfaSecret(user.totpSecretEncrypted);
  if (!verifyTotp(secret, totpCode)) throw new Error("Invalid authentication code.");
  return finalizeLoginForUser(user, rememberMe, true);
};

/////////////////////////
// GOOGLE LOGIN SERVICE — Phase 4 Hardening follow-up (user-requested)
// Verifies the Google ID token via Google's own tokeninfo endpoint (no
// new npm dependency needed — uses the `axios` already in this project)
// and signs in an EXISTING User whose email matches the Google-verified
// email. Deliberately does NOT auto-create a new account — a Google
// sign-in substitutes for the password check only, not for a tenant
// admin's decision to create the user in the first place. Works for any
// tenant (School/Coaching/College/University) exactly like password
// login, since both key off the same global User.email.
/////////////////////////
export const googleLoginService = async (idToken: string, rememberMe?: boolean) => {
  if (!idToken) throw new Error("Google ID token is required");
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new Error("Google login is not configured on this server. Contact your administrator.");
  }

  let payload: any;
  try {
    const { data } = await axios.get("https://oauth2.googleapis.com/tokeninfo", { params: { id_token: idToken }, timeout: 8000 });
    payload = data;
  } catch {
    throw new Error("Invalid or expired Google sign-in. Please try again.");
  }

  // `aud` must match OUR registered Google Client ID — otherwise a token
  // issued for a completely different Google app could be replayed here.
  if (!payload || payload.aud !== process.env.GOOGLE_CLIENT_ID) {
    throw new Error("Invalid Google sign-in.");
  }
  if (payload.email_verified !== "true" && payload.email_verified !== true) {
    throw new Error("Your Google email is not verified.");
  }

  const normalizedEmail = String(payload.email || "").toLowerCase().trim();
  if (!normalizedEmail) throw new Error("Invalid Google sign-in.");

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new Error("No account found for this Google email. Ask your institution administrator to create your account first.");
  }
  if (user.isActive === false || user.isDeleted === true || ["INACTIVE", "SUSPENDED", "BLOCKED"].includes(String((user as any).status || "").toUpperCase())) {
    throw new Error("Account is deactivated. Please contact your administrator.");
  }

  return finalizeLoginForUser(user, rememberMe);
};
