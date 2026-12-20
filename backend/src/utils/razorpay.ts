// ════════════════════════════════════════════════════════════
// 🔒 SINGLE SOURCE OF TRUTH FOR RAZORPAY CREDENTIALS
//
// Picks TEST keys automatically in development and LIVE keys in
// production (NODE_ENV=production, e.g. on Render), so local testing
// can never accidentally hit real money, and so the frontend never has
// to guess/hardcode a key that can drift out of sync with the backend.
//
// Every order-creation endpoint should import `razorpay` + `RAZORPAY_KEY_ID`
// from here (not construct its own Razorpay instance), and should return
// `RAZORPAY_KEY_ID` to the frontend in the order response so the checkout
// widget always opens with the exact key the order was created under.
// ════════════════════════════════════════════════════════════

import Razorpay from "razorpay";

const isProduction = process.env.NODE_ENV === "production";

// Prefer the explicit TEST/LIVE pair for the current environment. Fall back
// to the legacy RAZORPAY_KEY_ID/SECRET only if the environment-specific pair
// isn't set, so existing deployments don't break during migration.
const RAZORPAY_KEY_ID =
  (isProduction ? process.env.RAZORPAY_LIVE_KEY_ID : process.env.RAZORPAY_TEST_KEY_ID) ||
  process.env.RAZORPAY_KEY_ID ||
  "";

const RAZORPAY_KEY_SECRET =
  (isProduction ? process.env.RAZORPAY_LIVE_KEY_SECRET : process.env.RAZORPAY_TEST_KEY_SECRET) ||
  process.env.RAZORPAY_KEY_SECRET ||
  "";

export const razorpay = RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;

export { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET };

console.log(
  `✅ Razorpay initialized in ${isProduction ? "LIVE" : "TEST"} mode with key:`,
  RAZORPAY_KEY_ID ? RAZORPAY_KEY_ID.substring(0, 12) + "..." : "(none configured)"
);
