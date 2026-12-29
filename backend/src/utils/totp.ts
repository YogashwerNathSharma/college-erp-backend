import crypto from "crypto";

// ═══════════════════════════════════════════════════════════════════════
// TOTP (RFC 6238) — pure Node `crypto`, no new npm dependency needed
// (same philosophy as the Google Sign-In verification added earlier this
// session: ships immediately after a restart, no npm install step).
// Used for real Super Admin / user MFA (the blueprint's "God Mode MFA"
// item — a `twoFactorEnabled` flag existed before but was never actually
// checked anywhere at login).
// ═══════════════════════════════════════════════════════════════════════

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;
const WINDOW = 1; // accept ±1 step (±30s) of clock drift

function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, output = "";
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// Generates a new random secret (20 bytes = 32-char base32, the standard
// authenticator-app size — Google/Microsoft/Authy all expect this).
export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  // Counter is a 64-bit big-endian integer — Node has no writeBigUInt64BE
  // on older targets' typings in some setups, so write it manually in two
  // 32-bit halves for maximum compatibility.
  counterBuf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

export function generateTotp(secretBase32: string, forTimeMs: number = Date.now()): string {
  const counter = Math.floor(forTimeMs / 1000 / STEP_SECONDS);
  return hotp(secretBase32, counter);
}

// Verifies a 6-digit code, tolerating ±1 step (±30s) of clock drift.
export function verifyTotp(secretBase32: string, token: string, window: number = WINDOW): boolean {
  const clean = String(token || "").trim();
  if (!/^\d{6}$/.test(clean)) return false;
  const nowCounter = Math.floor(Date.now() / 1000 / STEP_SECONDS);
  for (let errorWindow = -window; errorWindow <= window; errorWindow++) {
    const candidate = hotp(secretBase32, nowCounter + errorWindow);
    // Constant-time compare to avoid timing side-channels on the code check.
    if (candidate.length === clean.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(clean))) {
      return true;
    }
  }
  return false;
}

// Standard otpauth:// URL that every authenticator app (Google
// Authenticator, Microsoft Authenticator, Authy, 1Password, ...)
// recognizes for QR-code provisioning.
export function buildOtpAuthUrl(secretBase32: string, accountLabel: string, issuer: string): string {
  const encodedLabel = encodeURIComponent(`${issuer}:${accountLabel}`);
  const encodedIssuer = encodeURIComponent(issuer);
  return `otpauth://totp/${encodedLabel}?secret=${secretBase32}&issuer=${encodedIssuer}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}
