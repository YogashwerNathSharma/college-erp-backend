import { Response } from "express";
import {
  getMyClassSubjectsService,
  getMyClassRosterForChapterTestService,
  getMyChapterTestHistoryService,
  bulkSaveChapterTestService,
} from "./chapterTest.service";

export const getMyClassSubjectsController = async (req: any, res: Response) => {
  try {
    const data = await getMyClassSubjectsService(req.user, req.academicYearId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const getMyChapterTestHistoryController = async (req: any, res: Response) => {
  try {
    const data = await getMyChapterTestHistoryService(req.user, req.academicYearId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const getMyClassRosterForChapterTestController = async (req: any, res: Response) => {
  try {
    const { subjectId, chapterName, testDate } = req.query;
    const data = await getMyClassRosterForChapterTestService(
      req.user,
      req.academicYearId,
      subjectId as string,
      chapterName as string | undefined,
      testDate as string | undefined
    );
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const bulkSaveChapterTestController = async (req: any, res: Response) => {
  try {
    const data = await bulkSaveChapterTestService(req.user, req.academicYearId, req.body);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};
