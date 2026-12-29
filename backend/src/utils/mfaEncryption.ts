import crypto from "crypto";

// ═══════════════════════════════════════════════════════════════════════
// MFA secret encryption — AES-256-GCM, mirrors the pattern already
// established by utils/coeEncryption.ts (CoE Confidential Suite), but
// with its OWN env var (`MFA_ENCRYPTION_KEY`) so the two features stay
// decoupled — a deployment that only uses MFA never needs
// COE_ENCRYPTION_KEY, and vice versa.
//
// Key: a 32-byte key given as a 64-char hex string. Generate one with:
//   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
// Throws a clear error at USE time (not import time) if missing, so a
// deployment that never enables MFA for any user is never affected.
// ═══════════════════════════════════════════════════════════════════════

const ALGORITHM = "aes-256-gcm";

function getKey(): Buffer {
  const hex = process.env.MFA_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error(
      "MFA_ENCRYPTION_KEY is not configured (must be a 64-char hex string / 32 bytes). " +
      "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\" " +
      "and set it in your .env before enabling two-factor authentication."
    );
  }
  return Buffer.from(hex, "hex");
}

export function encryptMfaSecret(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString("base64");
}

export function decryptMfaSecret(encoded: string): string {
  const key = getKey();
  const raw = Buffer.from(encoded, "base64");
  const iv = raw.subarray(0, 12);
  const authTag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
