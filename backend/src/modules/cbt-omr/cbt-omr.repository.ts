import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const cbtRepository = {
  createExam: (tenantId: string, data: any) =>
    prisma.cbtExam.create({
      data: {
        tenantId, title: data.title, mode: data.mode, batchIds: data.batchIds || [],
        durationMin: Number(data.durationMin), totalMarks: Number(data.totalMarks),
        negativeMarks: data.negativeMarks !== undefined ? Number(data.negativeMarks) : 0,
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        isPublished: !!data.isPublished,
      },
    }),

  findExams: (tenantId: string) =>
    prisma.cbtExam.findMany({ where: { tenantId, isDeleted: false }, orderBy: { createdAt: "desc" } }),

  findExamById: (tenantId: string, id: string) =>
    prisma.cbtExam.findFirst({ where: { id, tenantId, isDeleted: false } }),

  createQuestion: (tenantId: string, data: any) =>
    prisma.questionBankItem.create({
      data: {
        tenantId, subject: data.subject, chapter: data.chapter, topic: data.topic || null,
        difficulty: data.difficulty, questionType: data.questionType, stemLatex: data.stemLatex,
        optionsJson: data.optionsJson || null, correctAnswer: data.correctAnswer,
        marks: data.marks !== undefined ? Number(data.marks) : 4,
        negMarks: data.negMarks !== undefined ? Number(data.negMarks) : 1,
      },
    }),

  findQuestions: (tenantId: string, filters: { subject?: string; chapter?: string; difficulty?: string } = {}) => {
    const where: any = { tenantId, isDeleted: false };
    if (filters.subject) where.subject = filters.subject;
    if (filters.chapter) where.chapter = filters.chapter;
    if (filters.difficulty) where.difficulty = filters.difficulty;
    return prisma.questionBankItem.findMany({ where, orderBy: { createdAt: "desc" } });
  },

  findQuestionById: (tenantId: string, id: string) =>
    prisma.questionBankItem.findFirst({ where: { id, tenantId, isDeleted: false } }),

  linkQuestionToExam: (tenantId: string, examId: string, questionId: string, sortOrder: number) =>
    prisma.cbtExamQuestion.create({ data: { tenantId, examId, questionId, sortOrder } }),

  findExamQuestions: (tenantId: string, examId: string) =>
    prisma.cbtExamQuestion.findMany({ where: { tenantId, examId }, include: { question: true }, orderBy: { sortOrder: "asc" } }),

  findAttempt: (tenantId: string, examId: string, studentId: string) =>
    prisma.cbtAttempt.findFirst({ where: { tenantId, examId, studentId } }),

  createAttempt: (tenantId: string, examId: string, studentId: string) =>
    prisma.cbtAttempt.create({ data: { tenantId, examId, studentId } }),

  findAttemptById: (tenantId: string, id: string) =>
    prisma.cbtAttempt.findFirst({ where: { id, tenantId } }),

  saveAnswer: (tenantId: string, attemptId: string, questionId: string, selectedAnswer: string | null, isCorrect: boolean | null, marksAwarded: number) =>
    prisma.cbtAnswer.upsert({
      where: { tenantId_attemptId_questionId: { tenantId, attemptId, questionId } },
      update: { selectedAnswer, isCorrect, marksAwarded },
      create: { tenantId, attemptId, questionId, selectedAnswer, isCorrect, marksAwarded },
    }),

  submitAttempt: (id: string, data: any) => prisma.cbtAttempt.update({ where: { id }, data }),

  findAllAttemptsForExam: (tenantId: string, examId: string) =>
    prisma.cbtAttempt.findMany({ where: { tenantId, examId, status: "SUBMITTED" }, orderBy: { totalScore: "desc" } }),

  findAnswersForAttempt: (tenantId: string, attemptId: string) =>
    prisma.cbtAnswer.findMany({ where: { tenantId, attemptId }, include: { question: true } }),

  createOmrResult: (tenantId: string, examId: string, studentId: string, rollNumber: string | null, scannedAnswers: any, totalScore: number, correctCount: number, wrongCount: number) =>
    prisma.omrScanResult.upsert({
      where: { tenantId_examId_studentId: { tenantId, examId, studentId } },
      update: { rollNumber, scannedAnswers, totalScore, correctCount, wrongCount, scannedAt: new Date() },
      create: { tenantId, examId, studentId, rollNumber, scannedAnswers, totalScore, correctCount, wrongCount },
    }),

  findOmrResultsForExam: (tenantId: string, examId: string) =>
    prisma.omrScanResult.findMany({ where: { tenantId, examId }, orderBy: { totalScore: "desc" } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),

  // For the student-facing "take exam" screen — same question list as
  // findExamQuestions, but the service layer strips correctAnswer before
  // this ever reaches the student's browser.
  findExamQuestionsForTaking: (tenantId: string, examId: string) =>
    prisma.cbtExamQuestion.findMany({ where: { tenantId, examId }, include: { question: true }, orderBy: { sortOrder: "asc" } }),
};
