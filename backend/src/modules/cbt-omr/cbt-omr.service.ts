import { cbtRepository } from "./cbt-omr.repository";
import { resolveStudentIdFromUser } from "../../utils/resolveStudentFromUser";

// Implementation Blueprint v1.0 §6 standard — scoring rules, negative
// marking, AIR/percentile and weak-topic heatmap all live here.

const VALID_MODES = ["CBT_ONLINE", "OMR_OFFLINE"];
const VALID_DIFFICULTY = ["EASY", "MEDIUM", "HARD"];
const VALID_QTYPES = ["MCQ_SINGLE", "MCQ_MULTI", "NUMERICAL"];

export const createExamService = async (data: any, tenantId: string) => {
  if (!data.title || !data.mode || !data.durationMin || data.totalMarks === undefined) {
    throw new Error("title, mode, durationMin and totalMarks are required");
  }
  if (!VALID_MODES.includes(data.mode)) throw new Error(`mode must be one of: ${VALID_MODES.join(", ")}`);
  return cbtRepository.createExam(tenantId, data);
};

export const getExamsService = (tenantId: string) => cbtRepository.findExams(tenantId);

export const createQuestionService = async (data: any, tenantId: string) => {
  if (!data.subject || !data.chapter || !data.stemLatex || !data.correctAnswer) {
    throw new Error("subject, chapter, stemLatex and correctAnswer are required");
  }
  if (data.difficulty && !VALID_DIFFICULTY.includes(data.difficulty)) throw new Error(`difficulty must be one of: ${VALID_DIFFICULTY.join(", ")}`);
  if (data.questionType && !VALID_QTYPES.includes(data.questionType)) throw new Error(`questionType must be one of: ${VALID_QTYPES.join(", ")}`);
  return cbtRepository.createQuestion(tenantId, { ...data, difficulty: data.difficulty || "MEDIUM", questionType: data.questionType || "MCQ_SINGLE" });
};

export const getQuestionsService = (tenantId: string, filters: any) => cbtRepository.findQuestions(tenantId, filters);

export const addQuestionToExamService = async (examId: string, data: any, tenantId: string) => {
  const exam = await cbtRepository.findExamById(tenantId, examId);
  if (!exam) throw new Error("Exam not found");
  const question = await cbtRepository.findQuestionById(tenantId, data.questionId);
  if (!question) throw new Error("Question not found for this tenant");
  return cbtRepository.linkQuestionToExam(tenantId, examId, data.questionId, data.sortOrder || 0);
};

export const startAttemptService = async (examId: string, studentId: string, tenantId: string) => {
  const exam = await cbtRepository.findExamById(tenantId, examId);
  if (!exam) throw new Error("Exam not found");
  if (exam.mode !== "CBT_ONLINE") throw new Error("Only CBT_ONLINE exams support in-app attempts");
  const student = await cbtRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  const existing = await cbtRepository.findAttempt(tenantId, examId, studentId);
  if (existing) {
    if (existing.status === "SUBMITTED") throw new Error("This student has already submitted this exam");
    return existing; // resume an in-progress attempt
  }
  return cbtRepository.createAttempt(tenantId, examId, studentId);
};

// Student-facing "take exam" screen: the exam's own questions, WITHOUT
// correctAnswer — that field must never reach a student's browser.
export const getExamForTakingService = async (examId: string, tenantId: string) => {
  const exam = await cbtRepository.findExamById(tenantId, examId);
  if (!exam) throw new Error("Exam not found");
  if (exam.mode !== "CBT_ONLINE") throw new Error("Only CBT_ONLINE exams can be taken in-app");
  const examQuestions = await cbtRepository.findExamQuestionsForTaking(tenantId, examId);
  return {
    exam: { id: exam.id, title: exam.title, durationMin: exam.durationMin, totalMarks: exam.totalMarks, negativeMarks: exam.negativeMarks },
    questions: examQuestions.map((eq) => ({
      id: eq.question.id,
      sortOrder: eq.sortOrder,
      subject: eq.question.subject,
      chapter: eq.question.chapter,
      questionType: eq.question.questionType,
      stemLatex: eq.question.stemLatex,
      optionsJson: eq.question.optionsJson,
      marks: eq.question.marks,
      negMarks: eq.question.negMarks,
    })),
  };
};

// Resolves the logged-in STUDENT's own studentId (never trusts a
// client-supplied studentId for self-service start/submit) and starts
// (or resumes) their attempt.
export const startMyAttemptService = async (examId: string, userId: string, tenantId: string) => {
  const studentId = await resolveStudentIdFromUser(userId, tenantId);
  if (!studentId) throw new Error("No student record found for your account");
  return startAttemptService(examId, studentId, tenantId);
};

// Submits and auto-scores every answer: correct -> +question.marks,
// wrong -> -question.negMarks (or -exam.negativeMarks if the question
// doesn't override it), unattempted -> 0.
export const submitAttemptService = async (attemptId: string, answers: { questionId: string; selectedAnswer: string }[], tenantId: string) => {
  const attempt = await cbtRepository.findAttemptById(tenantId, attemptId);
  if (!attempt) throw new Error("Attempt not found");
  if (attempt.status === "SUBMITTED") throw new Error("This attempt was already submitted");
  const exam = await cbtRepository.findExamById(tenantId, attempt.examId);
  if (!exam) throw new Error("Exam not found");
  const examQuestions = await cbtRepository.findExamQuestions(tenantId, attempt.examId);

  let totalScore = 0, correctCount = 0, wrongCount = 0;
  const answeredIds = new Set<string>();

  for (const ans of answers || []) {
    const eq = examQuestions.find((e) => e.questionId === ans.questionId);
    if (!eq) continue; // question not part of this exam — ignore silently
    const q = eq.question;
    answeredIds.add(ans.questionId);
    const isCorrect = String(ans.selectedAnswer).trim() === String(q.correctAnswer).trim();
    const marksAwarded = isCorrect ? q.marks : -(q.negMarks ?? exam.negativeMarks ?? 0);
    totalScore += marksAwarded;
    if (isCorrect) correctCount++; else wrongCount++;
    await cbtRepository.saveAnswer(tenantId, attemptId, ans.questionId, ans.selectedAnswer, isCorrect, marksAwarded);
  }

  const unattemptedCount = examQuestions.filter((eq) => !answeredIds.has(eq.questionId)).length;

  return cbtRepository.submitAttempt(attemptId, {
    status: "SUBMITTED",
    submittedAt: new Date(),
    totalScore,
    correctCount,
    wrongCount,
    unattemptedCount,
  });
};

// Student-facing submit: resolves the caller's OWN studentId and verifies
// the attempt actually belongs to them before scoring — a student must
// never be able to submit (or by extension, read the score of) another
// student's attempt just by guessing/enumerating an attemptId.
export const submitMyAttemptService = async (
  attemptId: string,
  answers: { questionId: string; selectedAnswer: string }[],
  userId: string,
  tenantId: string
) => {
  const studentId = await resolveStudentIdFromUser(userId, tenantId);
  if (!studentId) throw new Error("No student record found for your account");
  const attempt = await cbtRepository.findAttemptById(tenantId, attemptId);
  if (!attempt) throw new Error("Attempt not found");
  if (attempt.studentId !== studentId) throw new Error("This attempt does not belong to you");
  return submitAttemptService(attemptId, answers, tenantId);
};

export const recordOmrResultService = async (
  data: { examId: string; studentId: string; rollNumber?: string; scannedAnswers: Record<string, string> },
  tenantId: string
) => {
  const { examId, studentId, scannedAnswers } = data;
  if (!examId || !studentId || !scannedAnswers) throw new Error("examId, studentId and scannedAnswers are required");
  const exam = await cbtRepository.findExamById(tenantId, examId);
  if (!exam) throw new Error("Exam not found");
  if (exam.mode !== "OMR_OFFLINE") throw new Error("Only OMR_OFFLINE exams accept scanned answer sheets");
  const student = await cbtRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  const examQuestions = await cbtRepository.findExamQuestions(tenantId, examId);
  let totalScore = 0, correctCount = 0, wrongCount = 0;
  for (const eq of examQuestions) {
    const selected = scannedAnswers[eq.questionId];
    if (selected === undefined || selected === null || selected === "") continue;
    const isCorrect = String(selected).trim() === String(eq.question.correctAnswer).trim();
    totalScore += isCorrect ? eq.question.marks : -(eq.question.negMarks ?? exam.negativeMarks ?? 0);
    if (isCorrect) correctCount++; else wrongCount++;
  }

  return cbtRepository.createOmrResult(tenantId, examId, studentId, data.rollNumber || null, scannedAnswers, totalScore, correctCount, wrongCount);
};

// AIR/percentile + weak-topic heatmap, combining both CBT_ONLINE
// (CbtAttempt) and OMR_OFFLINE (OmrScanResult) results for the exam.
export const getExamAnalyticsService = async (examId: string, tenantId: string) => {
  const exam = await cbtRepository.findExamById(tenantId, examId);
  if (!exam) throw new Error("Exam not found");

  const [attempts, omrResults] = await Promise.all([
    cbtRepository.findAllAttemptsForExam(tenantId, examId),
    cbtRepository.findOmrResultsForExam(tenantId, examId),
  ]);

  const allScores = [
    ...attempts.map((a) => ({ studentId: a.studentId, score: a.totalScore ?? 0 })),
    ...omrResults.map((r) => ({ studentId: r.studentId, score: r.totalScore ?? 0 })),
  ].sort((a, b) => b.score - a.score);

  const ranked = allScores.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    percentile: allScores.length > 1 ? Math.round(((allScores.length - idx - 1) / (allScores.length - 1)) * 10000) / 100 : 100,
  }));

  const avgScore = allScores.length ? allScores.reduce((s, r) => s + r.score, 0) / allScores.length : 0;

  // Weak-topic heatmap from CBT_ONLINE answers only (chapter/topic-wise accuracy).
  const heatmap: Record<string, { attempted: number; correct: number }> = {};
  for (const attempt of attempts) {
    const answers = await cbtRepository.findAnswersForAttempt(tenantId, attempt.id);
    for (const ans of answers) {
      const key = `${ans.question.subject} / ${ans.question.chapter}`;
      if (!heatmap[key]) heatmap[key] = { attempted: 0, correct: 0 };
      heatmap[key].attempted += 1;
      if (ans.isCorrect) heatmap[key].correct += 1;
    }
  }
  const weakTopics = Object.entries(heatmap)
    .map(([topic, v]) => ({ topic, attempted: v.attempted, accuracyPct: v.attempted ? Math.round((v.correct / v.attempted) * 10000) / 100 : 0 }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct);

  return { examTitle: exam.title, totalCandidates: allScores.length, avgScore: Math.round(avgScore * 100) / 100, ranked, weakTopics };
};
