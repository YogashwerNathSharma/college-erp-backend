import crypto from "crypto";

import prisma from "../../utils/prisma";


import {
  PaymentStatus,
  SubscriptionStatus,
  Prisma,
} from "@prisma/client";

//////////////////////////////////////////////////////////////
// RAZORPAY
//////////////////////////////////////////////////////////////

import { razorpay, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from "../../utils/razorpay";

//////////////////////////////////////////////////////////////
// CREATE ORDER
//////////////////////////////////////////////////////////////

export const createOrderService =
  async (
    subscriptionId: string,
    caller?: { tenantId?: string; role?: string }
  ) => {

    //////////////////////////////////////////////////
    // GET SUBSCRIPTION
    //////////////////////////////////////////////////

    const subscription =
      await prisma.tenantSubscription.findUnique({

        where: {
          id: subscriptionId,
        },

      });

    if (!subscription) {

      throw new Error(
        "Subscription not found"
      );

    }

    if (
      caller &&
      caller.role !== "SUPER_ADMIN" &&
      (!caller.tenantId || subscription.tenantId !== caller.tenantId)
    ) {
      throw new Error("Forbidden: Subscription belongs to another tenant");
    }

    //////////////////////////////////////////////////
    // CHECK ALREADY PAID
    //////////////////////////////////////////////////

    const existingPayment =
      await prisma.subscriptionPayment.findFirst({

        where: {

          subscriptionId,

          status:
            PaymentStatus.PAID,

        },

      });

    if (existingPayment) {

      throw new Error(
        "Subscription already paid"
      );

    }

    //////////////////////////////////////////////////
    // CREATE RAZORPAY ORDER
    //////////////////////////////////////////////////

    const options = {

      amount:
        Math.round(
          subscription.amount * 100
        ),

      currency: "INR",

      receipt:
        subscription.subscriptionCode,

    };

    if (!razorpay) {
      throw new Error("Razorpay is not configured on the server");
    }

    let order;
    try {
      order = await razorpay.orders.create(options);
    } catch (rzpError: any) {
      console.error("RAZORPAY ORDER CREATE ERROR:", {
        statusCode: rzpError.statusCode,
        error: rzpError.error,
        message: rzpError.message,
        keyUsed: process.env.RAZORPAY_KEY_ID?.substring(0, 12) + "...",
      });
      throw new Error(
        rzpError?.error?.description || rzpError?.message || "Razorpay order creation failed"
      );
    }

    //////////////////////////////////////////////////
    // UPDATE SUBSCRIPTION
    //////////////////////////////////////////////////

    await prisma.tenantSubscription.update({

      where: {
        id: subscription.id,
      },

      data: {

        razorpayOrderId:
          order.id,

      },

    });

    //////////////////////////////////////////////////
    // CREATE PAYMENT ENTRY
    //////////////////////////////////////////////////

    await prisma.subscriptionPayment.create({

      data: {

        subscriptionId:
          subscription.id,

        amount:
          subscription.amount,

        currency: "INR",

        gateway: "RAZORPAY",

        status:
          PaymentStatus.PENDING,

        razorpayOrderId:
          order.id,

      },

    });

    return { order, keyId: RAZORPAY_KEY_ID };

  };

//////////////////////////////////////////////////////////////
// VERIFY PAYMENT
//////////////////////////////////////////////////////////////

const safeTimingEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const verifyPaymentService =
  async (
    body: any,
    caller?: { tenantId?: string; role?: string }
  ) => {

    const {

      subscriptionId,

      razorpay_order_id,

      razorpay_payment_id,

      razorpay_signature,

    } = body || {};

    if (!subscriptionId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new Error("Incomplete payment verification data");
    }

    if (!RAZORPAY_KEY_SECRET) {
      throw new Error("Razorpay is not configured on the server");
    }

    //////////////////////////////////////////////////
    // VERIFY SIGNATURE
    //////////////////////////////////////////////////

    const generatedSignature =
      crypto
        .createHmac(
          "sha256",
          RAZORPAY_KEY_SECRET
        )
        .update(
          razorpay_order_id +
            "|" +
            razorpay_payment_id
        )
        .digest("hex");

    const isAuthentic = safeTimingEqual(
      generatedSignature,
      razorpay_signature
    );

    if (!isAuthentic) {

      throw new Error(
        "Invalid payment signature"
      );

    }

    //////////////////////////////////////////////////
    // GET SUBSCRIPTION
    //////////////////////////////////////////////////

    const subscription =
      await prisma.tenantSubscription.findUnique({

        where: {
          id: subscriptionId,
        },

      });

    if (!subscription) {

      throw new Error(
        "Subscription not found"
      );

    }

    if (
      caller &&
      caller.role !== "SUPER_ADMIN" &&
      (!caller.tenantId || subscription.tenantId !== caller.tenantId)
    ) {
      throw new Error("Forbidden: Subscription belongs to another tenant");
    }

    // Bind the verified Razorpay order to this exact subscription (prevents replay/plan fraud).
    if (!subscription.razorpayOrderId || subscription.razorpayOrderId !== razorpay_order_id) {
      throw new Error("Payment order does not match this subscription");
    }

    //////////////////////////////////////////////////
    // UPDATE SUBSCRIPTION
    //////////////////////////////////////////////////

    // First deactivate all other subscriptions for this tenant
    await prisma.tenantSubscription.updateMany({
      where: {
        tenantId: subscription.tenantId,
        id: { not: subscription.id },
        isActive: true,
      },
      data: { isActive: false, status: SubscriptionStatus.EXPIRED },
    });

    await prisma.tenantSubscription.update({

      where: {
        id: subscription.id,
      },

      data: {

        paymentStatus:
          PaymentStatus.PAID,

        status:
          SubscriptionStatus.ACTIVE,

        isActive: true,

        razorpayPaymentId:
          razorpay_payment_id,

        razorpaySignature:
          razorpay_signature,

        paymentReference:
          razorpay_payment_id,

        paymentGateway:
          "RAZORPAY",

      },

    });

    //////////////////////////////////////////////////
    // UPDATE TENANT LIMITS
    //////////////////////////////////////////////////

    await prisma.tenant.update({

      where: {
        id: subscription.tenantId,
      },

      data: {

        maxStudents:
          subscription.maxStudents,

        maxTeachers:
          subscription.maxTeachers,

        maxAdmins:
          subscription.maxAdmins,

        maxStorageInGB:
          subscription.maxStorageInGB,

      },

    });

    //////////////////////////////////////////////////
    // UPDATE PAYMENT HISTORY
    //////////////////////////////////////////////////

    await prisma.subscriptionPayment.updateMany({

      where: {

        razorpayOrderId:
          razorpay_order_id,

        subscriptionId:
          subscription.id,

      },

      data: {

        status:
          PaymentStatus.PAID,

        razorpayPaymentId:
          razorpay_payment_id,

        razorpaySignature:
          razorpay_signature,

        paidAt:
          new Date(),

      },

    });

    return {

      success: true,

      message:
        "Payment verified successfully",

    };

  };

//////////////////////////////////////////////////////////////
// GET PAYMENTS
//////////////////////////////////////////////////////////////

export const getPaymentsService =
  async (tenantId?: string) => {

    return prisma.subscriptionPayment.findMany({

      where: tenantId
        ? {
            subscription: {
              tenantId,
            },
          }
        : undefined,

      include: {

        subscription: {

          include: {

            tenant: true,

            plan: true,

          },

        },

      },

      orderBy: {

        createdAt: "desc",

      },

    });

  };

//////////////////////////////////////////////////////////////
// CREATE CUSTOM ORDER (Super Admin - custom amount payment)
//////////////////////////////////////////////////////////////

export const createCustomOrderService = async (
  tenantId: string,
  amount: number
) => {
  // Verify tenant exists
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
  });

  if (!tenant) {
    throw new Error("Tenant not found");
  }

  // Find a plan to reference (planId is required in schema)
  const defaultPlan = await prisma.subscriptionPlan.findFirst({
    orderBy: { price: "asc" },
  });

  if (!defaultPlan) throw new Error("No subscription plans exist. Create at least one plan first.");

  // Create a subscription entry for tracking
  const subscriptionCode = `CUSTOM-${Date.now()}`;
  const startDate = new Date();
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + 30); // Default 30 days for custom

  const subscription = await prisma.tenantSubscription.create({
    data: ({
      tenantId,
      planId: defaultPlan.id,
      subscriptionCode,
      amount,
      currency: "INR",
      startDate,
      endDate,
      status: SubscriptionStatus.PENDING,
      isActive: false,
      maxStudents: tenant.maxStudents || 300,
      maxTeachers: tenant.maxTeachers || 20,
      maxAdmins: tenant.maxAdmins || 2,
      maxStorageInGB: tenant.maxStorageInGB || 5,
    }) as any,
  });

  // Create Razorpay order
  let order;
  try {
    order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: subscriptionCode,
    });
  } catch (rzpError: any) {
    console.error("RAZORPAY CUSTOM ORDER ERROR:", rzpError?.error || rzpError?.message);
    throw new Error(rzpError?.error?.description || rzpError?.message || "Razorpay order creation failed");
  }

  // Update subscription with order id
  await prisma.tenantSubscription.update({
    where: { id: subscription.id },
    data: { razorpayOrderId: order.id },
  });

  // Create payment entry
  await prisma.subscriptionPayment.create({
    data: {
      subscriptionId: subscription.id,
      amount,
      currency: "INR",
      gateway: "RAZORPAY",
      status: PaymentStatus.PENDING,
      razorpayOrderId: order.id,
    },
  });

  return { order, subscriptionId: subscription.id };
};
