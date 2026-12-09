//////////////////////////////////////////////////////
// LOGIN CANDIDATES (User Management -> Create User dropdown)
// Teachers + Staff (incl. Principal) of this tenant who do NOT have a
// login User yet. Admin picks one -> name / email / phone / role are
// filled automatically, so the login email always matches the profile.
//   Teacher -> email = Teacher.email (firstname+lastname+year@rms.com)
//   Staff   -> email = Staff.email, or a generated one in the same format
//              (saved on the Staff record when the login is created)
//////////////////////////////////////////////////////
import prisma from "../../utils/prisma";
import { academicStartYear, generateUniqueTeacherEmail } from "../../utils/teacherEmail";

export interface LoginCandidate {
  type: "TEACHER" | "STAFF";
  id: string;            // Teacher.id or Staff.id
  name: string;
  email: string;
  emailGenerated: boolean; // true = staff had no email, this one is suggested
  phone: string;
  role: string;          // suggested login role
  designation: string;
  employeeId: string;
}

const roleFromDesignation = (d: string): string => {
  const x = d.toLowerCase();
  if (/principal|headmaster|head master|director/.test(x)) return "PRINCIPAL";
  if (/account|cashier|clerk.*fee/.test(x)) return "ACCOUNTANT";
  if (/librar/.test(x)) return "LIBRARIAN";
  if (/reception|front ?desk/.test(x)) return "RECEPTIONIST";
  if (/warden|hostel/.test(x)) return "HOSTEL_WARDEN";
  if (/\bhr\b|human resource/.test(x)) return "HR_MANAGER";
  if (/transport/.test(x)) return "TRANSPORT_MANAGER";
  if (/teacher|lecturer|tgt|pgt|prt/.test(x)) return "TEACHER";
  return "STAFF";
};

export const getLoginCandidates = async (tenantId: string): Promise<LoginCandidate[]> => {
  const [users, teachers, staff, currentYear] = await Promise.all([
    prisma.user.findMany({ where: { tenantId }, select: { email: true } }),
    prisma.teacher.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, name: true, firstName: true, lastName: true, email: true, phone: true, employeeId: true, designationId: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.staff.findMany({
      where: { tenantId, isDeleted: false, isActive: true },
      select: { id: true, firstName: true, lastName: true, email: true, phone: true, employeeId: true, designationId: true },
    }),
    prisma.academicYear.findFirst({ where: { tenantId, OR: [{ isCurrent: true }, { isActive: true }] }, select: { name: true, startDate: true } }),
  ]);

  const designationIds = [...new Set([...teachers, ...staff].map((r: any) => r.designationId).filter(Boolean))];
  const designations = designationIds.length
    ? await prisma.designation.findMany({ where: { id: { in: designationIds } }, select: { id: true, name: true } })
    : [];
  const desName = new Map<string, string>();
  for (const d of designations as any[]) desName.set(String(d.id), String(d.name || ""));

  const taken = new Set(users.map((u: any) => String(u.email || "").toLowerCase()));
  const out: LoginCandidate[] = [];

  // Teacher records exist per academic year -> one entry per email (latest).
  for (const t of teachers) {
    const email = String(t.email || "").toLowerCase();
    if (!email || taken.has(email)) continue;
    taken.add(email);
    out.push({
      type: "TEACHER", id: t.id, name: t.name || `${t.firstName || ""} ${t.lastName || ""}`.trim(),
      email, emailGenerated: false, phone: t.phone || "", role: "TEACHER",
      designation: desName.get(String(t.designationId)) || "Teacher", employeeId: t.employeeId || "",
    });
  }

  const year = academicStartYear(currentYear);
  const reserved = new Set<string>();
  for (const s of staff) {
    const own = String(s.email || "").toLowerCase().trim();
    if (own && taken.has(own)) continue; // already has a login
    const designation = desName.get(String(s.designationId)) || "";
    const email = own || (await generateUniqueTeacherEmail(prisma, { firstName: s.firstName, lastName: s.lastName, year, reserved }));
    if (own) taken.add(own);
    out.push({
      type: "STAFF", id: s.id, name: `${s.firstName || ""} ${s.lastName || ""}`.trim(),
      email, emailGenerated: !own, phone: s.phone || "", role: roleFromDesignation(designation),
      designation: designation || "Staff", employeeId: s.employeeId || "",
    });
  }

  return out.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
};
