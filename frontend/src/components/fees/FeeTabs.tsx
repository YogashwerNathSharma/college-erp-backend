import React from "react";
import { NavLink } from "react-router-dom";

// Same paths and labels as the sidebar "Fees" group (sidebar is NOT changed).
const FEE_TABS = [
  { name: "Collection", path: "/fees/collection" },
  { name: "Fee Heads", path: "/fees/heads" },
  { name: "Fee Structure", path: "/fees/structures" },
  { name: "Assign Fee", path: "/fees/assign" },
  { name: "Discounts", path: "/fees/discounts" },
  { name: "Fine Rules", path: "/fees/fine-rules" },
  { name: "Reports", path: "/fees/reports" },
  { name: "Receipts", path: "/fees/receipts" },
  { name: "Student Ledger", path: "/fees/ledger" },
];

export default function FeeTabs({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-4 md:p-6 pb-0">
      <nav className="mb-4 flex flex-wrap gap-2 border-b border-gray-200 dark:border-slate-700 pb-2">
        {FEE_TABS.map((t) => (
          <NavLink
            key={t.path}
            to={t.path}
            className={({ isActive }) =>
              `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-slate-800 dark:text-gray-300 dark:hover:bg-slate-700"
              }`
            }
          >
            {t.name}
          </NavLink>
        ))}
      </nav>
      {children}
    </div>
  );
}
