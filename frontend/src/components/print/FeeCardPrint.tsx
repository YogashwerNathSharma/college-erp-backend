import PrintLayout from './PrintLayout';
import { formatIndianDate } from '../../utils/printHelper';

//////////////////////////////////////////////////////
// 🧾 FEE CARD PRINT — Cumulative Fee Status Card
// Unlike FeeReceiptPrint (one payment's receipt), this shows the student's
// OVERALL fee standing (total fee, total paid, balance, per-installment status)
// — the document parents usually ask for as "proof of fees paid so far".
//////////////////////////////////////////////////////

export interface FeeCardInstallment {
  installmentNo: number;
  dueDate: string;
  netAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: string; // PENDING | PARTIAL | PAID | OVERDUE
}

export interface FeeCardData {
  studentName: string;
  admissionNo: string;
  fatherName: string;
  class: string;
  section: string;
  session: string;
  asOnDate: string; // date the card is generated/printed on
  totalFee: number;
  totalPaid: number;
  totalDiscount: number;
  balance: number;
  installments: FeeCardInstallment[];
}

interface FeeCardPrintProps {
  data: FeeCardData;
  showControls?: boolean;
  mode?: 'preview' | 'print';
}

const statusColor: Record<string, string> = {
  PAID: '#22543d',
  PARTIAL: '#975a16',
  PENDING: '#744210',
  OVERDUE: '#c53030',
};

export default function FeeCardPrint({ data, showControls = true, mode = 'preview' }: FeeCardPrintProps) {
  return (
    <PrintLayout
      title="Fee Status Card"
      templateSlot="fee-card"
      orientation="portrait"
      showControls={showControls}
      mode={mode}
      showHeader={true}
      showFooter={true}
    >
      <div style={{ fontFamily: "'Segoe UI', Arial, sans-serif", fontSize: '10pt' }}>
        <div style={{ border: '1pt solid #ccc', padding: '4mm', borderRadius: '2pt' }}>
          {/* Date line — the "FEE STATUS CARD" title itself is already shown once,
              in the page header above (PrintLayout's title) — no need to repeat it here. */}
          <div style={{ textAlign: 'center', marginBottom: '4mm' }}>
            <div style={{ fontSize: '8.5pt', color: '#666' }}>As on {formatIndianDate(data.asOnDate)}</div>
          </div>

          {/* Student details */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '1mm 4mm',
              marginBottom: '4mm',
              fontSize: '9.5pt',
              padding: '2mm 3mm',
              background: '#f8fafc',
              borderRadius: '2pt',
            }}
          >
            <div><strong>Name:</strong> {data.studentName}</div>
            <div><strong>Adm. No:</strong> {data.admissionNo}</div>
            <div><strong>Class:</strong> {data.class} - {data.section}</div>
            <div><strong>Father:</strong> {data.fatherName}</div>
            <div><strong>Session:</strong> {data.session}</div>
          </div>

          {/* Summary boxes */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '2mm', marginBottom: '4mm' }}>
            {[
              { label: 'Total Fee', value: data.totalFee, color: '#1a365d' },
              { label: 'Total Paid', value: data.totalPaid, color: '#22543d' },
              { label: 'Discount', value: data.totalDiscount, color: '#2b6cb0' },
              {
                label: data.balance < 0 ? 'Advance' : 'Balance Due',
                value: Math.abs(data.balance),
                color: data.balance < 0 ? '#22543d' : '#c53030',
              },
            ].map((box, i) => (
              <div
                key={i}
                style={{
                  border: '1pt solid #e2e8f0',
                  borderRadius: '2pt',
                  padding: '2mm',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '7.5pt', color: '#666' }}>{box.label}</div>
                <div style={{ fontSize: '10.5pt', fontWeight: 700, color: box.color }}>
                  ₹{box.value.toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>

          {/* Per-installment status table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt', marginBottom: '3mm' }}>
            <thead>
              <tr style={{ background: '#f0f4f8' }}>
                <th style={{ border: '1pt solid #333', padding: '3pt 6pt' }}>Inst. #</th>
                <th style={{ border: '1pt solid #333', padding: '3pt 6pt' }}>Due Date</th>
                <th style={{ border: '1pt solid #333', padding: '3pt 6pt', textAlign: 'right' }}>Amount (₹)</th>
                <th style={{ border: '1pt solid #333', padding: '3pt 6pt', textAlign: 'right' }}>Paid (₹)</th>
                <th style={{ border: '1pt solid #333', padding: '3pt 6pt' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.installments.map((inst) => (
                <tr key={inst.installmentNo}>
                  <td style={{ border: '1pt solid #333', padding: '3pt 6pt', textAlign: 'center' }}>{inst.installmentNo}</td>
                  <td style={{ border: '1pt solid #333', padding: '3pt 6pt', textAlign: 'center' }}>
                    {formatIndianDate(inst.dueDate)}
                  </td>
                  <td style={{ border: '1pt solid #333', padding: '3pt 6pt', textAlign: 'right' }}>
                    {inst.netAmount.toLocaleString('en-IN')}
                  </td>
                  <td style={{ border: '1pt solid #333', padding: '3pt 6pt', textAlign: 'right' }}>
                    {inst.paidAmount.toLocaleString('en-IN')}
                  </td>
                  <td
                    style={{
                      border: '1pt solid #333',
                      padding: '3pt 6pt',
                      textAlign: 'center',
                      fontWeight: 600,
                      color: statusColor[inst.status] || '#333',
                    }}
                  >
                    {inst.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Signature */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8mm' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ borderTop: '1pt solid #333', width: '40mm', margin: '0 auto 2pt' }}></div>
              <div style={{ fontSize: '9pt', fontWeight: 500 }}>Accounts Office</div>
            </div>
          </div>

          <div style={{ marginTop: '4mm', fontSize: '7.5pt', color: '#666', fontStyle: 'italic' }}>
            This card reflects the fee status as on the date printed above. For a full transaction
            history, request the Student Fee Ledger from the accounts office.
          </div>
        </div>
      </div>
    </PrintLayout>
  );
}
