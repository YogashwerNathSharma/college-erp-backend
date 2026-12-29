// Implementation Blueprint v1.0 §2.4/§5.3/§6 — Fund Accounting manifest.
export const FUND_ACCOUNTING_MANIFEST = {
  slug: "fund-accounting",
  name: "Fund Accounting & Tenders",
  category: "University",
  icon: "Landmark",
  description: "Grant-based ledgers (UGC/DST/CSR), Utilization Certificates (UC), multi-campus chart of accounts, e-tendering/PR/PO/GRN, JRF/SRF stipends",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: ["college"],
  roles: ["ADMIN"],
} as const;
