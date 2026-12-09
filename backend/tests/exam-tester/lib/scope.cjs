"use strict";
// Which files belong to the exam module. Edit these lists if you add files.
const { walk, abs, exists } = require("./util.cjs");

const BACKEND_DIRS = ["backend/src/modules/exam", "backend/src/modules/grade"];
const BACKEND_FILES = [
  "backend/src/modules/reports/report-card-pdf.service.ts",
  "backend/src/modules/reports/report-card-pdf.controller.ts",
];
const FRONTEND_DIRS = ["frontend/src/pages/exams"];
const FRONTEND_FILES = [
  "frontend/src/pages/teacher-portal/MarksEntryPage.tsx",
  "frontend/src/pages/teacher-portal/TeacherMarksRegister.tsx",
  "frontend/src/components/print/ReportCardPrint.tsx",
  "frontend/src/pages/reports/ReportCardPDFPage.tsx",
  "frontend/src/pages/parent-portal/ParentResultsPage.tsx",
  "frontend/src/pages/students/StudentReportCardPage.tsx",
  "frontend/src/pages/students/AssignHousePage.tsx",
  "student-portal/src/pages/MyResults.tsx",
  "shared/src/types/exam.types.ts",
];

// Route files + where app.ts mounts them. `only` keeps just exam-related routes.
const ROUTE_FILES = [
  { file: "backend/src/modules/exam/exam.routes.ts", mount: "/api/exam" },
  { file: "backend/src/modules/grade/grade.routes.ts", mount: "/api/grade" },
  { file: "backend/src/modules/reports/report.routes.ts", mount: "/api/report", only: /report-card|exams/ },
];

const APP_TSX = "frontend/src/App.tsx";
const API_PREFIXES = ["/api/exam", "/api/grade", "/api/report"];

const CODE_EXTS = [".ts", ".tsx", ".js", ".jsx", ".cjs"];

function backendScope() {
  const files = [];
  for (const d of BACKEND_DIRS) files.push(...walk(abs(d), [".ts"]));
  for (const f of BACKEND_FILES) if (exists(abs(f))) files.push(abs(f));
  return [...new Set(files)];
}
function frontendScope() {
  const files = [];
  for (const d of FRONTEND_DIRS) files.push(...walk(abs(d), [".tsx", ".ts"]));
  for (const f of FRONTEND_FILES) if (exists(abs(f))) files.push(abs(f));
  return [...new Set(files)];
}
// Every source file in the repo — used to see if something is used anywhere.
function corpus() {
  const files = [];
  for (const d of ["backend/src", "frontend/src", "student-portal/src", "shared/src"]) files.push(...walk(abs(d), CODE_EXTS));
  return files;
}
function frontendCorpus() {
  const files = [];
  for (const d of ["frontend/src", "student-portal/src"]) files.push(...walk(abs(d), [".tsx", ".ts", ".jsx", ".js"]));
  return files;
}

module.exports = { ROUTE_FILES, APP_TSX, API_PREFIXES, backendScope, frontendScope, corpus, frontendCorpus };
