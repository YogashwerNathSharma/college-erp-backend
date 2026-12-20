import crypto from "crypto";

/**
 * Generates a random, strong temporary password.
 *
 * Replaces the previous hardcoded defaults ("Admin@123", "123456") that were
 * identical across every tenant/admin/staff account created by the app
 * (Critical finding NC2, 2026-12-20 audit). A random value here removes the
 * "well-known default password" risk even though forced-reset-on-first-login
 * is not wired up yet (the `mustChangePassword` User field only exists in
 * `prisma/schema-migration-additions.prisma`, not in the applied schema —
 * adding it requires a migration that must be run and reviewed separately).
 *
 * Output always contains upper, lower, digit and symbol characters and is
 * safe to show once to the admin that triggered the creation flow.
 */
export function generateSecurePassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I/O to avoid confusion
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*-_=+";
  const all = upper + lower + digits + symbols;

  const pick = (charset: string) => charset[crypto.randomInt(0, charset.length)];

  const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  const rest = Array.from({ length: Math.max(length - required.length, 0) }, () => pick(all));

  const chars = [...required, ...rest];
  // Fisher-Yates shuffle so required chars aren't always at the front.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}
