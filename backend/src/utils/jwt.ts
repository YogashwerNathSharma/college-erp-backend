import jwt from "jsonwebtoken";

// ⚡ Token expiry — configurable via environment variable
// Default: 3 hours | Set JWT_EXPIRES_IN in .env to customize (e.g. "2h", "7d", "30m")
const ACCESS_TOKEN_EXPIRY = (process.env.JWT_EXPIRES_IN || "4h") as any;
const REFRESH_TOKEN_EXPIRY = (process.env.JWT_REFRESH_EXPIRES_IN || "30d") as any;

// Access token (default: 1 hour)
export const generateToken = (payload: any) => {
  // "purpose" claim distinguishes an access token from a refresh token.
  // Without it, and since JWT_REFRESH_SECRET falls back to JWT_SECRET when
  // unset, a leaked/short-lived access token could otherwise be replayed
  // straight at /refresh-token to mint fresh access tokens indefinitely.
  return jwt.sign({ ...payload, purpose: "access" }, process.env.JWT_SECRET!, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  });
};

// Long-lived refresh token (default: 30 days). `expiresInOverride` is used
// by "Remember Me" — when the user does NOT check it, login issues a
// short-lived refresh token (e.g. "1d") instead of the default 30d, so the
// session naturally expires sooner. Omitted (the only behavior any existing
// caller uses) keeps the exact current 30-day default — zero change for
// every call site that doesn't pass it.
export const generateRefreshToken = (payload: any, expiresInOverride?: string) => {
  const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET!;
  return jwt.sign({ ...payload, purpose: "refresh" }, secret, {
    expiresIn: (expiresInOverride || REFRESH_TOKEN_EXPIRY) as any,
  });
};

export const verifyToken = (token: string) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
  // Reject a refresh token presented as an access token (relevant mainly
  // when JWT_REFRESH_SECRET isn't set, so both are signed with the same key).
  if (decoded && typeof decoded === "object" && decoded.purpose === "refresh") {
    throw new Error("Invalid token purpose: refresh token used as access token");
  }
  return decoded;
};

export const verifyRefreshToken = (token: string) => {
  const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET!;
  const decoded = jwt.verify(token, secret) as any;
  if (decoded && typeof decoded === "object" && decoded.purpose !== "refresh") {
    throw new Error("Invalid token purpose: access token used as refresh token");
  }
  return decoded;
};
