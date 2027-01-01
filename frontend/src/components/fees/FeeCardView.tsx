import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config/api';
import FeeCardPrint, { FeeCardData } from '../print/FeeCardPrint';

//////////////////////////////////////////////////////
// 🧾 FEE CARD VIEW — shared "View / Print Fee Card" widget
// Drop this into ANY portal (Student, Teacher, Principal, Founder) that already
// knows a student's enrollmentId. It fetches the same data the Fee Collection
// page uses (permission-gated by "fees.view" on the backend) and renders the
// printable Fee Card. No new backend endpoint needed.
//////////////////////////////////////////////////////

const API = `${API_BASE_URL}/api`;

interface FeeCardViewProps {
  enrollmentId: string;
  /** Called if the current user's role isn't allowed to view this (403 from backend) */
  onForbidden?: () => void;
}

export default function FeeCardView({ enrollmentId, onForbidden }: FeeCardViewProps) {
  const [data, setData] = useState<FeeCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await axios.get(`${API}/fees/collection/student/${enrollmentId}`);
        if (cancelled) return;
        const student = res.data.student;
        const fees = res.data.fees || [];
        const summary = res.data.summary || {};
        setData({
          studentName: student?.name || '',
          admissionNo: student?.admissionNo || '',
          fatherName: student?.fatherName || '',
          class: student?.class || '',
          section: student?.section || '',
          session: student?.session || '',
          asOnDate: new Date().toISOString(),
          totalFee: Math.round(summary.totalNet ?? summary.totalAmount ?? 0),
          totalPaid: Math.round(summary.totalPaid ?? 0),
          totalDiscount: Math.round(summary.totalDiscount ?? 0),
          balance: Math.round(summary.totalBalance ?? 0),
          installments: fees.map((f: any) => ({
            installmentNo: f.installmentNo,
            dueDate: f.dueDate,
            netAmount: f.netAmount,
            paidAmount: f.paidAmount,
            balanceAmount: f.balanceAmount,
            status: f.status,
          })),
        });
      } catch (e: any) {
        if (cancelled) return;
        if (e?.response?.status === 403) {
          setError("You don't have permission to view this student's fee card");
          onForbidden?.();
        } else {
          setError(e?.response?.data?.error || 'Could not load the fee card');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enrollmentId]);

  if (loading) return <p className="text-sm text-slate-400 py-4">Loading fee card...</p>;
  if (error) return <p className="text-sm text-red-600 py-4">{error}</p>;
  if (!data) return null;

  return <FeeCardPrint data={data} />;
}
