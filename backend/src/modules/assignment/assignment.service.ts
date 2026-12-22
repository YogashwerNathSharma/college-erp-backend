import prisma from "../../utils/prisma";

// ============================================
// ASSIGNMENT / HOMEWORK SERVICE — real tracked module
// (replaces the Notice-based hack: no submissions/grading were possible before)
// Every query is tenantId-scoped first (C1 lesson from the Dec 2026 audits).
// ============================================

export const createAssignment = async (tenantId: string, teacherId: string, data: any) => {
  const { title, description, attachmentUrl, dueDate, classId, sectionId, subjectId, academicYearId } = data;

  if (!title || !classId || !academicYearId) {
    throw new Error("Required fields missing: title, classId, academicYearId");
  }

  const cls = await prisma.class.findFirst({ where: { id: classId, tenantId } });
  if (!cls) throw new Error("Class not found");

  if (sectionId) {
    const section = await prisma.section.findFirst({ where: { id: sectionId, tenantId, classId } });
    if (!section) throw new Error("Section not found for this class");
  }
  if (subjectId) {
    const subject = await prisma.subject.findFirst({ where: { id: subjectId, tenantId, classId } });
    if (!subject) throw new Error("Subject not found for this class");
  }

  const assignment = await prisma.assignment.create({
    data: {
      tenantId,
      title,
      description: description || undefined,
      attachmentUrl: attachmentUrl || undefined,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      classId,
      sectionId: sectionId || undefined,
      subjectId: subjectId || undefined,
      academicYearId,
      teacherId,
    },
  });

  // Pre-create a PENDING submission row per enrolled student so "who hasn't
  // submitted yet" is a simple query, not a diff against the enrollment list.
  const enrollments = await prisma.enrollment.findMany({
    where: {
      tenantId,
      classId,
      academicYearId,
      status: "active",
      ...(sectionId ? { sectionId } : {}),
    },
    select: { studentId: true },
  });

  if (enrollments.length > 0) {
    await prisma.assignmentSubmission.createMany({
      data: enrollments.map((e) => ({
        tenantId,
        assignmentId: assignment.id,
        studentId: e.studentId,
        status: "PENDING" as const,
      })),
    });
  }

  return assignment;
};

export const listAssignments = async (
  tenantId: string,
  filters: { classId?: string; sectionId?: string; subjectId?: string; teacherId?: string; academicYearId?: string } = {}
) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters.classId) where.classId = filters.classId;
  if (filters.sectionId) where.sectionId = filters.sectionId;
  if (filters.subjectId) where.subjectId = filters.subjectId;
  if (filters.teacherId) where.teacherId = filters.teacherId;
  if (filters.academicYearId) where.academicYearId = filters.academicYearId;

  const assignments = await prisma.assignment.findMany({
    where,
    include: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      subject: { select: { name: true } },
      _count: { select: { submissions: true } },
    },
    orderBy: { dueDate: "desc" },
    take: 200,
  });

  // Submitted-count per assignment (PENDING rows are "not yet submitted")
  const ids = assignments.map((a) => a.id);
  const submittedCounts = ids.length
    ? await prisma.assignmentSubmission.groupBy({
        by: ["assignmentId", "status"],
        where: { tenantId, assignmentId: { in: ids } },
        _count: { _all: true },
      })
    : [];
  const submittedMap = new Map<string, number>();
  for (const row of submittedCounts) {
    if (row.status !== "PENDING") {
      submittedMap.set(row.assignmentId, (submittedMap.get(row.assignmentId) || 0) + row._count._all);
    }
  }

  return assignments.map((a) => ({
    ...a,
    totalStudents: a._count.submissions,
    submittedCount: submittedMap.get(a.id) || 0,
  }));
};

export const getAssignmentById = async (tenantId: string, id: string) => {
  const assignment = await prisma.assignment.findFirst({
    where: { id, tenantId, isDeleted: false },
    include: {
      class: { select: { name: true } },
      section: { select: { name: true } },
      subject: { select: { name: true } },
      submissions: {
        include: { student: { select: { firstName: true, lastName: true, admissionNo: true, rollNumber: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!assignment) throw new Error("Assignment not found");
  return assignment;
};

export const updateAssignment = async (tenantId: string, id: string, data: any) => {
  const existing = await prisma.assignment.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Assignment not found");

  const allowed = ["title", "description", "attachmentUrl", "dueDate"];
  const clean: any = {};
  for (const k of allowed) if (data[k] !== undefined) clean[k] = data[k];
  if (clean.dueDate) clean.dueDate = new Date(clean.dueDate);

  return prisma.assignment.update({ where: { id: existing.id }, data: clean });
};

export const deleteAssignment = async (tenantId: string, id: string) => {
  const existing = await prisma.assignment.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Assignment not found");
  return prisma.assignment.update({ where: { id: existing.id }, data: { isDeleted: true, deletedAt: new Date() } });
};

// ---- Student-side: list my assignments / submit ----

export const listAssignmentsForStudent = async (tenantId: string, studentId: string) => {
  const rows = await prisma.assignmentSubmission.findMany({
    where: { tenantId, studentId },
    include: {
      assignment: {
        select: { id: true, title: true, description: true, attachmentUrl: true, dueDate: true, isDeleted: true, subject: { select: { name: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return rows.filter((r) => r.assignment && !r.assignment.isDeleted);
};

export const submitAssignment = async (
  tenantId: string,
  assignmentId: string,
  studentId: string,
  data: { submissionText?: string; attachmentUrl?: string }
) => {
  const submission = await prisma.assignmentSubmission.findFirst({ where: { tenantId, assignmentId, studentId } });
  if (!submission) throw new Error("Submission slot not found — this student is not enrolled for this assignment's class/section");
  if (!data.submissionText && !data.attachmentUrl) throw new Error("Provide submissionText or attachmentUrl");

  const assignment = await prisma.assignment.findFirst({ where: { id: assignmentId, tenantId } });
  const isLate = !!assignment?.dueDate && new Date() > assignment.dueDate;

  return prisma.assignmentSubmission.update({
    where: { id: submission.id },
    data: {
      submissionText: data.submissionText || undefined,
      attachmentUrl: data.attachmentUrl || undefined,
      status: isLate ? "LATE" : "SUBMITTED",
      submittedAt: new Date(),
    },
  });
};

// ---- Teacher-side: grade a submission ----

export const gradeSubmission = async (
  tenantId: string,
  submissionId: string,
  gradedBy: string | undefined,
  data: { grade?: string; feedback?: string }
) => {
  const submission = await prisma.assignmentSubmission.findFirst({ where: { id: submissionId, tenantId } });
  if (!submission) throw new Error("Submission not found");
  if (submission.status === "PENDING") throw new Error("Cannot grade — student has not submitted yet");

  return prisma.assignmentSubmission.update({
    where: { id: submission.id },
    data: {
      grade: data.grade ?? submission.grade,
      feedback: data.feedback ?? submission.feedback,
      status: "GRADED",
      gradedBy,
      gradedAt: new Date(),
    },
  });
};
