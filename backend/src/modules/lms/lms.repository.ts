import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). Every function takes tenantId explicitly.

export const lmsRepository = {
  createCourse: (tenantId: string, data: any) =>
    prisma.lmsCourse.create({
      data: { tenantId, title: data.title, batchIds: data.batchIds || [], accessMode: data.accessMode || "HYBRID", isPublished: !!data.isPublished },
    }),

  findCourses: (tenantId: string) =>
    prisma.lmsCourse.findMany({ where: { tenantId, isDeleted: false }, include: { lectures: { where: { isDeleted: false }, orderBy: { sortOrder: "asc" } } }, orderBy: { createdAt: "desc" } }),

  findCourseById: (tenantId: string, id: string) =>
    prisma.lmsCourse.findFirst({ where: { id, tenantId, isDeleted: false } }),

  createLecture: (tenantId: string, courseId: string, data: any) =>
    prisma.lmsLecture.create({
      data: {
        tenantId, courseId, title: data.title, type: data.type,
        mediaUrl: data.mediaUrl || null,
        durationSec: data.durationSec !== undefined ? Number(data.durationSec) : null,
        scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
        drmEnabled: data.drmEnabled !== undefined ? !!data.drmEnabled : true,
        sortOrder: data.sortOrder !== undefined ? Number(data.sortOrder) : 0,
      },
    }),

  findLectureById: (tenantId: string, id: string) =>
    prisma.lmsLecture.findFirst({ where: { id, tenantId, isDeleted: false } }),

  upsertProgress: (tenantId: string, lectureId: string, studentId: string, watchedSec: number, completed: boolean) =>
    prisma.lmsWatchProgress.upsert({
      where: { tenantId_lectureId_studentId: { tenantId, lectureId, studentId } },
      update: { watchedSec, completed },
      create: { tenantId, lectureId, studentId, watchedSec, completed },
    }),

  createDoubt: (tenantId: string, lectureId: string, studentId: string, question: string) =>
    prisma.lmsDoubt.create({ data: { tenantId, lectureId, studentId, question, status: "OPEN" } }),

  findDoubts: (tenantId: string, lectureId?: string, status?: string) => {
    const where: any = { tenantId, isDeleted: false };
    if (lectureId) where.lectureId = lectureId;
    if (status) where.status = status;
    return prisma.lmsDoubt.findMany({ where, orderBy: { createdAt: "desc" } });
  },

  findDoubtById: (tenantId: string, id: string) =>
    prisma.lmsDoubt.findFirst({ where: { id, tenantId, isDeleted: false } }),

  answerDoubt: (id: string, answer: string, answeredBy: string) =>
    prisma.lmsDoubt.update({ where: { id }, data: { answer, answeredBy, status: "ANSWERED" } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
