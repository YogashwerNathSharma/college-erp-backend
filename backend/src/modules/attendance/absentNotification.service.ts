import prisma from "../../config/prisma";
import { sendWhatsApp } from "../communication/helpers/whatsapp.helper";
import { sendSms } from "../communication/helpers/sms.helper";

//////////////////////////////////////////////////////
// Absent-parent auto notification
//
// Fired (fire-and-forget) right after a teacher submits/updates attendance.
// For every student marked ABSENT, sends ONE bilingual (Hindi + English)
// message to the parent's phone, signed with the tenant (school) name.
//
// Channel order: WhatsApp first (via the existing WhatsApp Business Cloud API
// helper), falling back to plain SMS if WhatsApp is not configured or the
// send fails. Both helpers already exist in the communication module and
// read their provider credentials from env vars (WHATSAPP_API_TOKEN /
// WHATSAPP_PHONE_NUMBER_ID, SMS_API_KEY) \u2014 if those are not set on the
// server, sends will fail and are logged, but attendance marking itself is
// never blocked or failed by a notification error.
//////////////////////////////////////////////////////

interface AbsentNotifyInput {
  tenantId: string;
  academicYearId?: string;
  classId: string;
  sectionId: string;
  date: Date;
  studentIds: string[];
}

const buildMessage = (studentName: string, classLabel: string, dateLabel: string, tenantName: string): string => {
  const hindi = `\u0938\u0942\u091a\u0928\u093e: \u0906\u091c (${dateLabel}) ${studentName}${classLabel ? ` (${classLabel})` : ""} \u0938\u094d\u0915\u0942\u0932 \u0938\u0947 \u0905\u0928\u0941\u092a\u0938\u094d\u0925\u093f\u0924 \u0939\u0948\u0902\u0964 \u0915\u0943\u092a\u092f\u093e \u0905\u092a\u0928\u0947 \u092c\u091a\u094d\u091a\u0947 \u0915\u094b \u0915\u0932 \u0938\u094d\u0915\u0942\u0932 \u0938\u092e\u092f \u092a\u0930 \u092d\u0947\u091c\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0924\u0948\u092f\u093e\u0930 \u0915\u0930\u0947\u0902\u0964`;
  const english = `Notice: Your child ${studentName}${classLabel ? ` (${classLabel})` : ""} was absent from school today (${dateLabel}). Please prepare your child to attend school on time tomorrow.`;
  return `${hindi}\n\n${english}\n\n- ${tenantName}`;
};

// Fire this WITHOUT awaiting from the caller. It never throws.
export const notifyAbsentParents = async (input: AbsentNotifyInput): Promise<void> => {
  const { tenantId, academicYearId, classId, sectionId, date, studentIds } = input;
  if (!studentIds.length) return;

  try {
    const [tenant, cls, section, students] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
      prisma.class.findUnique({ where: { id: classId, tenantId }, select: { name: true } }),
      prisma.section.findUnique({ where: { id: sectionId, tenantId }, select: { name: true } }),
      prisma.student.findMany({
        where: { id: { in: studentIds }, tenantId, isDeleted: false },
        select: { id: true, firstName: true, lastName: true, fatherPhone: true, motherPhone: true, guardianPhone: true },
      }),
    ]);

    const tenantName = tenant?.name || "School";
    const classLabel = [cls?.name, section?.name].filter(Boolean).join(" - ");
    const dateLabel = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

    await Promise.all(
      students.map(async (s) => {
        const phone = s.fatherPhone || s.guardianPhone || s.motherPhone;
        if (!phone) return;

        const name = `${s.firstName} ${s.lastName || ""}`.trim();
        const message = buildMessage(name, classLabel, dateLabel, tenantName);

        let channel = "WHATSAPP";
        let status = "sent";
        let errorMsg: string | undefined;

        try {
          await sendWhatsApp(phone, message);
        } catch (whatsappErr: any) {
          // Fall back to SMS when WhatsApp is not configured or fails
          channel = "SMS";
          try {
            await sendSms(phone, message);
          } catch (smsErr: any) {
            status = "failed";
            errorMsg = smsErr?.message || whatsappErr?.message;
          }
        }

        await prisma.communicationLog
          .create({
            data: {
              tenantId,
              studentId: s.id,
              channel,
              type: "ABSENT_ALERT",
              message,
              sentTo: phone,
              sentToName: name,
              status,
              sentAt: new Date(),
              ...(errorMsg ? { failedReason: errorMsg } : {}),
            },
          })
          .catch(() => {});
      })
    );
  } catch (err) {
    // Never let a notification failure affect the attendance flow.
    console.error("notifyAbsentParents error:", err);
  }
};
