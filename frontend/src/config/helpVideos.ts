// ═══════════════════════════════════════════════════════════════════════
// 🎥 Contextual Help Videos Config (Per-Dashboard Tutorials)
//
// How to add a video:
//   Paste ANY YouTube URL into `youtubeUrl` (supports watch?v=, youtu.be/,
//   shorts/, or embed/). When empty (""), clicking shows a clean
//   "Coming soon" notice with a button to open your YouTube channel.
//
// Replace YOUTUBE_CHANNEL_URL below with your real channel URL once ready.
// ═══════════════════════════════════════════════════════════════════════

export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com";

export interface HelpVideoItem {
  id: string;
  /** Problem-first title shown inside the ? Help dropdown */
  problem: string;
  /** Optional short duration badge (e.g. "2:15") */
  duration?: string;
  /** Full YouTube video URL (leave "" until uploaded) */
  youtubeUrl: string;
  /** Optional quick tag (e.g. "Setup", "Fix", "How-to") */
  tag?: string;
}

export interface DashboardHelpGroup {
  /** Friendly dashboard name shown at the top of the Help menu */
  title: string;
  /** Route prefixes that match this help group (longest match wins) */
  matchPaths: string[];
  /** Problem-based tutorial videos for this dashboard */
  videos: HelpVideoItem[];
}

export const DASHBOARD_HELP_GROUPS: DashboardHelpGroup[] = [
  {
    title: "Main Dashboard",
    matchPaths: ["/dashboard", "/workspace"],
    videos: [
      { id: "dash-resize", problem: "Dashboard cards drag, drop aur resize kaise karein?", duration: "1:45", tag: "How-to", youtubeUrl: "" },
      { id: "dash-theme", problem: "30 Desktop styles aur Theme kaise change karein?", duration: "1:20", tag: "Design", youtubeUrl: "" },
      { id: "dash-reset", problem: "Layout bigad gaya? Default Reset kaise karein?", duration: "0:50", tag: "Fix", youtubeUrl: "" },
      { id: "dash-shortcuts", problem: "Ctrl+K Search aur F2/F3/F4 shortcuts ka use kaise karein?", duration: "1:30", tag: "Tips", youtubeUrl: "" },
      { id: "dash-live", problem: "Live update failed / Network Error aaye to kya karein?", duration: "1:15", tag: "Fix", youtubeUrl: "" },
    ],
  },
  {
    title: "Fees & Collection Dashboard",
    matchPaths: ["/fees", "/fee-emi", "/accountant"],
    videos: [
      { id: "fee-collect", problem: "Student ki Fee collect aur Receipt print kaise karein?", duration: "2:10", tag: "How-to", youtubeUrl: "" },
      { id: "fee-structure", problem: "Fee Head aur Fee Structure setup nahi ho raha?", duration: "3:00", tag: "Setup", youtubeUrl: "" },
      { id: "fee-overdue", problem: "Due / Overdue parents ko WhatsApp reminder kaise bhejein?", duration: "1:25", tag: "How-to", youtubeUrl: "" },
      { id: "fee-discount", problem: "Discount, Sibling concession ya Late Fine kaise lagayein?", duration: "2:00", tag: "How-to", youtubeUrl: "" },
      { id: "fee-reprint", problem: "Purani Receipt kaise dhundhein aur reprint karein?", duration: "1:05", tag: "Fix", youtubeUrl: "" },
    ],
  },
  {
    title: "Students & Admissions Dashboard",
    matchPaths: ["/student-dashboard", "/students", "/admission", "/enquiry"],
    videos: [
      { id: "stu-admission", problem: "New Admission form kaise bharein aur ID kaise banayein?", duration: "2:40", tag: "How-to", youtubeUrl: "" },
      { id: "stu-import", problem: "Excel se bulk students import karne mein error aa raha hai?", duration: "3:15", tag: "Fix", youtubeUrl: "" },
      { id: "stu-promote", problem: "Students ko next Class / Session mein Promote kaise karein?", duration: "2:20", tag: "How-to", youtubeUrl: "" },
      { id: "stu-tc", problem: "TC / Transfer Certificate aur ID Card kaise generate karein?", duration: "1:50", tag: "How-to", youtubeUrl: "" },
      { id: "stu-photo", problem: "Student photo upload nahi ho rahi / nahi dikh rahi?", duration: "1:10", tag: "Fix", youtubeUrl: "" },
    ],
  },
  {
    title: "Attendance Dashboard",
    matchPaths: ["/attendance-dashboard", "/attendance"],
    videos: [
      { id: "att-mark", problem: "Daily Class Attendance jaldi kaise mark karein?", duration: "1:30", tag: "How-to", youtubeUrl: "" },
      { id: "att-edit", problem: "Galat attendance lag gayi? Edit / Update kaise karein?", duration: "1:10", tag: "Fix", youtubeUrl: "" },
      { id: "att-report", problem: "Monthly & Shortage (<75%) report kaise download karein?", duration: "1:45", tag: "Report", youtubeUrl: "" },
      { id: "att-alert", problem: "Absent student ke parent ko alert kaise jayega?", duration: "1:20", tag: "Setup", youtubeUrl: "" },
    ],
  },
  {
    title: "Exams & Results Dashboard",
    matchPaths: ["/exam-dashboard", "/exams", "/grade-settings", "/exam-reports", "/exam-seating-plan", "/exam-admit-card"],
    videos: [
      { id: "exm-create", problem: "Naya Exam aur Grade system kaise setup karein?", duration: "2:30", tag: "Setup", youtubeUrl: "" },
      { id: "exm-marks", problem: "Marks Entry / Excel import mein mismatch aa raha hai?", duration: "2:50", tag: "Fix", youtubeUrl: "" },
      { id: "exm-publish", problem: "Ended exams ke Result publish kaise karein?", duration: "1:15", tag: "How-to", youtubeUrl: "" },
      { id: "exm-report-card", problem: "Report Card & Bulk PDF print kaise nikaalein?", duration: "2:05", tag: "How-to", youtubeUrl: "" },
      { id: "exm-admit", problem: "Admit Card aur Seating Plan kaise banayein?", duration: "1:40", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Teachers & HR Dashboard",
    matchPaths: ["/teacher-dashboard", "/teachers", "/hr", "/teacher-"],
    videos: [
      { id: "tch-add", problem: "Teacher add karke Class / Subject assign kaise karein?", duration: "2:15", tag: "Setup", youtubeUrl: "" },
      { id: "tch-salary", problem: "Monthly Salary / Payroll generate kaise karein?", duration: "2:45", tag: "How-to", youtubeUrl: "" },
      { id: "tch-leave", problem: "Leave request approve ya reject kaise karein?", duration: "1:00", tag: "How-to", youtubeUrl: "" },
      { id: "tch-login", problem: "Teacher portal login ka password reset kaise karein?", duration: "1:10", tag: "Fix", youtubeUrl: "" },
    ],
  },
  {
    title: "Library Dashboard",
    matchPaths: ["/library"],
    videos: [
      { id: "lib-add", problem: "Books add aur Barcode generate kaise karein?", duration: "2:00", tag: "Setup", youtubeUrl: "" },
      { id: "lib-issue", problem: "Book issue, return aur overdue fine kaise calculate karein?", duration: "1:45", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Transport Dashboard",
    matchPaths: ["/transport"],
    videos: [
      { id: "trp-route", problem: "Bus Route, Stop aur Vehicle kaise add karein?", duration: "2:10", tag: "Setup", youtubeUrl: "" },
      { id: "trp-assign", problem: "Student ko Bus route aur Transport fee kaise lagayein?", duration: "1:35", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Finance & Accounts Dashboard",
    matchPaths: ["/finance"],
    videos: [
      { id: "fin-ledger", problem: "Income & Expense entry aur Ledger report kaise dekhein?", duration: "2:20", tag: "How-to", youtubeUrl: "" },
      { id: "fin-heads", problem: "Naye Finance Heads kaise create karein?", duration: "1:20", tag: "Setup", youtubeUrl: "" },
    ],
  },
  {
    title: "Inventory & Assets Dashboard",
    matchPaths: ["/inventory"],
    videos: [
      { id: "inv-stock", problem: "Stock add, issue aur Supplier entry kaise karein?", duration: "2:05", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Gate Pass & Visitors Dashboard",
    matchPaths: ["/gate-pass"],
    videos: [
      { id: "gp-issue", problem: "Visitor ya Early-Pickup Gate Pass kaise approve karein?", duration: "1:15", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Events & Calendar Dashboard",
    matchPaths: ["/events", "/academic-calendar"],
    videos: [
      { id: "evt-create", problem: "Event aur Academic Holiday Calendar kaise banayein?", duration: "1:30", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Help Desk Dashboard",
    matchPaths: ["/helpdesk"],
    videos: [
      { id: "hd-ticket", problem: "Support ticket raise aur track kaise karein?", duration: "1:20", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Audit & Security Dashboard",
    matchPaths: ["/audit", "/backup"],
    videos: [
      { id: "aud-log", problem: "Kis user ne kya change kiya — Audit Log kaise dekhein?", duration: "1:30", tag: "How-to", youtubeUrl: "" },
      { id: "aud-bkp", problem: "Data Backup lene aur restore karne ka sahi tareeka", duration: "2:10", tag: "Safety", youtubeUrl: "" },
    ],
  },
  {
    title: "Scheduler & Automation Dashboard",
    matchPaths: ["/scheduler", "/workflow", "/dashboard-builder"],
    videos: [
      { id: "sch-task", problem: "Auto reminders & scheduled tasks kaise set karein?", duration: "2:00", tag: "Setup", youtubeUrl: "" },
      { id: "db-custom", problem: "Custom Dashboard widget kaise banayein?", duration: "2:30", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Super Admin Dashboard",
    matchPaths: ["/super-admin", "/tenants", "/subscriptions"],
    videos: [
      { id: "sa-tenant", problem: "Naya School / Coaching / College / University tenant kaise banayein?", duration: "2:50", tag: "Setup", youtubeUrl: "" },
      { id: "sa-modules", problem: "Tenant ke modules ON/OFF aur Recommended template kaise lagayein?", duration: "1:45", tag: "Setup", youtubeUrl: "" },
      { id: "sa-plan", problem: "Subscription plan / 14-day Trial issue fix kaise karein?", duration: "1:30", tag: "Fix", youtubeUrl: "" },
    ],
  },
  {
    title: "Coaching Modules (CRM / LMS / CBT)",
    matchPaths: ["/leads", "/batch-ops", "/lms", "/cbt-omr", "/study-materials", "/faculty-payouts"],
    videos: [
      { id: "co-crm", problem: "Lead capture se Demo & Admission convert kaise karein?", duration: "2:40", tag: "How-to", youtubeUrl: "" },
      { id: "co-lms", problem: "Batch mein Live / Recorded Lecture aur DPP kaise daalein?", duration: "2:15", tag: "How-to", youtubeUrl: "" },
      { id: "co-cbt", problem: "Online CBT / OMR Test create aur rank list kaise nikaalein?", duration: "3:00", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "College & University Modules",
    matchPaths: ["/departments", "/merit-admissions", "/cbcs-curriculum", "/course-registrations", "/placements", "/scholarships", "/alumni", "/research-publications"],
    videos: [
      { id: "cu-dept", problem: "Department / Program / Semester setup kaise karein?", duration: "2:25", tag: "Setup", youtubeUrl: "" },
      { id: "cu-merit", problem: "Merit list aur Course Registration kaise chalayein?", duration: "2:40", tag: "How-to", youtubeUrl: "" },
      { id: "cu-tpo", problem: "Placement drive aur eligibility filter kaise lagayein?", duration: "2:10", tag: "How-to", youtubeUrl: "" },
    ],
  },
  {
    title: "Academic Setup & Settings",
    matchPaths: ["/academic-setup", "/academic-years", "/classes", "/sections", "/subjects", "/settings", "/masters"],
    videos: [
      { id: "set-year", problem: "Academic Year, Class/Batch aur Section setup kaise karein?", duration: "2:15", tag: "Setup", youtubeUrl: "" },
      { id: "set-roles", problem: "Staff Roles & Permissions kaise control karein?", duration: "2:00", tag: "Security", youtubeUrl: "" },
    ],
  },
];

const GENERAL_HELP_GROUP: DashboardHelpGroup = {
  title: "General ERP Tutorials",
  matchPaths: [],
  videos: [
    { id: "gen-start", problem: "ERP Quick Start Guide — Pehle din kya setup karein?", duration: "3:30", tag: "Setup", youtubeUrl: "" },
    { id: "gen-search", problem: "Koi bhi module ya student Ctrl+K se kaise dhundhein?", duration: "1:00", tag: "Tips", youtubeUrl: "" },
    { id: "gen-mobile", problem: "Mobile view & Teacher/Parent portal kaise use karein?", duration: "2:20", tag: "How-to", youtubeUrl: "" },
  ],
};

/** Finds the best matching tutorial group for the active route pathname. */
export function getHelpGroupForPath(pathname: string): DashboardHelpGroup {
  let bestGroup: DashboardHelpGroup | null = null;
  let bestLen = -1;

  for (const group of DASHBOARD_HELP_GROUPS) {
    for (const prefix of group.matchPaths) {
      if (
        pathname === prefix ||
        pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`) ||
        pathname.startsWith(prefix)
      ) {
        if (prefix.length > bestLen) {
          bestLen = prefix.length;
          bestGroup = group;
        }
      }
    }
  }

  return bestGroup || GENERAL_HELP_GROUP;
}

/** Converts any YouTube watch/short/share URL to an embeddable iframe URL. */
export function toYouTubeEmbedUrl(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match?.[1]) {
      return `https://www.youtube.com/embed/${match[1]}?autoplay=1&rel=0`;
    }
  }
  return null;
}
