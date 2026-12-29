import prisma from "../../config/prisma";
import crypto from "crypto";
import { sendSms } from "./helpers/sms.helper";
import { sendWhatsApp } from "./helpers/whatsapp.helper";
import { sendEmail } from "./helpers/email.helper";

// ─── Idempotency guard for bulk blasts ───
// A bulk SMS/WhatsApp/Email send had no dedupe at all: if the admin's
// request timed out (hundreds of provider HTTP calls can take a while) and
// they clicked "Send" again, or the frontend auto-retried, every recipient
// got the exact same blast TWICE with no record of the duplication. This
// fingerprints (tenant + channel + message + sorted recipient list) and
// rejects an identical resubmission within a short window.
// NOTE: in-memory only — won't dedupe across multiple server instances or
// past a restart. That's a known, separately-tracked limitation shared by
// every other in-memory cache in this codebase; a durable fix needs a
// requestId column on CommunicationLog (schema migration).
const DEDUPE_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
const recentBlastFingerprints = new Map<string, number>();

function assertNotDuplicateBlast(tenantId: string, channel: string, message: string, recipientKeys: string[]): void {
  const fingerprint = crypto
    .createHash("sha256")
    .update(`${tenantId}:${channel}:${message}:${[...recipientKeys].sort().join(",")}`)
    .digest("hex");
  const prevExpiry = recentBlastFingerprints.get(fingerprint);
  const now = Date.now();
  if (prevExpiry && prevExpiry > now) {
    throw new Error("This exact message was already sent to this recipient list moments ago — refusing to send it twice. Wait a couple of minutes if you really need to resend.");
  }
  recentBlastFingerprints.set(fingerprint, now + DEDUPE_WINDOW_MS);
}

// ============================================
// NOTICE CRUD
// ============================================

export const createNotice = async (data: any, tenantId: string, createdBy: string) => {
  return prisma.notice.create({
    data: {
      title: data.title,
      content: data.content,
      type: data.type || "GENERAL",
      audience: data.audience || "ALL",
      targetAudience: data.targetAudience || data.audience || null,
      attachmentUrl: data.attachmentUrl || null,
      isPinned: data.isPinned === "true" || data.isPinned === true,
      tenantId,
      publishedBy: createdBy,
      createdBy,
      classId: data.classId || null,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      publishDate: data.publishDate ? new Date(data.publishDate) : new Date(),
      expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
    },
  });
};

export const getAllNotices = async (tenantId: string, filters?: {
  type?: string;
  targetAudience?: string;
  classId?: string;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const page = filters?.page || 1;
  const limit = filters?.limit || 20;
  const skip = (page - 1) * limit;

  const where: any = { tenantId, isDeleted: false };
  if (filters?.type) where.type = filters.type;
  if (filters?.targetAudience) where.targetAudience = filters.targetAudience;
  if (filters?.classId) where.classId = filters.classId;
  if (filters?.search) {
    where.OR = [
      { title: { contains: filters.search, mode: "insensitive" } },
      { content: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const [notices, total] = await Promise.all([
    prisma.notice.findMany({
      where,
      orderBy: [{ isPinned: "desc" }, { publishDate: "desc" }],
      skip,
      take: limit,
    }),
    prisma.notice.count({ where }),
  ]);

  // Resolve publishedBy (a raw User id) to a display name for the UI
  const userIds = [...new Set(notices.map((n: any) => n.publishedBy).filter(Boolean))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const userNameMap = new Map(users.map((u: any) => [u.id, u.name]));
  const noticesWithNames = notices.map((n: any) => ({ ...n, publishedByName: userNameMap.get(n.publishedBy) || "Admin" }));

  return { notices: noticesWithNames, total, page, limit, totalPages: Math.ceil(total / limit) };
};

export const getNoticeById = async (id: string, tenantId: string) => {
  return prisma.notice.findFirst({
    where: { id, tenantId, isDeleted: false },
  });
};

export const updateNotice = async (id: string, data: any, tenantId: string) => {
  const updateData: any = {};
  if (data.title !== undefined) updateData.title = data.title;
  if (data.content !== undefined) updateData.content = data.content;
  if (data.type !== undefined) updateData.type = data.type;
  if (data.audience !== undefined) updateData.audience = data.audience;
  if (data.targetAudience !== undefined) updateData.targetAudience = data.targetAudience;
  if (data.attachmentUrl !== undefined) updateData.attachmentUrl = data.attachmentUrl;
  if (data.isPinned !== undefined || data.isImportant !== undefined) {
    updateData.isPinned = data.isPinned === "true" || data.isPinned === true || data.isImportant === "true" || data.isImportant === true;
  }
  if (data.classId !== undefined) updateData.classId = data.classId || null;
  if (data.dueDate !== undefined) updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;
  if (data.publishDate !== undefined) updateData.publishDate = data.publishDate ? new Date(data.publishDate) : undefined;
  if (data.expiryDate !== undefined) updateData.expiryDate = data.expiryDate ? new Date(data.expiryDate) : null;

  return prisma.notice.update({
    where: { id, tenantId },
    data: updateData,
  });
};

export const deleteNotice = async (id: string, tenantId: string) => {
  return prisma.notice.update({
    where: { id, tenantId },
    data: { isDeleted: true },
  });
};

// ============================================
// SMS SERVICE
// ============================================

export const sendBulkSms = async (data: any, tenantId: string) => {
  const { recipients, message, templateId } = data;
  assertNotDuplicateBlast(tenantId, "SMS", message, recipients.map((r: any) => r.phone));
  const results = [];

  for (const recipient of recipients) {
    try {
      const result = await sendSms(recipient.phone, message, templateId);
      results.push({ phone: recipient.phone, status: "sent", ...result });
    } catch (err: any) {
      results.push({ phone: recipient.phone, status: "failed", error: err.message });
    }
  }

  // Log communication
  await prisma.communicationLog.create({
    data: {
      tenantId,
      channel: "SMS",
      recipientCount: recipients.length,
      successCount: results.filter((r) => r.status === "sent").length,
      failedCount: results.filter((r) => r.status === "failed").length,
      message,
    },
  });

  return results;
};

// ============================================
// WHATSAPP SERVICE
// ============================================

export const sendBulkWhatsApp = async (data: any, tenantId: string) => {
  const { recipients, message, templateName, mediaUrl } = data;
  assertNotDuplicateBlast(tenantId, "WHATSAPP", message, recipients.map((r: any) => r.phone));
  const results = [];

  for (const recipient of recipients) {
    try {
      const result = await sendWhatsApp(recipient.phone, message, templateName, mediaUrl);
      results.push({ phone: recipient.phone, status: "sent", ...result });
    } catch (err: any) {
      results.push({ phone: recipient.phone, status: "failed", error: err.message });
    }
  }

  await prisma.communicationLog.create({
    data: {
      tenantId,
      channel: "WHATSAPP",
      recipientCount: recipients.length,
      successCount: results.filter((r) => r.status === "sent").length,
      failedCount: results.filter((r) => r.status === "failed").length,
      message,
    },
  });

  return results;
};

// ============================================
// EMAIL SERVICE
// ============================================

export const sendBulkEmail = async (data: any, tenantId: string) => {
  const { recipients, subject, body, isHtml, attachments } = data;
  assertNotDuplicateBlast(tenantId, "EMAIL", `${subject}|${body}`, recipients.map((r: any) => r.email));
  const results = [];

  for (const recipient of recipients) {
    try {
      const result = await sendEmail({
        to: recipient.email,
        subject,
        body,
        isHtml,
        attachments,
      });
      results.push({ email: recipient.email, status: "sent", ...result });
    } catch (err: any) {
      results.push({ email: recipient.email, status: "failed", error: err.message });
    }
  }

  await prisma.communicationLog.create({
    data: {
      tenantId,
      channel: "EMAIL",
      recipientCount: recipients.length,
      successCount: results.filter((r) => r.status === "sent").length,
      failedCount: results.filter((r) => r.status === "failed").length,
      message: subject,
    },
  });

  return results;
};

// ============================================
// COMMUNICATION LOGS
// ============================================

export const getCommunicationLogs = async (tenantId: string, filters?: {
  channel?: string;
  page?: number;
  limit?: number;
}) => {
  const page = filters?.page || 1;
  const limit = filters?.limit || 20;
  const skip = (page - 1) * limit;

  const where: any = { tenantId };
  if (filters?.channel) where.channel = filters.channel;

  const [logs, total] = await Promise.all([
    prisma.communicationLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.communicationLog.count({ where }),
  ]);

  return { logs, total, page, limit, totalPages: Math.ceil(total / limit) };
};
