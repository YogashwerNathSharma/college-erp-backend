// seating.service.ts — Production Seating Engine

import prisma from '../../utils/prisma';

import { findBy, filterBy, debugLog } from "./lookup";

export interface BenchPatternEntry {
  benchSlot: number;
  classIds: string[];
}

export interface RoomConfig {
  roomId: string;
  rows: number;
  benches: number;
}

function sortStudentsByRollNo(students: { id: string; admissionNo?: string | null }[]) {
  return [...students].sort((a, b) => {
    const an = a.admissionNo || '';
    const bn = b.admissionNo || '';
    const na = parseInt(an.replace(/\D/g, ''), 10);
    const nb = parseInt(bn.replace(/\D/g, ''), 10);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return an.localeCompare(bn);
  });
}

export const generateInterleavedSeatingService = async (data: any) => {
  debugLog('[SEATING] generateInterleavedSeatingService called', JSON.stringify({
    examScheduleId: data.examScheduleId,
    classIds: data.classIds,
    roomConfigs: data.roomConfigs,
    benchPattern: data.benchPattern,
    tenantId: data.tenantId,
  }, null, 2));

  const { examScheduleId, classIds, tenantId } = data;

  if (!examScheduleId) throw new Error('examScheduleId is required');
  if (!classIds || classIds.length === 0) throw new Error('No classes selected');
  if (!tenantId) throw new Error('tenantId is missing — auth issue');

  const schedule = await prisma.examSchedule.findFirst({
    where: { id: examScheduleId, tenantId, isDeleted: false }, // no seating for a deleted subject
  });
  debugLog('[SEATING] schedule:', schedule?.id || 'NOT FOUND');
  if (!schedule) throw new Error(`Exam schedule not found. ID: ${examScheduleId}, tenantId: ${tenantId}`);

  const exam = await prisma.exam.findFirst({
    where: { id: schedule.examId, tenantId },
  });
  debugLog('[SEATING] exam:', exam?.id || 'NOT FOUND');
  if (!exam) throw new Error(`Exam not found for schedule: ${examScheduleId}`);

  // The schedule's exam is authoritative; never trust a client-supplied year.
  const academicYearId = exam.academicYearId;
  if (data.academicYearId && data.academicYearId !== academicYearId) {
    throw new Error("Selected academic year does not match the exam schedule.");
  }
  const selectedClasses = await prisma.class.findMany({
    where: { id: { in: classIds }, tenantId, academicYearId, isDeleted: false },
    select: { id: true },
  });
  if (selectedClasses.length !== new Set(classIds).size) {
    throw new Error("All selected classes must belong to the exam's academic year.");
  }

  // ─ Normalize room configs
  let roomConfigs: RoomConfig[] = [];
  if (data.roomConfigs && data.roomConfigs.length > 0) {
    roomConfigs = data.roomConfigs;
  } else if (data.roomIds && data.roomIds.length > 0) {
    roomConfigs = data.roomIds.map((id: string) => ({
      roomId: id, rows: data.rows || 5, benches: data.benchesPerRow || 10,
    }));
  }
  if (roomConfigs.length === 0) throw new Error('No rooms configured');

  // ─ Normalize bench pattern
  let benchPattern: BenchPatternEntry[] = [];
  if (data.benchPattern && data.benchPattern.length > 0) {
    benchPattern = data.benchPattern.filter((b: any) => b.classIds && b.classIds.length > 0);
  }
  if (benchPattern.length === 0) {
    for (let i = 0; i < classIds.length; i += 3)
      benchPattern.push({ benchSlot: Math.floor(i / 3) + 1, classIds: classIds.slice(i, i + 3) });
  }
  if (benchPattern.length === 0) throw new Error('Bench pattern is empty');

  // ─ Fetch rooms
  const roomIds = roomConfigs.map((r) => r.roomId);
  const rooms = await prisma.examRoom.findMany({ where: { id: { in: roomIds }, tenantId } });

  // ─ Fetch students per class
  const classQueues = new Map();

  // Speed: enrollments of ALL classes in ONE query (was one per class).
  const enrolledByClass = new Map<string, string[]>();
  try {
    const allEnr = await prisma.enrollment.findMany({
      where: {
        classId: { in: classIds },
        academicYearId,
        tenantId,
        isDeleted: false,
      },
      select: { studentId: true, classId: true },
    });
    allEnr.forEach((e: any) => {
      if (!e.studentId) return;
      if (!enrolledByClass.has(e.classId)) enrolledByClass.set(e.classId, []);
      enrolledByClass.get(e.classId)!.push(e.studentId);
    });
  } catch (e: any) {
    console.error('[SEATING] Enrollment query failed:', e.message);
    throw e;
  }

  // Seating must use year-scoped Enrollment records only. Do not fall back
  // to Student.classId when a class has no enrollment in the exam year.
  const classesWithoutEnrollment = classIds.filter((cid: string) => !(enrolledByClass.get(cid) || []).length);

  const everyStudentId = [...new Set(classIds.flatMap((cid: string) => enrolledByClass.get(cid) || []))];
  const admissionNoById = new Map<string, string>();
  if (everyStudentId.length > 0) {
    const studentData = await prisma.student.findMany({
      where: { tenantId, id: { in: everyStudentId }, isDeleted: false },
      select: { id: true, admissionNo: true },
    });
    for (const st of studentData as any[]) admissionNoById.set(st.id, st.admissionNo || '');
  }

  for (const classId of classIds) {
    const studentIds: string[] = enrolledByClass.get(classId) || [];
    if (studentIds.length > 0) {
      const sorted = sortStudentsByRollNo(
        studentIds.map((id: string) => ({ id, admissionNo: admissionNoById.get(id) || '' }))
      );
      classQueues.set(classId, sorted.map((st: any) => st.id));
    }
  }

  const totalStudents = Array.from(classQueues.values()).reduce((acc: number, q: any) => acc + q.length, 0);

  if (classQueues.size === 0)
    throw new Error(
      `No students found for any selected class. Classes checked: ${classIds.join(', ')}. ` +
      `Make sure students are enrolled in these classes (academicYearId: ${academicYearId}).`
    );

  const deleted = await prisma.seatingArrangement.deleteMany({ where: { examScheduleId, tenantId } });
  debugLog('[SEATING] deleted old records:', deleted.count);

  const toCreate: any[] = [];

  // Track which classes are already assigned to the current bench (for interleaving)
  for (const roomConfig of roomConfigs) {
    let patternIdx = 0;

    for (let row = 1; row <= roomConfig.rows; row++) {
      for (let bench = 1; bench <= roomConfig.benches; bench++) {
        const entry = benchPattern[patternIdx % benchPattern.length];
        patternIdx++;

        // Track which classes have been placed on THIS bench (to avoid same class on same bench)
        const classesOnThisBench = new Set<string>();

        for (let sp = 0; sp < entry.classIds.length; sp++) {
          const classId = entry.classIds[sp];
          const queue = classQueues.get(classId);

          let studentId: string | undefined;

          if (queue && queue.length > 0) {
            studentId = queue.shift();
            classesOnThisBench.add(classId);
          } else {
            // Class exhausted — find a different class that still has students
            // and is NOT already on this bench (to maintain interleaving)
            let fallbackFound = false;
            for (const [fallbackClassId, fallbackQueue] of classQueues.entries()) {
              if (fallbackQueue.length > 0 && !classesOnThisBench.has(fallbackClassId)) {
                studentId = fallbackQueue.shift();
                classesOnThisBench.add(fallbackClassId);
                fallbackFound = true;
                break;
              }
            }
            // If no different class available, try ANY class with remaining students
            if (!fallbackFound) {
              for (const [fallbackClassId, fallbackQueue] of classQueues.entries()) {
                if (fallbackQueue.length > 0) {
                  studentId = fallbackQueue.shift();
                  classesOnThisBench.add(fallbackClassId);
                  break;
                }
              }
            }
          }

          if (!studentId) continue; // All students assigned

          const seatCode = `R${row}-B${bench}-S${sp + 1}`;

          toCreate.push({
            examScheduleId,
            studentId,
            seatNo: seatCode,
            roomId: roomConfig.roomId,
            tenantId,
            isDeleted: false,
          });
        }
      }
    }
  }

  debugLog('[SEATING] seats to create:', toCreate.length);

  if (toCreate.length === 0)
    throw new Error(
      `Seats created = 0. Students found: ${totalStudents}, Rooms: ${roomConfigs.length}. ` +
      `Check bench pattern classIds match selected classIds.`
    );

  await prisma.seatingArrangement.createMany({ data: toCreate });
  debugLog('[SEATING] createMany done');

  const unassignedCount = Array.from(classQueues.values()).reduce((acc: number, q: any) => acc + q.length, 0);

  return {
    message: unassignedCount > 0
      ? `${toCreate.length} students assigned. ${unassignedCount} remaining — add more rooms/benches.`
      : `All ${toCreate.length} students assigned successfully!`,
    totalAssigned: toCreate.length,
    totalStudents,
    unassignedCount,
    rooms: roomConfigs.length,
  };
};

/**
 * Generate the same seating arrangement for ALL schedules of an exam at once.
 * The seating plan (rooms + bench pattern) is identical for every subject date.
 */
export const generateWholeExamSeatingService = async (data: any) => {
  const { examId, classIds, benchPattern, roomConfigs, tenantId } = data;

  if (!examId) throw new Error('examId is required');
  if (!classIds || classIds.length === 0) throw new Error('No classes selected');
  if (!tenantId) throw new Error('tenantId is missing');
  if (!roomConfigs || roomConfigs.length === 0) throw new Error('No rooms configured');
  if (!benchPattern || benchPattern.length === 0) throw new Error('Bench pattern is empty');

  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!exam) throw new Error('Exam not found');

  const schedules = await prisma.examSchedule.findMany({
    where: { examId, tenantId, isDeleted: false },
  });
  if (schedules.length === 0) throw new Error('No schedules found for this exam');

  // Generate seating for the first schedule to get the seat plan
  const firstResult = await generateInterleavedSeatingService({
    examScheduleId: schedules[0].id,
    classIds,
    benchPattern,
    roomConfigs,
    tenantId,
    academicYearId: exam.academicYearId,
  });

  // Fetch the created seats for schedule[0] and clone them for remaining schedules
  const templateSeats = await prisma.seatingArrangement.findMany({
    where: { examScheduleId: schedules[0].id, tenantId, isDeleted: false },
  });

  let totalCreated = firstResult.totalAssigned;

  // Speed: ONE delete for all other schedules + ONE bulk insert
  // (was 2 queries per subject schedule).
  const otherIds = schedules.slice(1).map((s: any) => s.id);
  if (otherIds.length) {
    await prisma.seatingArrangement.deleteMany({ where: { examScheduleId: { in: otherIds }, tenantId } });
    const cloned = otherIds.flatMap((scheduleId: string) =>
      templateSeats.map((s: any) => ({
        examScheduleId: scheduleId,
        studentId: s.studentId,
        seatNo: s.seatNo,
        roomId: s.roomId,
        tenantId,
        isDeleted: false,
      }))
    );
    if (cloned.length) await prisma.seatingArrangement.createMany({ data: cloned });
    totalCreated += cloned.length;
  }

  return {
    message: `Seating generated for all ${schedules.length} subject schedules!`,
    totalAssigned: firstResult.totalAssigned,
    schedulesProcessed: schedules.length,
    totalRecordsCreated: totalCreated,
    unassignedCount: firstResult.unassignedCount,
  };
};

/**
 * Get seating details enriched with studentName, fatherName, rollNo,
 * className, sectionName, roomName — for print use.
 */
export const getSeatingWithDetailsService = async (examScheduleId: string, tenantId: string) => {
  const schedule = await prisma.examSchedule.findFirst({
    where: { id: examScheduleId, tenantId, isDeleted: false },
    select: { examId: true },
  });
  if (!schedule) throw new Error("Exam schedule not found");
  const exam = await prisma.exam.findFirst({
    where: { id: schedule.examId, tenantId, isDeleted: false },
    select: { academicYearId: true },
  });
  if (!exam) throw new Error("Exam not found");
  // isDeleted: re-generating a room's seating marks old seats deleted — don't print them
  const seats = await prisma.seatingArrangement.findMany({ where: { examScheduleId, tenantId, isDeleted: false } });
  if (seats.length === 0) return [];

  const studentIds = [...new Set<any>(seats.map((s: any) => s.studentId).filter(Boolean))];
  const students = await prisma.student.findMany({
    where: { tenantId, id: { in: studentIds }, isDeleted: false },
    select: { id: true, firstName: true, lastName: true, admissionNo: true, fatherName: true },
  });

  // Fetch enrollment for className + sectionName
  const enrollments = studentIds.length > 0
    ? await prisma.enrollment.findMany({
        where: { studentId: { in: studentIds }, tenantId, academicYearId: exam.academicYearId, isDeleted: false, status: 'active' },
        select: { studentId: true, classId: true, sectionId: true },
      })
    : [];

  const classIds = [...new Set<any>(enrollments.map((e: any) => e.classId).filter(Boolean))];
  const clsList = classIds.length > 0
    ? await prisma.class.findMany({ where: { tenantId, id: { in: classIds } }, select: { id: true, name: true } })
    : [];

  const sectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sectionList = sectionIds.length > 0
    ? await prisma.section.findMany({ where: { tenantId, id: { in: sectionIds } }, select: { id: true, name: true } })
    : [];

  // Fetch room names
  const roomIds = [...new Set<any>(seats.map((s: any) => s.roomId).filter(Boolean))];
  const roomsList = roomIds.length > 0
    ? await prisma.examRoom.findMany({ where: { id: { in: roomIds } }, select: { id: true, name: true } })
    : [];

  return seats.map((seat: any) => {
    const student = findBy(students, "id", seat.studentId);
    const enrollment = findBy(enrollments, "studentId", seat.studentId);
    const cls = findBy(clsList, "id", enrollment?.classId);
    const section = findBy(sectionList, "id", enrollment?.sectionId);
    const room = findBy(roomsList, "id", seat.roomId);
    return {
      ...seat,
      seatNumber: seat.seatNo,
      studentName: student ? `${student.firstName} ${student.lastName}` : null,
      fatherName: student?.fatherName || null,
      rollNo: student?.admissionNo || null,
      className: cls?.name || null,
      sectionName: section?.name || null,
      roomName: room?.name || null,
      roomId: seat.roomId,
      assigned: true,
    };
  });
};

/**
 * Get attendance register for a whole exam — all students assigned seats,
 * with all subject dates as columns.
 * Returns: { schedules: [{id, subjectName, examDate}], rooms: [{roomName, students: [...]}] }
 */
export const getAttendanceRegisterService = async (examId: string, tenantId: string) => {
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!exam) throw new Error('Exam not found');

  const schedules = await prisma.examSchedule.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { examDate: 'asc' },
  });
  if (schedules.length === 0) throw new Error('No schedules for this exam');

  const subjectIds = [...new Set<any>(schedules.map((s: any) => s.subjectId))];
  const subjects = await prisma.subject.findMany({ where: { id: { in: subjectIds } } });

  // Use first schedule's seating as the base room plan
  const firstScheduleId = schedules[0].id;
  const seats = await prisma.seatingArrangement.findMany({
    where: { examScheduleId: firstScheduleId, tenantId, isDeleted: false },
  });
  if (seats.length === 0) throw new Error('No seating found. Generate seating first.');

  const studentIds = [...new Set<any>(seats.map((s: any) => s.studentId).filter(Boolean))];
  const students = await prisma.student.findMany({
    where: { tenantId, id: { in: studentIds }, isDeleted: false },
    select: { id: true, firstName: true, lastName: true, admissionNo: true, fatherName: true },
  });

  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: { in: studentIds }, tenantId, academicYearId: exam.academicYearId, isDeleted: false, status: 'active' },
    select: { studentId: true, classId: true, sectionId: true },
  });

  const classIds = [...new Set<any>(enrollments.map((e: any) => e.classId).filter(Boolean))];
  const clsList = classIds.length > 0
    ? await prisma.class.findMany({ where: { tenantId, id: { in: classIds } }, select: { id: true, name: true } })
    : [];

  const sectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sectionList = sectionIds.length > 0
    ? await prisma.section.findMany({ where: { tenantId, id: { in: sectionIds } }, select: { id: true, name: true } })
    : [];

  const roomIds = [...new Set<any>(seats.map((s: any) => s.roomId).filter(Boolean))];
  const roomsList = await prisma.examRoom.findMany({ where: { id: { in: roomIds } }, select: { id: true, name: true } });

  // Group seats by room
  const roomMap: Record<string, any[]> = {};
  for (const seat of seats) {
    const rid = seat.roomId;
    if (!roomMap[rid]) roomMap[rid] = [];
    const student = findBy(students, "id", seat.studentId);
    const enrollment = findBy(enrollments, "studentId", seat.studentId);
    const cls = findBy(clsList, "id", enrollment?.classId);
    const section = findBy(sectionList, "id", enrollment?.sectionId);
    roomMap[rid].push({
      seatNo: seat.seatNo,
      studentId: seat.studentId,
      studentName: student ? `${student.firstName} ${student.lastName}` : '',
      fatherName: student?.fatherName || '',
      rollNo: student?.admissionNo || '',
      className: cls?.name || '',
      sectionName: section?.name || '',
    });
  }

  const scheduleInfo = schedules.map((sch: any) => {
    const sub = findBy(subjects, "id", sch.subjectId);
    return {
      id: sch.id,
      subjectName: (sub as any)?.name || 'Unknown',
      examDate: sch.examDate,
    };
  });

  const rooms = roomIds.map(rid => {
    const room = findBy(roomsList, "id", rid);
    const students = (roomMap[rid] || []).sort((a: any, b: any) => {
      // Sort by seatNo string numerically
      return a.seatNo.localeCompare(b.seatNo, undefined, { numeric: true });
    });
    return { roomId: rid, roomName: room?.name || rid, students };
  });

  return { exam: { id: exam.id, name: exam.name }, schedules: scheduleInfo, rooms };
};
