// Creates the 7 real subscription plans directly in the database — no UI,
// no API round-trip. Safe to run more than once: it skips any plan whose
// slug already exists, so re-running after a partial failure won't create
// duplicates.
//
//   node seed-real-plans.js
//
// Safe to delete after use.
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();

const PLANS = [
  {
    name: "Starter Monthly",
    slug: "starter-monthly",
    description: "Small schools just getting started",
    price: 999,
    durationInDays: 30,
    maxStudents: 200,
    maxTeachers: 20,
    maxAdmins: 2,
    maxStorageInGB: 5,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management"],
    isPopular: false,
    isTrial: false,
  },
  {
    name: "Growth Monthly",
    slug: "growth-monthly",
    description: "For growing schools with more students and staff",
    price: 2999,
    durationInDays: 30,
    maxStudents: 1000,
    maxTeachers: 100,
    maxAdmins: 5,
    maxStorageInGB: 15,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management", "Exam & Results", "Timetable"],
    isPopular: true,
    isTrial: false,
  },
  {
    name: "Professional Monthly",
    slug: "professional-monthly",
    description: "Full-featured plan for large institutions, billed monthly",
    price: 6999,
    durationInDays: 30,
    maxStudents: 3000,
    maxTeachers: 300,
    maxAdmins: 10,
    maxStorageInGB: 30,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management", "Exam & Results", "Timetable", "Transport", "Hostel", "Library"],
    isPopular: false,
    isTrial: false,
  },
  {
    name: "Standard Yearly",
    slug: "standard-yearly",
    description: "Same as Professional, billed yearly at a discount",
    price: 69999,
    durationInDays: 365,
    maxStudents: 3000,
    maxTeachers: 300,
    maxAdmins: 10,
    maxStorageInGB: 30,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management", "Exam & Results", "Timetable", "Transport", "Hostel", "Library"],
    isPopular: false,
    isTrial: false,
  },
  {
    name: "Enterprise Yearly",
    slug: "enterprise-yearly",
    description: "For large universities and multi-campus institutions",
    price: 149999,
    durationInDays: 365,
    maxStudents: 10000,
    maxTeachers: 1000,
    maxAdmins: 25,
    maxStorageInGB: 100,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management", "Exam & Results", "Timetable", "Transport", "Hostel", "Library", "HR & Payroll", "API Access", "Priority Support"],
    isPopular: false,
    isTrial: false,
  },
  {
    name: "Lifetime Unlimited",
    slug: "lifetime-unlimited",
    description: "One-time payment, forever access, no renewal",
    price: 499999,
    durationInDays: 36500,
    maxStudents: 50000,
    maxTeachers: 5000,
    maxAdmins: 50,
    maxStorageInGB: 500,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management", "Exam & Results", "Timetable", "Transport", "Hostel", "Library", "HR & Payroll", "API Access", "Priority Support", "Dedicated Support", "White Labeling"],
    isPopular: false,
    isTrial: false,
  },
  {
    name: "Free Trial",
    slug: "free-trial-14-days",
    description: "14-day free trial with full features",
    price: 0,
    durationInDays: 14,
    maxStudents: 50,
    maxTeachers: 10,
    maxAdmins: 2,
    maxStorageInGB: 2,
    features: ["Student Management", "Teacher Management", "Attendance", "Fee Management", "Exam & Results"],
    isPopular: false,
    isTrial: true,
  },
];

(async () => {
  let created = 0, skipped = 0;
  for (const plan of PLANS) {
    const existing = await p.subscriptionPlan.findUnique({ where: { slug: plan.slug } });
    if (existing) {
      console.log(`SKIP (already exists): ${plan.name}`);
      skipped++;
      continue;
    }
    await p.subscriptionPlan.create({ data: plan });
    console.log(`CREATED: ${plan.name} — ₹${plan.price} / ${plan.durationInDays} days`);
    created++;
  }
  console.log(`\nDone. Created: ${created}, skipped (already existed): ${skipped}, total plans in list: ${PLANS.length}`);
  process.exit(0);
})().catch((err) => {
  console.error("ERROR:", err.message);
  process.exit(1);
});
