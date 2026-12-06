import { Response } from "express";
import { getMyChapterTestsService } from "./chapterTest.service";

export const getMyChapterTestsController = async (req: any, res: Response) => {
  try {
    const data = await getMyChapterTestsService(req.user?.userId, req.tenantId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};
