import crypto from "crypto";

// ═══════════════════════════════════════════════════════════════════════
// CoE ENCRYPTION — AES-256-GCM helper for question-paper-at-rest
// encryption (Implementation Blueprint v1.0 §8 "CoE Confidentiality
// Controls": "Encrypt question paper files at rest").
//
// Key comes from process.env.COE_ENCRYPTION_KEY — a 32-byte key, given
// as a 64-char hex string (generate one with:
//   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
// ). Throws a clear error at USE time (not at import time) if missing,
// so a deployment that never touches the CoE module is never affected.
// ═══════════════════════════════════════════════════════════════════════

const ALGORITHM = "aes-256-gcm";

function getKey(): Buffer {
  const hex = process.env.COE_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error(
      "COE_ENCRYPTION_KEY is not configured (must be a 64-char hex string / 32 bytes). " +
      "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\" " +
      "and set it in your .env before using the CoE Confidential Suite."
    );
  }
  return Buffer.from(hex, "hex");
}

// Returns a single base64 string: iv(12) + authTag(16) + ciphertext.
export function encryptText(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString("base64");
}

export function decryptText(encoded: string): string {
  const key = getKey();
  const raw = Buffer.from(encoded, "base64");
  const iv = raw.subarray(0, 12);
  const authTag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

// A random, unguessable code for masked bundles / degree verification —
// never a sequential id (blueprint §8: mask identity before evaluator
// assignment; degrees must be independently verifiable).
export function generateSecureCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
}
