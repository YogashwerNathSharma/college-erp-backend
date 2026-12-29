import helmet from "helmet";
import cors from "cors";

// Helmet for security headers (with CSP enabled)
export const securityHeaders = helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'strict-dynamic'"],
      styleSrc: ["'self'", "'unsafe-inline'"],  // unsafe-inline needed for UI frameworks (Tailwind, inline styles)
      imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
      connectSrc: ["'self'", ...(process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean)
        : ["http://localhost:5174", "http://localhost:5173", "http://localhost:3000"])],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true,
  },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
});

// Production CORS config.
// Render may assign a different *.onrender.com hostname to the frontend,
// so keep explicit CORS_ORIGIN support while safely allowing Render origins.
const configuredOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean)
  : [
      "http://localhost:5174",
      "http://localhost:5173",
      "http://localhost:3000",
    ];

export const corsConfig = cors({
  origin: (origin, callback) => {
    // Non-browser/server-to-server requests have no Origin header.
    if (!origin) return callback(null, true);

    const isConfigured = configuredOrigins.includes(origin);
    // H5 (production audit fix): strict is now ON by default whenever CORS_ORIGIN
    // is explicitly configured — the old behaviour required an extra opt-in
    // (CORS_STRICT=true) that was never set on Render, so every *.onrender.com
    // site could call the API. Set CORS_STRICT=false only for a temporary rollback.
    // H5 follow-up: a production deploy that simply forgot to set
    // CORS_ORIGIN previously fell straight through to the permissive
    // *.onrender.com wildcard below WITH credentials:true — i.e. it failed
    // OPEN on a missing env var. Force strict mode whenever NODE_ENV is
    // production too, not only when CORS_ORIGIN happens to be set.
    const isProd = process.env.NODE_ENV === "production";
    const strict = (isProd || !!process.env.CORS_ORIGIN) && String(process.env.CORS_STRICT || "").toLowerCase() !== "false";
    const isRenderOrigin = !strict && /^https:\/\/([a-z0-9-]+)\.onrender\.com$/i.test(origin);

    if (isConfigured || isRenderOrigin) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Device-Fingerprint", "X-Tenant-ID", "X-Academic-Year-Id"],
});
