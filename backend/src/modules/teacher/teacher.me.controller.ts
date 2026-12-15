import { Request, Response } from "express";
import prisma from "../../utils/prisma";
import { uploadToCloudinary } from "../../config/cloudinary";
import { upload } from "./teacher.controller";

//////////////////////////////////////////////////////
// Logged-in TEACHER's own photo.
// The Teacher record is matched by the login user's email (same rule as
// getTeacherStudentScope), so a teacher can only read/update their own photo.
//////////////////////////////////////////////////////

const findMyTeacher = async (req: Request) => {
  const user = (req as any).user;
  const tenantId = (req as any).tenantId || user?.tenantId;
  const academicYearId = (req as any).academicYearId || (req.query.academicYearId as string | undefined);
  if (!user || user.role !== "TEACHER" || !tenantId) return { error: 403 as const };

  const login = await prisma.user.findFirst({
    where: { id: user.userId, tenantId },
    select: { email: true },
  });
  if (!login?.email) return { error: 404 as const };

  const teacher = await prisma.teacher.findFirst({
    where: {
      email: { equals: login.email, mode: "insensitive" },
      tenantId,
      ...(academicYearId ? { academicYearId } : {}),
      isDeleted: false,
    },
    select: { id: true, photoUrl: true },
  });
  if (!teacher) return { error: 404 as const };
  return { teacher };
};

// GET /api/teacher/me/photo
export const getMyPhoto = async (req: Request, res: Response) => {
  try {
    const found = await findMyTeacher(req);
    if ("error" in found) {
      return res.status(found.error).json({ success: false, message: "Teacher record not found" });
    }
    return res.json({ success: true, data: { photoUrl: found.teacher.photoUrl || null } });
  } catch (error: any) {
    console.error("GET MY PHOTO ERROR", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to load photo" });
  }
};

// POST /api/teacher/me/photo  (multipart field: photo)
export const uploadMyPhoto = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No photo file provided" });
    }
    const found = await findMyTeacher(req);
    if ("error" in found) {
      return res.status(found.error).json({ success: false, message: "Teacher record not found" });
    }

    const photoUrl = await uploadToCloudinary(req.file.buffer, "teachers");
    await prisma.teacher.update({ where: { id: found.teacher.id, tenantId: found.teacher.tenantId }, data: { photoUrl } });

    return res.json({ success: true, data: { photoUrl } });
  } catch (error: any) {
    console.error("TEACHER PHOTO ERROR", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to update photo" });
  }
};

export { upload };
