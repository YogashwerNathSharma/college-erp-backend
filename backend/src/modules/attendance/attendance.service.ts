


import prisma from "../../config/prisma";
import { cacheAside, invalidateCache, CacheKeys } from "../../utils/cache";
import { notifyAbsentParents } from "./absentNotification.service";
import { MarkAttendanceBody, UpdateAttendanceBody } from "./attendance.types";
/**
 * Validate attendance writes against the exact tenant/class/section/year
 * enrollment. "promoted" is allowed so historical attendance for a closed
 * source year can still be corrected after a student moves to the next year.
 */
class AttendanceValidationError extends Error {
  statusCode = 400;
}

const validateAttendanceWriteContext = async (
  classId: string,
  sectionId: string,
  academicYearId: string,
  students: { studentId: string; status: any }[],
  tenantId: string
) => {
  if (!classId || !sectionId || !academicYearId) {
    throw new AttendanceValidationError("Class, section and academic year are required");
  }
  if (!Array.isArray(students) || students.length === 0) {
    throw new AttendanceValidationError("At least one student is required");
  }
  const studentIds = students.map((student) => student?.studentId);
  if (studentIds.some((id) => typeof id !== "string" || !id.trim())) {
    throw new AttendanceValidationError("Every attendance row must contain a valid student ID");
  }
  if (new Set(studentIds).size !== studentIds.length) {
    throw new AttendanceValidationError("Duplicate student IDs are not allowed in one attendance request");
  }

  const [year, schoolClass, section] = await Promise.all([
    prisma.academicYear.findFirst({
      where: { id: academicYearId, tenantId, isDeleted: false },
      select: { id: true },
    }),
    prisma.class.findFirst({
      where: { id: classId, tenantId, academicYearId, isDeleted: false },
      select: { id: true },
    }),
    prisma.section.findFirst({
      where: { id: sectionId, classId, tenantId, academicYearId, isDeleted: false },
      select: { id: true },
    }),
  ]);
  if (!year) throw new AttendanceValidationError("Academic year does not belong to this institution");
  if (!schoolClass) throw new AttendanceValidationError("Class does not belong to the selected academic year");
  if (!section) throw new AttendanceValidationError("Section does not belong to the selected class and academic year");

  const enrollments = await prisma.enrollment.findMany({
    where: {
      studentId: { in: studentIds },
      classId,
      sectionId,
      academicYearId,
      tenantId,
      isDeleted: false,
      status: { in: ["active", "promoted"] },
      student: { tenantId, isDeleted: false },
    },
    select: { studentId: true },
  });
  const enrolledIds = new Set(enrollments.map((enrollment) => enrollment.studentId));
  const invalidIds = studentIds.filter((id) => !enrolledIds.has(id));
  if (invalidIds.length) {
    throw new AttendanceValidationError(`Some students are not enrolled in the selected class, section and academic year: ${invalidIds.slice(0, 10).join(", ")}${invalidIds.length > 10 ? "…" : ""}`);
  }
};


// ========================================
// MARK ATTENDANCE (Bulk - first time)
// ========================================
export const markAttendanceService = async (
  data: MarkAttendanceBody,
  tenantId: string
) => {
  const { classId, sectionId, academicYearId, date, students } = data;
  await validateAttendanceWriteContext(classId, sectionId, academicYearId, students, tenantId);
  // Normalize to UTC midnight of the calendar date, so local (IST) and Render (UTC) store the same day
  const attendanceDate = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);

  // Keep the duplicate check and inserts in one MongoDB transaction so a
  // failed bulk insert cannot leave a partially marked class.
  const attendanceData = await prisma.$transaction(async (tx) => {
    const existingRecords = await tx.attendance.findMany({
      where: {
        date: attendanceDate,
        tenantId,
        academicYearId,
        isDeleted: false,
        studentId: { in: students.map(s => s.studentId) },
      },
      select: { studentId: true },
    });

    const existingCounts = new Map<string, number>();
    for (const record of existingRecords) {
      existingCounts.set(record.studentId, (existingCounts.get(record.studentId) || 0) + 1);
    }
    const duplicateIds = [...existingCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id);
    if (duplicateIds.length) {
      throw new AttendanceValidationError("Duplicate attendance records already exist for one or more students; reconcile the records before marking attendance");
    }

    const existingIds = new Set(existingRecords.map(r => r.studentId));
    const rows = students
      .filter(s => !existingIds.has(s.studentId))
      .map(s => ({
        studentId: s.studentId,
        classId,
        sectionId,
        academicYearId,
        tenantId,
        date: attendanceDate,
        status: s.status,
      }));

    if (rows.length > 0) await tx.attendance.createMany({ data: rows });
    return rows;
  });

  // ⚡ Invalidate attendance dashboard cache
  await invalidateCache(CacheKeys.attendanceReport(tenantId, attendanceDate.toISOString().split("T")[0], academicYearId)).catch(() => {});
  // Also invalidate the dashboard stats cache for this academic year
  await invalidateCache(`attendance:dash:${tenantId}:${data.academicYearId}`).catch(() => {});

  // Fire-and-forget: notify parents of newly-marked ABSENT students (WhatsApp, falls back to SMS).
  // Not awaited so attendance submission stays fast regardless of SMS/WhatsApp provider latency.
  const newlyAbsentIds = attendanceData.filter((a) => a.status === "ABSENT").map((a) => a.studentId);
  if (newlyAbsentIds.length) {
    notifyAbsentParents({ tenantId, academicYearId, classId, sectionId, date: attendanceDate, studentIds: newlyAbsentIds }).catch(() => {});
  }

  return {
    message: "Attendance marked successfully",
    markedCount: attendanceData.length,
    skippedCount: students.length - attendanceData.length,
  };
};

// ========================================
// UPDATE ATTENDANCE (Edit existing - P↔A toggle)
// ========================================
export const updateAttendanceService = async (
  data: UpdateAttendanceBody,
  tenantId: string
) => {
  const { classId, sectionId, academicYearId, date, students } = data;
  await validateAttendanceWriteContext(classId, sectionId, academicYearId, students, tenantId);
  const attendanceDate = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);

  // Apply all updates/inserts atomically. Sequential writes inside the
  // transaction avoid Promise.all on a shared MongoDB transaction session.
  const updatedCount = await prisma.$transaction(async (tx) => {
    const existingRecords = await tx.attendance.findMany({
      where: {
        classId,
        sectionId,
        academicYearId,
        date: attendanceDate,
        tenantId,
        isDeleted: false,
        studentId: { in: students.map(s => s.studentId) },
      },
    });

    const existingCounts = new Map<string, number>();
    for (const record of existingRecords) {
      existingCounts.set(record.studentId, (existingCounts.get(record.studentId) || 0) + 1);
    }
    const duplicateIds = [...existingCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id);
    if (duplicateIds.length) {
      throw new AttendanceValidationError("Duplicate attendance records already exist for one or more students; reconcile the records before updating attendance");
    }

    const existingMap = new Map(existingRecords.map((record: any) => [record.studentId, record]));
    const createData: any[] = [];
    let count = 0;

    for (const student of students) {
      const existing: any = existingMap.get(student.studentId);
      if (existing) {
        await tx.attendance.update({
          where: { id: existing.id },
          data: { status: student.status, updatedAt: new Date() },
        });
      } else {
        createData.push({
          studentId: student.studentId, classId, sectionId, academicYearId,
          tenantId, date: attendanceDate, status: student.status,
        });
      }
      count++;
    }

    if (createData.length > 0) await tx.attendance.createMany({ data: createData });
    return count;
  });

  // ⚡ Invalidate attendance dashboard cache
  await invalidateCache(CacheKeys.attendanceReport(tenantId, attendanceDate.toISOString().split("T")[0], academicYearId)).catch(() => {});
  // Also invalidate the dashboard stats cache
  await invalidateCache(`attendance:dash:${tenantId}:${data.academicYearId}`).catch(() => {});

  // Fire-and-forget: notify parents of students whose status is ABSENT after this update.
  const absentIds = students.filter((s) => s.status === "ABSENT").map((s) => s.studentId);
  if (absentIds.length) {
    notifyAbsentParents({ tenantId, academicYearId, classId, sectionId, date: attendanceDate, studentIds: absentIds }).catch(() => {});
  }

  return {
    message: "Attendance updated successfully",
    updatedCount,
  };
};

// ========================================
// GET CLASS ATTENDANCE (for a specific date)
// ✅ FIXED: Added academicYearId to scope enrollments
// ========================================
export const getClassAttendanceService = async (
  classId: string,
  sectionId: string,
  date: string,
  tenantId: string,
  academicYearId: string
) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const attendanceDate = new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`);

  // Get all students in this class/section — scoped by academicYearId
  const enrollmentWhere: any = {
    classId,
    sectionId,
    tenantId,
    status: "active",
    isDeleted: false,
  };
  enrollmentWhere.academicYearId = academicYearId;

  const enrollments = await prisma.enrollment.findMany({
    where: enrollmentWhere,
    select: {
      rollNumber: true,
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          rollNumber: true,
          admissionNo: true,
        },
      },
    },
    orderBy: {
      student: { rollNumber: "asc" },
    },
  });

  // Get existing attendance for this date
  const attendanceWhere: any = {
    classId,
    sectionId,
    date: attendanceDate,
    tenantId,
    isDeleted: false,
  };
  attendanceWhere.academicYearId = academicYearId;

  const attendanceRecords = await prisma.attendance.findMany({
    where: attendanceWhere,
  });

  // Map attendance by studentId
  const attendanceMap = new Map(
    attendanceRecords.map((a) => [a.studentId, a.status])
  );

  // Build response with student info + status
  const students = enrollments.map((e) => ({
    studentId: e.student.id,
    name: `${e.student.firstName} ${e.student.lastName}`,
    rollNumber: (e as any).rollNumber || e.student.rollNumber || e.student.admissionNo || "",
    admissionNo: e.student.admissionNo || "",
    status: attendanceMap.get(e.student.id) || null,
  }));

  return {
    date: attendanceDate,
    classId,
    sectionId,
    totalStudents: students.length,
    markedCount: attendanceRecords.length,
    isMarked: attendanceRecords.length > 0,
    students,
  };
};

// ========================================
// GET STUDENT ATTENDANCE HISTORY
// ✅ FIXED: Added academicYearId scoping
// ========================================
export const getStudentAttendanceService = async (
  studentId: string,
  tenantId: string,
  academicYearId: string
) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const where: any = {
    studentId,
    tenantId,
    isDeleted: false,
  };
  where.academicYearId = academicYearId;

  return prisma.attendance.findMany({
    where,
    orderBy: { date: "desc" },
  });
};

// ========================================
// ATTENDANCE REPORT (Monthly - for student)
// ✅ FIXED: Added academicYearId scoping
// ========================================
export const getAttendanceReportService = async (
  studentId: string,
  month: number,
  year: number,
  tenantId: string,
  academicYearId: string
) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);

  const where: any = {
    studentId,
    tenantId,
    isDeleted: false,
    date: {
      gte: startDate,
      lte: endDate,
    },
  };
  where.academicYearId = academicYearId;

  const records = await prisma.attendance.findMany({ where });

  const total = records.length;
  const present = records.filter((r) => r.status === "PRESENT").length;
  const absent = records.filter((r) => r.status === "ABSENT").length;
  const percentage = total === 0 ? 0 : (present / total) * 100;

  return {
    month,
    year,
    totalDays: total,
    presentDays: present,
    absentDays: absent,
    percentage: percentage.toFixed(2),
    records,
  };
};

// ========================================
// ATTENDANCE SUMMARY (Academic Year - for report card)
// ========================================
export const getAttendanceSummaryService = async (
  studentId: string,
  academicYearId: string,
  tenantId: string
) => {
  const records = await prisma.attendance.findMany({
    where: {
      studentId,
      academicYearId,
      tenantId,
      isDeleted: false,
    },
  });

  const total = records.length;
  const present = records.filter((r) => r.status === "PRESENT").length;
  const absent = records.filter((r) => r.status === "ABSENT").length;
  const percentage = total === 0 ? 0 : (present / total) * 100;

  return {
    totalDays: total,
    presentDays: present,
    absentDays: absent,
    percentage: percentage.toFixed(2),
  };
};

// ========================================
// DASHBOARD STATS (like image #1 - Dashboard)
// ✅ FIXED: Today/week attendance queries now scoped by academicYearId
// ========================================
export const getDashboardStatsService = async (
  tenantId: string,
  academicYearId: string
) => {
  // ⚡ FIX: Calculate "today" in IST regardless of server timezone
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowUTC = Date.now();
  const istMidnightUTC = new Date(nowUTC + IST_OFFSET_MS);
  istMidnightUTC.setUTCHours(0, 0, 0, 0);
  const today = new Date(istMidnightUTC.getTime() - IST_OFFSET_MS);
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

  // Total students (from enrollments for this academic year)
  const enrollments = await prisma.enrollment.findMany({
    where: { tenantId, academicYearId, isDeleted: false, status: "active" },
    select: { studentId: true, classId: true },
  });
  const totalStudents = enrollments.length;
  const studentIds = enrollments.map((e: any) => e.studentId);

  // Today's attendance — scoped by academicYearId
  const todayRecords = await prisma.attendance.findMany({
    where: {
      tenantId,
      academicYearId,
      date: { gte: today, lt: tomorrow },
      isDeleted: false,
    },
  });

  const presentToday = todayRecords.filter((r) => r.status === "PRESENT").length;
  const absentToday = todayRecords.filter((r) => r.status === "ABSENT").length;
  const lateToday = todayRecords.filter((r) => r.status === "LATE").length;
  const onLeave = todayRecords.filter((r) => r.status === "LEAVE").length;

  // Weekly trend (last 7 days) — scoped by academicYearId
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const weekRecords = await prisma.attendance.findMany({
    where: {
      tenantId,
      academicYearId,
      isDeleted: false,
      date: { gte: sevenDaysAgo, lt: tomorrow },
    },
  });

  // Group by date for weekly trend
  const dateMap = new Map<string, { present: number; absent: number }>();
  for (const r of weekRecords) {
    const dateKey = r.date.toISOString().split("T")[0];
    if (!dateMap.has(dateKey)) {
      dateMap.set(dateKey, { present: 0, absent: 0 });
    }
    const data = dateMap.get(dateKey)!;
    if (r.status === "PRESENT") data.present++;
    else data.absent++;
  }

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weeklyTrend = Array.from(dateMap.entries())
    .map(([date, data]) => {
      const d = new Date(date);
      const total = data.present + data.absent;
      return {
        date,
        day: days[d.getDay()],
        present: data.present,
        absent: data.absent,
        percentage: total > 0 ? Math.round((data.present / total) * 100) : 0,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Overall attendance % for this academic year
  const allRecords = await prisma.attendance.count({
    where: { tenantId, academicYearId, isDeleted: false },
  });
  const allPresent = await prisma.attendance.count({
    where: { tenantId, academicYearId, isDeleted: false, status: "PRESENT" },
  });
  const attendancePercentage = allRecords === 0 ? "0" : ((allPresent / allRecords) * 100).toFixed(1);

  // Class-wise attendance (today or overall if no today data)
  const classIds = [...new Set(enrollments.map((e: any) => e.classId).filter(Boolean))];
  const classes = classIds.length > 0
    ? await prisma.class.findMany({ where: { id: { in: classIds } }, select: { id: true, name: true } })
    : [];

  // Build enrollment map per class
  const classEnrollMap = new Map<string, string[]>();
  for (const e of enrollments) {
    if (!classEnrollMap.has(e.classId)) classEnrollMap.set(e.classId, []);
    classEnrollMap.get(e.classId)!.push(e.studentId);
  }

  const classWise = classes.map((cls: any) => {
    const classStudentIds = classEnrollMap.get(cls.id) || [];
    const classRecords = todayRecords.filter((r) => classStudentIds.includes(r.studentId));
    const present = classRecords.filter((r) => r.status === "PRESENT").length;
    const absent = classRecords.filter((r) => r.status === "ABSENT" || r.status === "LATE").length;
    const total = classStudentIds.length;
    // If no today data, use overall
    const pct = classRecords.length > 0
      ? Math.round((present / Math.max(classRecords.length, 1)) * 100)
      : (allRecords > 0 ? Math.round(parseFloat(attendancePercentage)) : 0);
    return {
      className: cls.name,
      present,
      absent,
      total,
      percentage: pct,
    };
  }).sort((a: any, b: any) => a.className.localeCompare(b.className, undefined, { numeric: true }));

  // Absent students today (with details)
  const absentRecords = todayRecords.filter((r) => r.status === "ABSENT");
  let absentStudents: any[] = [];
  if (absentRecords.length > 0) {
    const absentStudentIds = absentRecords.map((r) => r.studentId);
    const students = await prisma.student.findMany({
      where: { id: { in: absentStudentIds }, isDeleted: false },
      select: {
        id: true, firstName: true, lastName: true, phone: true,
        enrollments: {
          where: { isDeleted: false, status: "active", academicYearId },
          select: {
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    absentStudents = students.slice(0, 10).map((s: any) => {
      const enrollment = s.enrollments?.[0];
      return {
        id: s.id,
        name: `${s.firstName} ${s.lastName || ""}`.trim(),
        className: enrollment?.class?.name || "",
        section: enrollment?.section?.name || "",
        contact: s.phone || "",
        daysAbsent: 1,
      };
    });
  }

  // Heatmap data (class x day for this week)
  const heatmapData = classes.map((cls: any) => {
    const classStudentIds = classEnrollMap.get(cls.id) || [];
    const classDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((dayName, idx) => {
      const dayDate = new Date(sevenDaysAgo);
      dayDate.setDate(sevenDaysAgo.getDate() + idx + 1);
      const dateKey = dayDate.toISOString().split("T")[0];
      const dayRecords = weekRecords.filter(
        (r) => r.date.toISOString().split("T")[0] === dateKey && classStudentIds.includes(r.studentId)
      );
      const p = dayRecords.filter((r) => r.status === "PRESENT").length;
      const total = dayRecords.length;
      return { day: dayName, percentage: total > 0 ? Math.round((p / total) * 100) : 0 };
    });
    return { className: cls.name, days: classDays };
  }).sort((a: any, b: any) => a.className.localeCompare(b.className, undefined, { numeric: true }));

  return {
    totalStudents,
    presentToday,
    absentToday,
    lateToday,
    onLeave,
    attendancePercentage,
    weeklyTrend,
    monthlyTrend: weeklyTrend,
    classWise,
    absentStudents,
    heatmapData,
  };
};