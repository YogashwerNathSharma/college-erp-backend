/**
 * Custom (YN-UDP) Fee Receipt Service
 *
 * Bridges the YN-UDP visual template designer into fee receipt generation —
 * same bridge custom-certificate.service.ts already built for certificates,
 * reused here as-is (it is already generic: template id + a flat
 * placeholder-data object in, a PDF buffer out). Nothing in
 * custom-certificate.service.ts is modified, so certificate generation is
 * completely unaffected by this file existing.
 *
 * IMPORTANT: this pipeline only ever runs when a tenant has explicitly set
 * feeSettings.receipt.receiptDesign === "custom" with a chosen
 * customTemplateId (see fee-receipt-pdf.controller.ts). Every other tenant
 * keeps generating the exact same classic/modern receipt as before.
 */

import prisma from "../../utils/prisma";
import {
  listDesignTemplates,
  getDesignTemplate,
  generateCustomCertificatePDF,
  extractPlaceholderKeys,
  DesignTemplateSummary,
} from "../students/custom-certificate.service";

export type ReceiptDesignTemplateSummary = DesignTemplateSummary;

// GET-equivalent: list this tenant's saved receipt designs (+ shared default library).
export async function listReceiptDesignTemplates(tenantId: string): Promise<ReceiptDesignTemplateSummary[]> {
  return listDesignTemplates(tenantId, "receipt");
}

export async function getReceiptDesignTemplate(tenantId: string, templateId: string) {
  return getDesignTemplate(tenantId, templateId);
}

export function extractReceiptPlaceholderKeys(canvasJSON: any): string[] {
  return extractPlaceholderKeys(canvasJSON);
}

function numberToWordsSafe(n: number): string {
  try {
    // Reuse the same converter fee-receipt-pdf.service.ts uses, if exported;
    // otherwise fall back to a plain number so this never throws.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("./fee-receipt-pdf.service");
    if (typeof mod.numberToWords === "function") return mod.numberToWords(n);
  } catch {
    /* ignore */
  }
  return String(n);
}

// Builds the flat {{placeholder}} data a custom YN-UDP receipt design can use,
// from the same underlying payment/student/fee data the classic/modern
// receipt already renders from.
export async function buildReceiptPlaceholderData(paymentId: string, tenantId: string): Promise<Record<string, any>> {
  const payment = await prisma.feePayment.findFirst({
    where: { id: paymentId, tenantId },
    include: {
      studentFee: {
        include: {
          enrollment: {
            include: { student: true, class: true, section: true, academicYear: true },
          },
          feeStructure: { include: { items: { include: { feeHead: true } } } },
        },
      },
    },
  });
  if (!payment) throw new Error("Payment not found");

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  const studentFee = payment.studentFee as any;
  const enrollment = studentFee?.enrollment;
  const student = enrollment?.student;
  if (!student) throw new Error("Student data not found for this payment");

  const items = (studentFee?.feeStructure?.items || []).map(
    (item: any) => `${item.feeHead?.name || item.name || "Fee"}: ${item.amount || 0}`
  );
  const feeItemsSummary = items.length ? items.join(", ") : `Tuition Fee: ${payment.amount || 0}`;

  return {
    receipt_no: payment.receiptNumber || payment.id?.slice(-8).toUpperCase() || "N/A",
    receipt_date: new Date(payment.paymentDate || payment.createdAt).toLocaleDateString("en-IN"),
    student_name: `${student.firstName} ${student.lastName}`,
    admission_no: student.admissionNo || "",
    class_name: enrollment?.class?.name || "N/A",
    section_name: enrollment?.section?.name || "",
    father_name: student.fatherName || "",
    phone: student.phone || student.fatherPhone || "",
    fee_items_summary: feeItemsSummary,
    total_amount: studentFee?.totalAmount || payment.amount || 0,
    discount_amount: studentFee?.discountAmount || 0,
    fine_amount: studentFee?.fineAmount || payment.fineAmount || 0,
    net_amount: payment.amount || 0,
    paid_amount: payment.amount || 0,
    balance_amount: studentFee?.balanceAmount || 0,
    payment_mode: payment.paymentMode || payment.method || "Cash",
    transaction_id: payment.transactionId || payment.referenceNumber || "",
    amount_in_words: numberToWordsSafe(payment.amount || 0),
    academic_year: enrollment?.academicYear?.name || "",
    school_name: (tenant as any)?.name || "",
    school_address: (tenant as any)?.address || "",
    school_phone: (tenant as any)?.phone || "",
    school_email: (tenant as any)?.email || "",
    school_logo: (tenant as any)?.logoUrl || "",
    received_by: payment.collectedBy || "Office",
  };
}

// Convenience: fetch the chosen receipt design + this payment's data,
// substitute, and render — one call for the controller to use.
export async function generateCustomReceiptPDF(
  paymentId: string,
  tenantId: string,
  templateId: string
): Promise<{ pdfBuffer: Buffer; templateName: string }> {
  const data = await buildReceiptPlaceholderData(paymentId, tenantId);
  return generateCustomCertificatePDF(tenantId, templateId, data);
}
