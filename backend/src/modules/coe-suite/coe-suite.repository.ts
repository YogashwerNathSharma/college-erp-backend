import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). CoeBundleStudentMap reads here are
// restricted at the SERVICE layer (never exposed to evaluator-facing
// functions) — the repository itself is neutral, the access discipline
// lives in coe-suite.service.ts.

export const coeRepository = {
  createCenter: (tenantId: string, data: any) =>
    prisma.coeExamCenter.create({ data: { tenantId, name: data.name, code: data.code || null, location: data.location || null, capacity: data.capacity ? Number(data.capacity) : null } }),

  findCenters: (tenantId: string) => prisma.coeExamCenter.findMany({ where: { tenantId, isDeleted: false }, orderBy: { name: "asc" } }),

  createQuestionPaper: (tenantId: string, data: any) =>
    prisma.coeQuestionPaper.create({
      data: { tenantId, examSessionId: data.examSessionId, courseId: data.courseId, setterId: data.setterId, title: data.title, encryptedContent: data.encryptedContent },
    }),

  findQuestionPaperById: (tenantId: string, id: string) =>
    prisma.coeQuestionPaper.findFirst({ where: { id, tenantId, isDeleted: false } }),

  listQuestionPapersMeta: (tenantId: string, examSessionId?: string) =>
    // Deliberately selects NO `encryptedContent` for list views — only
    // a moderator opening ONE specific paper gets the ciphertext (and
    // only the service layer decrypts it).
    prisma.coeQuestionPaper.findMany({
      where: { tenantId, isDeleted: false, ...(examSessionId && { examSessionId }) },
      select: { id: true, examSessionId: true, courseId: true, title: true, status: true, setterId: true, moderatorId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),

  updateQuestionPaper: (id: string, data: any) => prisma.coeQuestionPaper.update({ where: { id }, data }),

  createBundle: (tenantId: string, data: any, bundleCode: string) =>
    prisma.coeExamPaperBundle.create({
      data: { tenantId, examSessionId: data.examSessionId, courseId: data.courseId, centerId: data.centerId || null, scriptCount: Number(data.scriptCount), bundleCode },
    }),

  findBundleById: (tenantId: string, id: string) => prisma.coeExamPaperBundle.findFirst({ where: { id, tenantId, isDeleted: false } }),

  findBundleByCode: (tenantId: string, bundleCode: string) => prisma.coeExamPaperBundle.findFirst({ where: { tenantId, bundleCode, isDeleted: false } }),

  // Evaluator-facing list — bundleCode only, NEVER joins studentMap.
  listBundlesForEvaluator: (tenantId: string, evaluatorId: string) =>
    prisma.coeExamPaperBundle.findMany({
      where: { tenantId, evaluatorId, isDeleted: false },
      select: { id: true, bundleCode: true, scriptCount: true, status: true, courseId: true },
      orderBy: { createdAt: "desc" },
    }),

  updateBundle: (id: string, data: any) => prisma.coeExamPaperBundle.update({ where: { id }, data }),

  createStudentMapEntries: (rows: any[]) => prisma.coeBundleStudentMap.createMany({ data: rows }),

  findStudentMapForBundle: (tenantId: string, bundleId: string) =>
    prisma.coeBundleStudentMap.findMany({ where: { tenantId, bundleId } }),

  findStudentMapEntry: (tenantId: string, bundleId: string, studentId: string) =>
    prisma.coeBundleStudentMap.findFirst({ where: { tenantId, bundleId, studentId } }),

  updateStudentMapEntry: (id: string, data: any) => prisma.coeBundleStudentMap.update({ where: { id }, data }),

  createDegree: (tenantId: string, studentId: string, programCode: string, degreeCode: string) =>
    prisma.coeDegree.create({ data: { tenantId, studentId, programCode, degreeCode } }),

  findDegreeByCode: (degreeCode: string) => prisma.coeDegree.findFirst({ where: { degreeCode, isDeleted: false } }),

  issueDegree: (id: string, convocationDate: Date | null) =>
    prisma.coeDegree.update({ where: { id }, data: { status: "ISSUED", issuedAt: new Date(), convocationDate } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) => prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),

  userBelongsToTenant: (tenantId: string, userId: string) => prisma.user.findFirst({ where: { id: userId, tenantId, isDeleted: false } }),
};
