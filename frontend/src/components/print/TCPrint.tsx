import PrintLayout from './PrintLayout';
import { formatIndianDate, formatIndianDateLong, dateToWords } from '../../utils/printHelper';
import { useInstitutionTerminology } from '../../hooks/useInstitutionTerminology';

//////////////////////////////////////////////////////
// 📜 TRANSFER CERTIFICATE PRINT
// Matches the school's official printed TC layout:
// letterhead, numbered fields with underlined blanks,
// certification line and Principal signature with seal.
// YN-UDP template slot: "transfer-certificate"
//////////////////////////////////////////////////////

export interface TCData {
  /** TC serial number */
  tcNo: string;
  /** Book/register number */
  bookNo?: string;
  /** Date of issue */
  date: string;
  /** Student details */
  studentName: string;
  fatherName: string;
  motherName: string;
  /** Date of birth */
  dob: string;
  /** Date of birth in words (auto-generated if not provided) */
  dobInWords?: string;
  /** Nationality */
  nationality?: string;
  /** Religion / Caste */
  religion?: string;
  caste?: string;
  category?: string;
  /** Whether the candidate belongs to Scheduled Caste / Scheduled Tribe */
  belongsToSCST?: string;
  /** Aadhar number (optional) */
  aadharNo?: string;
  /** Permanent Education Number */
  pen?: string;
  /** Admission details */
  admissionNo: string;
  admissionDate: string;
  admissionClass?: string;
  dateOfFirstAdmission?: string;
  /** Class at time of leaving */
  class: string;
  /** Whether promoted to next class */
  promotedTo?: string;
  promotedToClass?: string;
  /** Academic info */
  academicYear?: string;
  lastExamPassed?: string;
  examYear?: string;
  /** Attendance */
  totalWorkingDays?: number | string;
  totalPresent?: number | string;
  /** Attendance dates */
  lastAttendance: string;
  /** Behavior */
  conduct: string;
  character?: string;
  /** Reason */
  reason: string;
  /** Fee status */
  feePaidTill: string;
  /** Concession / Scholarship */
  concession?: string;
  /** Games / Extra-curricular */
  games?: string;
  /** NCC / Scouts */
  ncc?: string;
  /** General remarks */
  remarks: string;
  /** Whether student belongs to BPL */
  bpl?: string;
  /** Migration status */
  migrationCert?: string;
  /** Date of application for the certificate */
  dateOfApplication?: string;
}

interface TCPrintProps {
  data: TCData;
  showControls?: boolean;
  mode?: 'preview' | 'print';
  templateId?: string;
  /** School affiliation number */
  affiliationNo?: string;
  /** Board name (e.g., 'U.P. Board' or 'CBSE') */
  boardName?: string;
}

export default function TCPrint({
  data,
  showControls = true,
  mode = 'preview',
  templateId,
  affiliationNo,
  boardName,
}: TCPrintProps) {
  const term = useInstitutionTerminology();
  const dobWords = data.dobInWords || dateToWords(data.dob);
  const blank = () => '……………………';

  const templateData = {
    tc_no: data.tcNo,
    book_no: data.bookNo || '',
    student_name: data.studentName,
    father_name: data.fatherName,
    mother_name: data.motherName,
    dob: data.dob,
    dob_in_words: dobWords,
    admission_no: data.admissionNo,
    class_name: data.class,
    conduct: data.conduct,
    reason: data.reason,
    date: data.date,
  };

  // Numbered fields — mirrors the school's official printed TC layout
  const tcRows: Array<{ label: string; value: string; sub?: boolean }> = [
    { label: 'Name of Student', value: data.studentName || blank() },
    { label: "Father's / Guardian's Name", value: data.fatherName || blank() },
    { label: "Mother's Name", value: data.motherName || blank() },
    { label: 'Nationality', value: data.nationality || 'Indian' },
    { label: 'Whether the candidate belongs to Scheduled Caste or Scheduled Tribe', value: data.belongsToSCST || 'No' },
    { label: 'Date of First Admission in the school', value: `${formatIndianDate(data.dateOfFirstAdmission || data.admissionDate) || blank()}    Class: ${data.admissionClass || blank()}` },
    { label: 'Date of Birth according to Admission Register (in figures)', value: formatIndianDate(data.dob) || blank() },
    { label: '( in words )', value: dobWords || blank(), sub: true },
    { label: 'Class in which the student last studied (in figures)', value: data.class || blank() },
    { label: 'Whether qualified for promotion to the higher class', value: data.promotedTo || 'Yes' },
    { label: 'If so, to which class (in figures)', value: data.promotedToClass || blank(), sub: true },
    { label: 'Total no. of working days', value: data.totalWorkingDays != null ? String(data.totalWorkingDays) : blank() },
    { label: 'Total no. of days student attended', value: data.totalPresent != null ? String(data.totalPresent) : blank() },
    { label: 'General Conduct', value: data.character || data.conduct || 'Good' },
    { label: 'Last date of school attend', value: formatIndianDate(data.lastAttendance) || blank() },
    { label: 'Date of application for certificate', value: formatIndianDate(data.dateOfApplication) || blank() },
    { label: 'Date of issue of certificate', value: formatIndianDate(data.date) || blank() },
    { label: 'Reason for leaving the school', value: data.reason || blank() },
  ];

  return (
    <PrintLayout
      title="Transfer Certificate"
      subtitle={boardName ? `(Affiliated to ${boardName})` : undefined}
      templateSlot="transfer-certificate"
      templateId={templateId}
      templateData={templateData}
      orientation="portrait"
      showControls={showControls}
      mode={mode}
      showFooter={true}
      titleCase="none"
      affiliationNo={affiliationNo}
      qrData={`TC:${data.tcNo}|${data.studentName}|${data.admissionNo}`}
    >
      <div style={{ fontFamily: "Calibri, Arial, sans-serif", fontSize: '11.5px', lineHeight: 1.5 }}>
        {/* Affiliation / Admission No. row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '8px' }}>
          <div><strong>Affiliation No.</strong> {affiliationNo || blank()}</div>
          <div><strong>Admission No.</strong> {data.admissionNo || blank()}</div>
        </div>

        {/* PEN */}
        <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '14px' }}>
          PEN:- {data.pen || ''}
        </div>

        {/* TC & Book Numbers */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '9.5px', color: '#555' }}>
          <div><strong>TC No.:</strong> {data.tcNo}</div>
          {data.bookNo && <div><strong>Book No.:</strong> {data.bookNo}</div>}
          <div><strong>Date:</strong> {formatIndianDateLong(data.date)}</div>
        </div>

        {/* Numbered field rows with underlined blanks */}
        {(() => {
          let n = 0;
          return tcRows.map((row, idx) => {
            if (!row.sub) n += 1;
            return (
              <div key={idx} style={{ display: 'flex', marginBottom: '11px', marginLeft: row.sub ? '22px' : 0, pageBreakInside: 'avoid' }}>
                <span style={{ width: '22px', flexShrink: 0 }}>{row.sub ? '' : `${n}.`}</span>
                <span style={{ flexShrink: 0 }}>{row.label}</span>
                <span style={{
                  flex: 1,
                  borderBottom: '1px solid #000',
                  fontWeight: 700,
                  marginLeft: '6px',
                  paddingLeft: '6px',
                }}>
                  {row.value}
                </span>
              </div>
            );
          });
        })()}

        {/* Certification */}
        <div style={{ marginTop: '10px', fontSize: '11.5px' }}>
          This is certify that above information is given as per the Admission Register.
        </div>

        {/* Signature */}
        <div style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: '46px',
        }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '11px', fontWeight: 700 }}>Principal</div>
            <div style={{ fontSize: '9.5px', color: '#666', marginTop: '2px' }}>(with seal impression)</div>
          </div>
        </div>
      </div>
    </PrintLayout>
  );
}
