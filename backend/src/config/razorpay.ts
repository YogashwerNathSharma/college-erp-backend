// This file is kept only for backward compatibility with any code that
// might still import it. The real, environment-aware (test in dev / live
// in production) Razorpay instance now lives in ../utils/razorpay.ts —
// always import from there in new code.
import { razorpay } from "../utils/razorpay";

export default razorpay;
