import { batchesRepository } from "./batches.repository";

// ═══════════════════════════════════════════════════════════════════════
// BATCHES — Service (Implementation Blueprint v1.0, §6 standard).
// Business rules: capacity enforcement, tenant+academicYear ownership
// checks on every operation, and the shift/merge/multi-batch flows.
// ═══════════════════════════════════════════════════════════════════════

// Batches (= Classes) with live occupancy vs maxCapacity, for this
// tenant's given academic year only.
export const getBatchesWithCapacityService = async (tenantId: string, academicYearId: string) => {
  if (!academicYearId) throw new Error("academicYearId is required");
  const classes = await batchesRepository.findClasses(tenantId, academicYearId);
  return Promise.all(
    classes.map(async (c) => {
      const primary = await batchesRepository.countPrimaryEnrollments(c.id, tenantId, academicYearId);
      const additional = await batchesRepository.countAdditionalEnrollments(c.id, tenantId, academicYearId);
      const occupancy = primary + additional;
      return {
        id: c.id,
        name: c.name,
        batchType: (c as any).batchType || null,
        maxCapacity: (c as any).maxCapacity ?? null,
        occupancy,
        seatsLeft: (c as any).maxCapacity != null ? Math.max(0, (c as any).maxCapacity - occupancy) : null,
        isFull: (c as any).maxCapacity != null ? occupancy >= (c as any).maxCapacity : false,
      };
    })
  );
};

export const setBatchCapacityService = async (
  classId: string,
  data: { maxCapacity?: number | null; batchType?: string | null },
  tenantId: string,
  academicYearId: string
) => {
  const cls = await batchesRepository.findClassById(tenantId, classId, academicYearId);
  if (!cls) throw new Error("Batch not found for this tenant/academic year");
  return batchesRepository.setCapacity(classId, {
    ...(data.maxCapacity !== undefined && { maxCapacity: data.maxCapacity === null ? null : Number(data.maxCapacity) }),
    ...(data.batchType !== undefined && { batchType: data.batchType || null }),
  });
};

// Shift a student's PRIMARY batch (their one Enrollment row). Capacity on
// the destination batch is checked (if set) before the move.
export const shiftStudentBatchService = async (
  data: { studentId: string; toClassId: string; toSectionId: string; academicYearId: string },
  tenantId: string
) => {
  const { studentId, toClassId, toSectionId, academicYearId } = data;
  if (!studentId || !toClassId || !toSectionId || !academicYearId) {
    throw new Error("studentId, toClassId, toSectionId and academicYearId are required");
  }
  const enrollment = await batchesRepository.findPrimaryEnrollment(tenantId, studentId, academicYearId);
  if (!enrollment) throw new Error("Student has no active enrollment for this academic year");

  const toClass = await batchesRepository.findClassById(tenantId, toClassId, academicYearId);
  if (!toClass) throw new Error("Destination batch not found for this tenant/academic year");
  const toSection = await batchesRepository.sectionBelongsToClass(tenantId, toSectionId, toClassId);
  if (!toSection) throw new Error("Destination section does not belong to the destination batch");

  if ((toClass as any).maxCapacity != null) {
    const occupancy =
      (await batchesRepository.countPrimaryEnrollments(toClassId, tenantId, academicYearId)) +
      (await batchesRepository.countAdditionalEnrollments(toClassId, tenantId, academicYearId));
    if (occupancy >= (toClass as any).maxCapacity) throw new Error(`"${toClass.name}" is at full capacity`);
  }

  return batchesRepository.shiftPrimaryEnrollment(enrollment.id, toClassId, toSectionId);
};

// Merge: move EVERY active student out of one batch into another
// (capacity on the destination is NOT enforced for a merge — it is an
// explicit admin override; the UI should warn before calling this).
export const mergeBatchesService = async (
  data: { fromClassId: string; toClassId: string; toSectionId: string; academicYearId: string },
  tenantId: string
) => {
  const { fromClassId, toClassId, toSectionId, academicYearId } = data;
  if (!fromClassId || !toClassId || !toSectionId || !academicYearId) {
    throw new Error("fromClassId, toClassId, toSectionId and academicYearId are required");
  }
  if (fromClassId === toClassId) throw new Error("Source and destination batch must be different");

  const fromClass = await batchesRepository.findClassById(tenantId, fromClassId, academicYearId);
  if (!fromClass) throw new Error("Source batch not found for this tenant/academic year");
  const toClass = await batchesRepository.findClassById(tenantId, toClassId, academicYearId);
  if (!toClass) throw new Error("Destination batch not found for this tenant/academic year");
  const toSection = await batchesRepository.sectionBelongsToClass(tenantId, toSectionId, toClassId);
  if (!toSection) throw new Error("Destination section does not belong to the destination batch");

  const result = await batchesRepository.bulkShiftEnrollments(tenantId, academicYearId, fromClassId, toClassId, toSectionId);
  return { movedCount: result.count, fromBatch: fromClass.name, toBatch: toClass.name };
};

// ─── Multi-batch enrollment (additional batches beyond the primary one) ───

export const enrollAdditionalBatchService = async (
  data: { studentId: string; classId: string; academicYearId: string },
  tenantId: string
) => {
  const { studentId, classId, academicYearId } = data;
  if (!studentId || !classId || !academicYearId) throw new Error("studentId, classId and academicYearId are required");

  const student = await batchesRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");
  const cls = await batchesRepository.findClassById(tenantId, classId, academicYearId);
  if (!cls) throw new Error("Batch not found for this tenant/academic year");

  const existing = await batchesRepository.findAdditionalEnrollment(tenantId, studentId, classId, academicYearId);
  if (existing) throw new Error("Student is already enrolled in this additional batch");

  if ((cls as any).maxCapacity != null) {
    const occupancy =
      (await batchesRepository.countPrimaryEnrollments(classId, tenantId, academicYearId)) +
      (await batchesRepository.countAdditionalEnrollments(classId, tenantId, academicYearId));
    if (occupancy >= (cls as any).maxCapacity) throw new Error(`"${cls.name}" is at full capacity`);
  }

  return batchesRepository.createAdditionalEnrollment(tenantId, studentId, classId, academicYearId);
};

export const listStudentBatchesService = async (tenantId: string, studentId: string, academicYearId: string) => {
  const primary = await batchesRepository.findPrimaryEnrollment(tenantId, studentId, academicYearId);
  const additional = await batchesRepository.listAdditionalEnrollments(tenantId, studentId, academicYearId);
  return { primary, additional };
};

export const dropAdditionalBatchService = async (id: string, tenantId: string) => {
  const existing = await batchesRepository.findAdditionalEnrollmentById(tenantId, id);
  if (!existing) throw new Error("Additional batch enrollment not found");
  return batchesRepository.dropAdditionalEnrollment(id);
};
