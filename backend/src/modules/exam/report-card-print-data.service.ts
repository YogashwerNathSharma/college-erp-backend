// report-card-print-data.service.ts
// Data for the printed report card's Life Skills and Health blocks.
// Skill names and order come from the exam's template (admin set), values from
// the saved per-student entries. Scoped by tenant + academic year.

import prisma from "../../utils/prisma";

// Class Teacher Evaluation's two term columns must be the SA (half-yearly/
// annual) terms specifically, from the Exam Term Master (Masters > Exam
// Term Master) — NOT hard-coded "TERM - 1st"/"TERM - 2nd" text, and never
// FA terms regardless of which starts earlier in the year. Shared by: the
// printed report card, the single-student Class Teacher Evaluation screen,
// and the whole-class bulk Life Skills entry screen — all three must show
// the identical pair of names.
export const resolveReportCardTermNames = async (tenantId: string, academicYearId: string) => {
  const isSaTermName = (name?: string | null): boolean => /^SA\s*-?\s*\d+/i.test((name || "").trim());
  const allExamTerms = await prisma.examTerm.findMany({
    where: { tenantId, academicYearId, isActive: true },
    orderBy: { startDate: "asc" },
  });
  const saExamTerms = allExamTerms.filter((t) => isSaTermName(t.name));
  // Falls back to the first two terms of any kind only when the admin
  // hasn't set up any SA-named terms yet, so older tenants keep working
  // instead of showing a blank column.
  const examTerms = (saExamTerms.length ? saExamTerms : allExamTerms).slice(0, 2);
  // Class Teacher Evaluation label: SA-1 => "Term-1", SA-2 => "Term-2".
  // Applied here once so the single report card, bulk report card, teacher
  // Class Teacher Evaluation screen and bulk Life Skills entry all match.
  const toTermLabel = (name: string | undefined, fallbackNo: number): string => {
    const raw = (name || "").trim();
    const m = raw.match(/^SA\s*-?\s*(\d+)/i);
    if (m) return `Term-${m[1]}`;
    return raw || `Term-${fallbackNo}`;
  };
  return {
    term1: toTermLabel(examTerms[0]?.name, 1),
    term2: toTermLabel(examTerms[1]?.name, 2),
  };
};

export const getReportCardPrintExtrasService = async (
  studentId: string,
  examId: string,
  academicYearId: string,
  tenantId: string
) => {
  // Template skills for this exam (admin-set order). Fall back to all active
  // skills of the exam's class+session if no template exists.
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  const template = await prisma.reportCardTemplate.findFirst({
    where: { tenantId, examId },
    include: { skills: { orderBy: { sortOrder: "asc" } } },
  });

  let skillNames: string[] = [];
  if (template?.skills?.length) {
    const masters = await prisma.reportCardSkillMaster.findMany({
      where: { tenantId, id: { in: template.skills.map((s) => s.skillId) } },
    });
    const byId = new Map(masters.map((m) => [m.id, m.name]));
    skillNames = template.skills.map((s) => byId.get(s.skillId)).filter(Boolean) as string[];
  } else if (exam) {
    const masters = await prisma.reportCardSkillMaster.findMany({
      where: {
        tenantId,
        academicYearId: exam.academicYearId,
        classId: exam.classId,
        isActive: true,
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    skillNames = masters.map((m) => m.name);
  }

  const saved = await prisma.reportCardLifeSkill.findMany({
    where: { tenantId, studentId, academicYearId },
  });
  const valueBySkill = new Map<string, (typeof saved)[number]>(saved.map((v) => [v.skillName, v] as [string, (typeof saved)[number]]));

  const lifeSkills = skillNames.map((name) => ({
    skillName: name,
    term1Value: valueBySkill.get(name)?.term1Value || "",
    term2Value: valueBySkill.get(name)?.term2Value || "",
  }));

  const health = await prisma.reportCardHealth.findFirst({
    where: { tenantId, studentId, academicYearId },
  });

  // School Reopen is admin-set ONCE per class per academic year (not per
  // student, not teacher-editable) — always read it from the master, never
  // from the per-student ReportCardHealth row.
  const schoolReopenMaster = exam
    ? await prisma.schoolReopenMaster.findFirst({
        where: { tenantId, academicYearId: exam.academicYearId, classId: exam.classId, isActive: true },
      })
    : null;

  const termNames = await resolveReportCardTermNames(tenantId, academicYearId);

  return {
    lifeSkills,
    termNames,
    health: {
      height: health?.height || "",
      weight: health?.weight || "",
      bloodGroup: health?.bloodGroup || "",
      dentalHygiene: health?.dentalHygiene || "",
      passedPromotedToClass: health?.passedPromotedToClass || "",
      schoolReopen: schoolReopenMaster?.name || health?.schoolReopen || "",
      totalWorkingDays: health?.totalWorkingDays || "",
      totalPresents: health?.totalPresents || "",
      classTeacherRemark: health?.classTeacherRemark || "",
    },
  };
};
