// ══════════════════════════════════════════════════════════════════
// ENTERPRISE STUDENT MODULE — Status & Operations Service
// ══════════════════════════════════════════════════════════════════

import prisma from "../../utils/prisma";
import bcrypt from "bcrypt";
import { StudentStatus, StatusChangeInput, TransferInput, StudentLoginCredentials, AuditAction } from "./student.types";
import { VALID_STATUS_TRANSITIONS } from "./student.constants";

// ============================================
// CHANGE STUDENT STATUS
// ============================================
export const changeStatus = async (
  tenantId: string,
  studentId: string,
  input: StatusChangeInput,
  userId: string
): Promise<any> => {
  const { reason, effectiveDate } = input;
  const newStatus = (input.newStatus || input.status) as any;

  // Get current student
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    select: { id: true, status: true, firstName: true, lastName: true, admissionNo: true },
  });

  if (!student) throw new Error("Student not found");

  // Validate status transition
  const currentStatus = student.status;
  const allowedTransitions = VALID_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowedTransitions.includes(newStatus as string)) {
    throw new Error(
      `Invalid status transition: ${currentStatus} → ${newStatus}. ` +
      `Allowed transitions from "${currentStatus}": ${allowedTransitions.join(", ") || "none"}`
    );
  }

  // Update student status
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.student.update({
      where: { id: studentId, tenantId },
      data: {
        status: newStatus,
        statusChangedAt: effectiveDate ? new Date(effectiveDate) : new Date(),
        statusChangedBy: userId,
        statusReason: reason,
        updatedBy: userId,
      },
    });

    // Update enrollment status to match
    if (newStatus === "active") {
      await tx.enrollment.updateMany({
        where: { studentId, tenantId, isDeleted: false },
        data: { status: "active" },
      });
    } else if (["inactive", "suspended", "dropped", "transferred"].includes(newStatus as string)) {
      await tx.enrollment.updateMany({
        where: { studentId, tenantId, status: "active", isDeleted: false },
        data: { status: newStatus },
      });
    }

    // Log to timeline
    await tx.studentTimelineEntry.create({
      data: {
        studentId,
        tenantId,
        type: "status_change",
        title: `Status Changed: ${currentStatus} → ${newStatus}`,
        description: reason,
        createdBy: userId,
      },
    });

    // Log to student history
    await tx.studentHistory.create({
      data: {
        studentId,
        tenantId,
        action: "STATUS_CHANGE",
        details: JSON.stringify({
          fromStatus: currentStatus,
          toStatus: newStatus,
          reason,
          effectiveDate: effectiveDate || new Date().toISOString(),
        }),
        performedBy: userId,
      },
    });

    // Audit log
    await tx.auditLog.create({
      data: {
        tenantId,
        module: "STUDENT",
        action: "STATUS_CHANGE",
        entity: "Student",
        entityId: studentId,
        entityType: "Student",
        previousData: { status: currentStatus },
        newData: { status: newStatus, reason },
        performedBy: userId,
      },
    });

    return updated;
  });

  return result;
};

// ============================================
// TRANSFER STUDENT
// ============================================
export const transferStudent = async (
  tenantId: string,
  studentId: string,
  input: TransferInput,
  userId: string
): Promise<any> => {
  const { reason, destinationSchool, effectiveDate, generateTC, remarks, tcNumber } = input;

  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    include: {
      enrollments: {
        where: { status: "active", isDeleted: false },
        include: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          academicYear: { select: { name: true } },
        },
        take: 1,
      },
    },
  });

  if (!student) throw new Error("Student not found");
  if (student.status === "transferred") throw new Error("Student is already transferred");

  return prisma.$transaction(async (tx) => {
    // 1. Update status to transferred
    const updated = await tx.student.update({
      where: { id: studentId, tenantId },
      data: {
        status: "transferred",
        statusChangedAt: new Date(effectiveDate),
        statusChangedBy: userId,
        statusReason: reason,
        updatedBy: userId,
      },
    });

    // 2. Deactivate enrollments
    await tx.enrollment.updateMany({
      where: { studentId, tenantId, status: "active" },
      data: { status: "transferred" },
    });

    // 3. Generate TC if requested
    let tcRecord = null;
    if (generateTC) {
      const tcNo = tcNumber || `TC/${new Date().getFullYear()}/${Date.now().toString().slice(-6)}`;
      tcRecord = await tx.transferCertificate.create({
        data: {
          studentId,
          tenantId,
          tcNumber: tcNo,
          issueDate: new Date(effectiveDate),
          reason,
          destinationSchool,
          remarks: remarks || null,
          issuedBy: userId,
          lastClass: student.enrollments[0]?.class?.name || "N/A",
          lastSection: student.enrollments[0]?.section?.name || "",
        },
      });
    }

    // 4. Timeline entry
    await tx.studentTimelineEntry.create({
      data: {
        studentId,
        tenantId,
        type: "transfer",
        title: `Transferred to ${destinationSchool}`,
        description: `Reason: ${reason}. ${generateTC ? `TC No: ${tcRecord?.tcNumber}` : "No TC generated."}`,
        createdBy: userId,
      },
    });

    // 5. Student history
    await tx.studentHistory.create({
      data: {
        studentId,
        tenantId,
        action: "TRANSFER",
        details: JSON.stringify({
          destinationSchool,
          reason,
          effectiveDate,
          tcNumber: tcRecord?.tcNumber || null,
          lastClass: student.enrollments[0]?.class?.name,
        }),
        performedBy: userId,
      },
    });

    // 6. Audit log
    await tx.auditLog.create({
      data: {
        tenantId,
        module: "STUDENT",
        action: "TRANSFER",
        entity: "Student",
        entityId: studentId,
        entityType: "Student",
        previousData: { status: student.status },
        newData: { status: "transferred", destinationSchool, reason },
        performedBy: userId,
      },
    });

    return {
      student: updated,
      transferCertificate: tcRecord,
    };
  });
};

// ============================================
// GENERATE STUDENT LOGIN
// ============================================
export const generateLogin = async (
  tenantId: string,
  studentId: string,
  userId: string
): Promise<StudentLoginCredentials> => {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    select: { id: true, admissionNo: true, firstName: true, lastName: true, email: true },
  });

  if (!student) throw new Error("Student not found");

  // Check if credentials already exist
  const existing = await prisma.studentCredential.findFirst({
    where: { studentId, tenantId },
  });

  if (existing) {
    throw new Error("Login credentials already exist for this student. Use reset password instead.");
  }

  // Generate username as an email-style address: studentname+srno@tenantname.com
  // This makes the student's portal username match the login form's email
  // field directly (no separate "username vs email" confusion), and it is
  // what gets stored as the User.email for this student too.
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
  const tenantSlug = (tenant?.name || "school").toLowerCase().replace(/[^a-z0-9]/g, "") || "school";
  const namePart = student.firstName.toLowerCase().replace(/[^a-z0-9]/g, "") || "student";
  const srPart = (student.admissionNo || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const username = `${namePart}${srPart}@${tenantSlug}.com`;
  // IMPORTANT: this must NOT be purely derived from fixed student fields
  // (old formula was `${firstName}@${admissionNo}` — same every single time,
  // so "Regenerate" always produced the identical password even though the
  // bcrypt hash differed). Mix in a random/time component so every
  // generate/regenerate call actually produces a new password.
  const rawPassword = `${student.firstName.slice(0, 4)}@${Date.now().toString().slice(-6)}`;
  const passwordHash = await bcrypt.hash(rawPassword, 10);

  // Never take over a User that belongs to another school or is not a STUDENT account
  const existingUser = await prisma.user.findUnique({ where: { email: username }, select: { tenantId: true, role: true } });
  if (existingUser && (existingUser.tenantId !== tenantId || existingUser.role !== "STUDENT")) {
    throw new Error("This login username is already used by another account. Please contact support.");
  }

  // Create credential record
  await prisma.studentCredential.create({
    data: {
      studentId,
      tenantId,
      username,
      passwordHash,
      isActive: true,
    },
  });

  // Also create a User record for the student portal.
  // Use the SAME generated username as the login email so the normal
  // email-based login (loginService) matches it directly.
  // UPSERT (not create+catch-and-ignore): if a User with this exact email
  // already exists (e.g. from a prior attempt, since username/email/password
  // are deterministic from student data), we must UPDATE its password to
  // match the credential just created — silently swallowing a create
  // conflict here previously left a stale User row with an outdated
  // password, so the student's login never matched what the UI showed —
  // exactly why "Regenerate" kept failing to produce a working login.
  await prisma.user.upsert({
    where: { email: username },
    update: {
      password: passwordHash,
      passwordHash,
      role: "STUDENT",
      tenantId,
      isActive: true,
    },
    create: {
      name: `${student.firstName} ${student.lastName}`,
      email: username,
      password: passwordHash,
      passwordHash,
      role: "STUDENT",
      tenantId,
      isActive: true,
    },
  });

  // Timeline entry
  await prisma.studentTimelineEntry.create({
    data: {
      studentId,
      tenantId,
      type: "login_generated",
      title: "Login Credentials Generated",
      description: `Username: ${username}`,
      createdBy: userId,
    },
  });

  return {
    username,
    password: rawPassword,
    studentId,
    isNew: true,
  };
};

// ============================================
// RESET STUDENT PASSWORD
// ============================================
export const resetPassword = async (
  tenantId: string,
  studentId: string,
  userId: string
): Promise<StudentLoginCredentials> => {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    select: { id: true, admissionNo: true, firstName: true },
  });

  if (!student) throw new Error("Student not found");

  const credential = await prisma.studentCredential.findFirst({
    where: { studentId, tenantId },
  });

  if (!credential) {
    throw new Error("No login credentials found. Generate login first.");
  }

  // Generate new password
  const newPassword = `${student.firstName.slice(0, 3)}#${Date.now().toString().slice(-5)}`;
  const passwordHash = await bcrypt.hash(newPassword, 10);

  await prisma.studentCredential.update({
    where: { studentId, tenantId },
    data: { passwordHash, updatedAt: new Date() },
  });

  // Timeline entry
  await prisma.studentTimelineEntry.create({
    data: {
      studentId,
      tenantId,
      type: "password_reset",
      title: "Password Reset",
      description: "Student portal password was reset by admin",
      createdBy: userId,
    },
  });

  return {
    username: credential.username,
    password: newPassword,
    studentId,
    isNew: false,
  };
};

// ============================================
// REGENERATE STUDENT LOGIN (new username format)
// Deletes the old StudentCredential + User record (old "1284"-style
// username) and creates a fresh one using the current email-style
// username format from generateLogin (studentname+admissionNo@tenant.com).
// Use this for students whose login was created BEFORE the username
// format changed — resetPassword alone cannot change the username.
// ============================================
export const regenerateLogin = async (
  tenantId: string,
  studentId: string,
  userId: string
): Promise<StudentLoginCredentials> => {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    select: { id: true, admissionNo: true, firstName: true, lastName: true, email: true },
  });
  if (!student) throw new Error("Student not found");

  const existing = await prisma.studentCredential.findFirst({ where: { studentId, tenantId } });

  // Remove the old User record tied to the old username/email, if any,
  // so the new User.create() below doesn't hit a unique-email conflict.
  if (existing) {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
    const oldEmailCandidates = [
      existing.username,
      student.email,
      `${existing.username}@student.local`,
    ].filter(Boolean) as string[];

    for (const candidate of oldEmailCandidates) {
      await prisma.user.deleteMany({
        where: { tenantId, email: candidate.toLowerCase(), role: "STUDENT" },
      }).catch(() => {});
    }

    await prisma.studentCredential.delete({ where: { studentId, tenantId } });
  }

  // Re-create with the current format (same logic as generateLogin)
  const result = await generateLogin(tenantId, studentId, userId);

  await prisma.studentTimelineEntry.create({
    data: {
      studentId,
      tenantId,
      type: "login_regenerated",
      title: "Login Credentials Regenerated",
      description: `New username: ${result.username}`,
      createdBy: userId,
    },
  });

  return result;
};

// ============================================
// BULK STATUS CHANGE
// ============================================
export const bulkStatusChange = async (
  tenantId: string,
  studentIds: string[],
  newStatus: string,
  reason: string,
  userId: string
): Promise<{ success: number; failed: number; errors: Array<{ id: string; error: string }> }> => {
  let success = 0;
  let failed = 0;
  const errors: Array<{ id: string; error: string }> = [];

  for (const studentId of studentIds) {
    try {
      await changeStatus(tenantId, studentId, { status: newStatus as StudentStatus, reason }, userId);
      success++;
    } catch (error: any) {
      failed++;
      errors.push({ id: studentId, error: error.message });
    }
  }

  return { success, failed, errors };
};

// ============================================
// GET STATUS HISTORY
// ============================================
export const getStatusHistory = async (
  tenantId: string,
  studentId: string
): Promise<any[]> => {
  const history = await prisma.studentHistory.findMany({
    where: {
      studentId,
      tenantId,
      action: { in: ["STATUS_CHANGE", "TRANSFER", "ADMISSION", "PROMOTION"] },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return history.map((h) => {
    let details: any = {};
    try {
      details = JSON.parse(h.details || "{}");
    } catch {}

    return {
      id: h.id,
      action: h.action,
      details,
      performedBy: h.performedBy,
      createdAt: h.createdAt,
    };
  });
};

// ============================================
// GET AUDIT LOG (full change trail)
// ============================================
export const getAuditLog = async (
  tenantId: string,
  studentId: string,
  page: number = 1,
  limit: number = 20
): Promise<any> => {
  const where = {
    tenantId,
    entityId: studentId,
    entityType: "Student",
  };

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    data: logs,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
};

// Named export aliases for backward compatibility
export { changeStatus as changeStudentStatus };
export { generateLogin as generateStudentLogin };
export { resetPassword as resetStudentPassword };
export { regenerateLogin as regenerateStudentLogin };
