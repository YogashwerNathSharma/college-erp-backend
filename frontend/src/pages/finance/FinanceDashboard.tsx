import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  FiDollarSign,
  FiTrendingDown,
  FiTrendingUp,
  FiPackage,
  FiBookOpen,
  FiBarChart2,
  FiList,
} from "react-icons/fi";

// ═══════════════════════════════════════════════════════════════════════════
// FINANCE DASHBOARD — overview cards + quick links.
// Mirrors the summary-card style used by InventoryDashboard / FeeDashboardPage.
// ═══════════════════════════════════════════════════════════════════════════

interface DashboardData {
  totalIncome: number;
  feeCollectionTotal: number;
  otherIncomeTotal: number;
  totalExpense: number;
  netBalance: number;
  inventoryValue: number;
  inventoryStockValue: number;
  inventoryAssetValue: number;
}

const money = (n: number) => `₹ ${Math.round(n || 0).toLocaleString("en-IN")}`;

const Card: React.FC<{ title: string; value: string; icon: React.ReactNode; color: string }> = ({ title, value, icon, color }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex items-center gap-4">
    <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-white ${color}`}>{icon}</div>
    <div>
      <div className="text-xs text-gray-500 font-medium">{title}</div>
      <div className="text-xl font-bold text-gray-800">{value}</div>
    </div>
  </div>
);

const FinanceDashboard: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await axios.get("/api/finance/reports/dashboard");
        setData(res.data.data);
      } catch (error: any) {
        toast.error(error.response?.data?.message || "Failed to load finance dashboard");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Finance Overview</h1>
          <p className="text-sm text-gray-500">Income, expense and inventory valuation across the ERP</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-500">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <Card title="Total Income" value={money(data?.totalIncome || 0)} icon={<FiTrendingUp size={22} />} color="bg-green-500" />
            <Card title="Total Expense" value={money(data?.totalExpense || 0)} icon={<FiTrendingDown size={22} />} color="bg-red-500" />
            <Card
              title="Net Balance"
              value={money(data?.netBalance || 0)}
              icon={<FiDollarSign size={22} />}
              color={(data?.netBalance || 0) >= 0 ? "bg-blue-500" : "bg-orange-500"}
            />
            <Card title="Inventory Value" value={money(data?.inventoryValue || 0)} icon={<FiPackage size={22} />} color="bg-purple-500" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8 text-sm text-gray-600">
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
              Fee Collection: <span className="font-semibold text-gray-800">{money(data?.feeCollectionTotal || 0)}</span>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
              Other Income: <span className="font-semibold text-gray-800">{money(data?.otherIncomeTotal || 0)}</span>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-100">
              Stock Value: <span className="font-semibold text-gray-800">{money(data?.inventoryStockValue || 0)}</span> · Asset Value:{" "}
              <span className="font-semibold text-gray-800">{money(data?.inventoryAssetValue || 0)}</span>
            </div>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/finance/income" className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition flex items-center gap-3">
          <FiTrendingUp className="text-green-600" size={20} /> <span className="font-medium text-gray-700">Income Ledger</span>
        </Link>
        <Link to="/finance/expense" className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition flex items-center gap-3">
          <FiTrendingDown className="text-red-600" size={20} /> <span className="font-medium text-gray-700">Expense Ledger</span>
        </Link>
        <Link to="/finance/heads" className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition flex items-center gap-3">
          <FiList className="text-blue-600" size={20} /> <span className="font-medium text-gray-700">Finance Heads</span>
        </Link>
        <Link to="/finance/reports" className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition flex items-center gap-3">
          <FiBarChart2 className="text-purple-600" size={20} /> <span className="font-medium text-gray-700">Reports (Printable)</span>
        </Link>
      </div>
    </div>
  );
};

export default FinanceDashboard;
