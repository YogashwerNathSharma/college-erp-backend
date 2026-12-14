import { getFullUrl } from '../../utils/url';
import { useUrlFilters, useSmartBack } from "../../hooks/useUrlFilters";
import { AdmitCardDetail as SharedAdmitCardDetail, printAdmitCards, AdmitCardLayout } from '../../utils/admitCardPrint';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Loader2,
  Printer,
  Eye,
  X,
  CreditCard,
  RefreshCw,
  Trash2,
} from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════
interface Exam { id: string; name: string; className?: string; academicYearId?: string; }
interface ClassItem { id: string; name: string; }
interface AdmitCardItem {
  id: string;
  examId: string;
  studentId: string;
  student?: { id: string; name: string; rollNo: string; photoUrl?: string; fatherName?: string; className?: string; };
  rollNo: string;
  isGenerated: boolean;
}
type AdmitCardDetail = SharedAdmitCardDetail;

type PrintMode = 'single' | 'class' | 'school';



// ═══════════════════════════════════════════════════════════════════
const AdmitCardPage: React.FC = () => {
  const navigate = useNavigate();
  const { id: paramExamId } = useParams<{ id: string }>();
  const token = localStorage.getItem('token');
  const headers = { Authorization: `Bearer ${token}` };

  const [exams, setExams] = useState<Exam[]>([]);
  // Selected exam lives in the URL (?exam=..) — refresh / Back keeps it (audit 1.8).
  const [urlFilters, setUrlFilter, setUrlFilters] = useUrlFilters({ exam: "", classId: "", student: "" });
  const selectedExam = urlFilters.exam || paramExamId || "";
  const setSelectedExam = (v: string) => setUrlFilter("exam", v === paramExamId ? "" : v);
  const goBack = useSmartBack("/exams");
  const [admitCards, setAdmitCards] = useState<AdmitCardItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [printMode, setPrintMode] = useState<PrintMode>('school');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const selectedClass = urlFilters.classId;
  const setSelectedClass = (v: string) => setUrlFilter("classId", v);
  const selectedStudent = urlFilters.student;
  const setSelectedStudent = (v: string) => setUrlFilter("student", v);
  const [viewingCard, setViewingCard] = useState<AdmitCardDetail | null>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [bulkPrinting, setBulkPrinting] = useState(false);
  const [singlePrinting, setSinglePrinting] = useState(false);

  // ── Configurable print layout (orientation + grid of columns × rows) ──
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [cardDesign, setCardDesign] = useState<'rms' | 'schedule'>(() => (localStorage.getItem('admitDesign') === 'schedule' ? 'schedule' : 'rms'));
  const [bgLevel, setBgLevel] = useState<number>(() => { const v = localStorage.getItem('admitBgLevel'); return v === null ? 0 : Math.min(100, Math.max(0, Number(v) || 0)); });
  const [columns, setColumns] = useState(1);
  const [rows, setRows] = useState(3);
  // Authorized Principal signature (from Signature Master) shown on admit cards.
  const [principalSignatureUrl, setPrincipalSignatureUrl] = useState<string>('');

  useEffect(() => { fetchExams(); fetchClasses(); }, []);
  useEffect(() => { if (paramExamId) setSelectedExam(paramExamId); }, [paramExamId]);
  useEffect(() => { if (selectedExam) fetchAdmitCards(); }, [selectedExam]);
  useEffect(() => { fetchPrincipalSignature(); }, []);

  // Load the Principal (or first active) signature once, so it can be shown on
  // both the preview and the printed admit card. Fails silently — admit cards
  // still render with a blank signature line if none is configured.
  const fetchPrincipalSignature = async () => {
    try {
      const res = await axios.get(getFullUrl('/api/signature'), { headers });
      const sigs: any[] = res.data?.data || res.data || [];
      const principal =
        sigs.find((s) => s.title?.toLowerCase().includes('principal') && s.isActive) ||
        sigs.find((s) => s.isActive) || sigs[0];
      if (principal?.imageUrl) setPrincipalSignatureUrl(principal.imageUrl);
    } catch { /* no signature configured — ignore */ }
  };

  const fetchExams = async () => {
    try {
      const res = await axios.get(getFullUrl('/api/exam'), { headers });
      const raw = res.data?.data || res.data || [];
      setExams(Array.isArray(raw) ? raw : raw.exams || []);
    } catch { toast.error('Failed to load exams'); }
  };

  const fetchClasses = async () => {
    try {
      const res = await axios.get(getFullUrl('/api/class'), { headers });
      setClasses(res.data?.data || res.data || []);
    } catch {}
  };

  // Same-named exam (e.g. "SA-1") of every class — but ONLY in the selected
  // exam's academic year. Before, every year's same-named exam was included,
  // so Load / Generate / Delete ALL also touched old years' admit cards.
  const relatedExams = (): Exam[] => {
    const sel = exams.find(e => e.id === selectedExam);
    if (!sel) return [];
    return exams.filter(e =>
      e.name === sel.name &&
      (!sel.academicYearId || !e.academicYearId || e.academicYearId === sel.academicYearId)
    );
  };

  const fetchAdmitCards = async () => {
    setLoading(true);
    try {
      const relatedIds = relatedExams().map(e => e.id);
      const allCards: AdmitCardItem[] = [];
      await Promise.all(relatedIds.map(async examId => {
        const res = await axios.get(getFullUrl(`/api/exam/${examId}/admit-cards`), { headers });
        allCards.push(...(res.data?.data || res.data || []));
      }));
      setAdmitCards(allCards);
    } catch { toast.error('Failed to load admit cards'); }
    finally { setLoading(false); }
  };

  const handleGenerateAll = async () => {
    if (!selectedExam) return toast.error('Please select an exam');
    setGenerating(true);
    try {
      const relatedIds = relatedExams().map(e => e.id);
      await Promise.all(relatedIds.map(examId =>
        axios.post(getFullUrl('/api/exam/admit-cards/generate'), { examId }, { headers })
      ));
      toast.success('Admit cards generated!');
      fetchAdmitCards();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to generate admit cards');
    } finally { setGenerating(false); }
  };

  const handleDeleteAll = async () => {
    if (!selectedExam) return;
    const related = relatedExams();
    const classList = related.map(e => e.className || '?').join(', ');
    const examName = exams.find(e => e.id === selectedExam)?.name || '';
    if (!confirm(`Delete ALL "${examName}" admit cards for ${related.length} class(es): ${classList}?\n\nThis cannot be undone.`)) return;
    try {
      const relatedIds = related.map(e => e.id);
      await Promise.all(relatedIds.map(examId =>
        axios.delete(getFullUrl(`/api/exam/${examId}/admit-cards`), { headers })
      ));
      toast.success('Deleted'); setAdmitCards([]);
    } catch (err: any) { toast.error(err.response?.data?.message || 'Failed to delete'); }
  };

  const filteredCards = (() => {
    if (printMode === 'single' && selectedStudent)
      return admitCards.filter(c => c.studentId === selectedStudent || c.student?.id === selectedStudent);
    if (printMode === 'class' && selectedClass)
      return admitCards.filter(c => c.student?.className === selectedClass);
    return admitCards;
  })();

  // One-student search: type name / admission no, pick, preview opens with Print button
  const [studentQuery, setStudentQuery] = useState('');
  const [studentOpen, setStudentOpen] = useState(false);
  const studentMatches = (() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return [] as AdmitCardItem[];
    return admitCards.filter((c: any) => String(c.student?.name || '').toLowerCase().includes(q) || String(c.student?.admissionNo || '').toLowerCase().includes(q)).slice(0, 10);
  })();
  const pickStudent = (c: any) => {
    setSelectedStudent(c.studentId);
    setStudentQuery(`${c.student?.name || ''} (${c.student?.admissionNo || '-'})`);
    setStudentOpen(false);
    handleView(c.examId, c.studentId);
  };

  const handleView = async (examId: string, studentId: string) => {
    setViewLoading(true);
    setViewingCard(null);
    try {
      const res = await axios.get(getFullUrl(`/api/exam/${examId}/admit-card/${studentId}`), { headers });
      setViewingCard(res.data?.data || res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load admit card');
    } finally { setViewLoading(false); }
  };

  // ─────────────────────────────────────────────────
  // Render cards into a print window and trigger print
  // Uses the SHARED admit-card printer so the Admit Card page and the
  // "Admit Card Register" report produce byte-identical output.
  // ─────────────────────────────────────────────────
  const printCards = (allCards: AdmitCardDetail[], title: string) => {
    const layout: AdmitCardLayout = { orientation, columns, rows, design: cardDesign };
    // Attach the Principal signature to every card so it prints on each one.
    const cardsWithSig = allCards.map((c) => ({ ...c, principalSignatureUrl: c.principalSignatureUrl || principalSignatureUrl }));
    printAdmitCards(cardsWithSig, title, (msg) => toast.error(msg), layout);
  };

  // ─────────────────────────────────────────────────
  // SINGLE CARD PRINT
  // ─────────────────────────────────────────────────
  const handleSinglePrint = () => {
    if (!viewingCard) return;
    setSinglePrinting(true);
    printCards([viewingCard], `Admit Card — ${viewingCard.student?.name || ''}`);
    setSinglePrinting(false);
  };

  // ─────────────────────────────────────────────────
  // BULK PRINT — fetches full data then prints 3 per page
  // Falls back to individual fetches if bulk API fails
  // ─────────────────────────────────────────────────
  const handleBulkPrint = async () => {
    if (filteredCards.length === 0) return toast.error('No admit cards to print');
    if (printMode === 'single' && !selectedStudent) return toast.error('Please select a student');

    setBulkPrinting(true);
    const loadingToast = toast.loading(`Loading ${filteredCards.length} admit cards…`);

    try {
      let allCards: AdmitCardDetail[] = [];

      // ── Try bulk API first ──────────────────────────────
      const examName = exams.find(e => e.id === selectedExam)?.name || '';
      const classObj = printMode === 'class' && selectedClass
        ? classes.find(c => c.name === selectedClass)
        : undefined;

      try {
        const res = await axios.get(getFullUrl('/api/exam/admit-cards/bulk'), {
          headers,
          params: {
            examId: selectedExam,
            examName,
            ...(classObj?.id ? { classId: classObj.id } : {}),
          },
          timeout: 30000,
        });
        allCards = res.data?.data || res.data || [];

        // Filter client-side for single student mode
        if (printMode === 'single' && selectedStudent) {
          allCards = allCards.filter(c => c.admitCard?.studentId === selectedStudent);
        }

        // If class mode, filter client-side too (in case backend doesn't filter)
        if (printMode === 'class' && selectedClass && allCards.length > filteredCards.length) {
          const studentIdsInClass = filteredCards.map(c => c.studentId);
          allCards = allCards.filter(c => studentIdsInClass.includes(c.admitCard?.studentId));
        }
      } catch (bulkErr: any) {
        // ── Fallback: fetch each card individually ──────────
        console.warn('Bulk API failed, falling back to individual fetches:', bulkErr?.message);
        toast.loading(`Bulk fetch failed, loading individually…`, { id: loadingToast });

        const cardsToFetch = filteredCards.slice(0, 50); // limit to 50 for safety
        const results = await Promise.allSettled(
          cardsToFetch.map(card =>
            axios.get(getFullUrl(`/api/exam/${card.examId}/admit-card/${card.student?.id || card.studentId}`), { headers })
              .then(r => r.data?.data || r.data)
          )
        );
        allCards = results
          .filter((r): r is PromiseFulfilledResult<AdmitCardDetail> => r.status === 'fulfilled' && !!r.value)
          .map(r => r.value);
      }

      toast.dismiss(loadingToast);

      if (allCards.length === 0) {
        toast.error('No admit card data found. Please generate admit cards first.');
        return;
      }

      const pages = Math.ceil(allCards.length / Math.max(1, columns * rows));
      toast.success(`Opening print window: ${allCards.length} cards on ${pages} page${pages > 1 ? 's' : ''}…`);

      printCards(allCards, `Admit Cards — ${examName}`);
    } catch (err: any) {
      toast.dismiss(loadingToast);
      toast.error(err.response?.data?.message || err.message || 'Failed to load admit cards for printing');
    } finally {
      setBulkPrinting(false);
    }
  };

  // ─────────────────────────────────────────────────
  // Modal preview (JSX)
  // ─────────────────────────────────────────────────
  // Safely format a date that may arrive as an ISO string, a Date, or an
  // already-formatted "dd/mm/yyyy" string. Never shows "Invalid Date".
  const safeDate = (val?: string): string => {
    if (!val) return '';
    const d = new Date(val);
    if (!isNaN(d.getTime())) return d.toLocaleDateString('en-IN');
    // Already a human string (e.g. "02/11/2026") — show as-is.
    return String(val);
  };

  const renderAdmitCardJSX = (data: AdmitCardDetail) => {
    const logoUrl = getFullUrl(data.tenant?.logoUrl);
    const photoUrl = getFullUrl(data.student?.photoUrl);
    const initials = (data.student?.name || '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('');
    return (
      <div className="border-2 border-gray-300 rounded-xl p-5 bg-white text-sm">
        {/* School Header — Logo Left, Name Center, Right spacer for symmetry */}
        <div className="flex items-center gap-3 mb-3">
          {logoUrl && <img src={logoUrl} className="w-14 h-14 object-contain" alt="logo" />}
          <div className="flex-1 text-center leading-tight">
            <div className="font-bold text-base">{data.tenant?.name}</div>
            {data.tenant?.address && <div className="text-xs text-gray-500">{data.tenant.address}</div>}
            {data.tenant?.phone && <div className="text-xs text-gray-500">Ph: {data.tenant.phone}</div>}
          </div>
          {/* Right spacer to balance the logo and truly center the text */}
          <div className="w-14 flex-shrink-0"></div>
        </div>
        {/* ADMIT CARD title — full width centered */}
        <div className="bg-blue-900 text-white text-center rounded py-2 px-4 mb-3">
          <div className="font-bold text-sm">ADMIT CARD{data.exam?.name ? ` - ${data.exam.name} Exam` : ''}</div>
                  </div>
        {/* Student Info — 3 rows with 2 columns + Photo on right */}
        <div className="flex gap-4 mb-4 items-start">
          <table className="flex-1 text-xs border-collapse">
            <tbody>
              <tr>
                <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">Name:</td>
                <td className="font-medium py-0.5 pr-4">{data.student?.name}</td>
                <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">Roll No:</td>
                <td className="font-medium py-0.5">{data.student?.rollNo}</td>
              </tr>
              <tr>
                <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">Father:</td>
                <td className="font-medium py-0.5 pr-4">{data.student?.fatherName}</td>
                <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">Adm No:</td>
                <td className="font-medium py-0.5">{data.student?.admissionNo}</td>
              </tr>
              <tr>
                <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">Class:</td>
                <td className="font-medium py-0.5 pr-4">{`${data.student?.class?.name || ''}${data.student?.section?.name ? ' - ' + data.student.section.name : ''}`}</td>
                <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">DOB:</td>
                <td className="font-medium py-0.5">{safeDate(data.student?.dob)}</td>
              </tr>
              {data.allottedRoom && (
                <tr>
                  <td className="text-gray-500 pr-2 py-0.5 whitespace-nowrap">Room:</td>
                  <td className="font-medium py-0.5" colSpan={3}>{data.allottedRoom}{data.seatNo ? ` (Seat: ${data.seatNo})` : ''}</td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="w-20 h-24 border rounded flex items-center justify-center bg-gray-50 text-lg font-semibold text-gray-400 flex-shrink-0 overflow-hidden">
            {photoUrl ? (
              <img
                src={photoUrl}
                className="w-full h-full object-cover"
                alt="photo"
                onError={(e) => {
                  // Hide the broken image and reveal the initials fallback behind it.
                  const img = e.currentTarget;
                  img.style.display = 'none';
                  const parent = img.parentElement;
                  if (parent && !parent.querySelector('.photo-fallback')) {
                    const span = document.createElement('span');
                    span.className = 'photo-fallback';
                    span.textContent = initials || 'Photo';
                    parent.appendChild(span);
                  }
                }}
              />
            ) : (
              <span className="photo-fallback">{initials || 'Photo'}</span>
            )}
          </div>
        </div>
        {data.schedule?.length > 0 && (
          <table className="w-full text-xs border-collapse mb-3">
            <thead>
              <tr className="bg-blue-900 text-white">
                <th className="p-1.5 text-left">Subject</th>
                <th className="p-1.5 text-left">Date</th>
                <th className="p-1.5 text-left">Time</th>
              </tr>
            </thead>
            <tbody>
              {data.schedule.map((s, i) => (
                <tr key={i} className="border-b">
                  <td className="p-1.5">{s.subject?.name}</td>
                  <td className="p-1.5">{safeDate(s.examDate)}</td>
                  <td className="p-1.5">{s.startTime} – {s.endTime}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="flex justify-around text-xs text-center mt-4">
          <div><div className="border-t border-gray-400 w-24 mb-1"></div>Class Teacher</div>
          <div>
            {principalSignatureUrl ? (
              <img
                src={getFullUrl(principalSignatureUrl)}
                alt="Principal Signature"
                className="h-8 mx-auto mb-0.5 object-contain"
                style={{ mixBlendMode: 'darken' }}
              />
            ) : null}
            <div className="border-t border-gray-400 w-24 mb-1"></div>Principal
          </div>
        </div>
      </div>
    );
  };

  void setOrientation; void setColumns; void setRows;
  return (
    <>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="flex items-center mb-6">
            <button onClick={goBack} className="mr-4 p-2 rounded-lg hover:bg-gray-100">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Admit Cards</h1>
              <p className="text-sm text-gray-500">Generate and print student admit cards</p>
            </div>
          </div>

          {/* ═════ TOOLBOX ═════ */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-5 overflow-hidden">
            {/* 1. What to print */}
            <div className="p-4 sm:p-5 border-b border-gray-100">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-sm font-bold flex items-center justify-center">1</span>
                <h2 className="text-base font-bold text-gray-800">Select exam &amp; students</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-600 mb-1">Exam</label>
                  <select value={selectedExam} onChange={e => setSelectedExam(e.target.value)} className="w-full h-12 text-base border border-gray-300 rounded-lg px-3 bg-white">
                    <option value="">-- Select Exam --</option>
                    {[...new Map(exams.map(e => [e.name, e])).values()].map(exam => (
                      <option key={exam.id} value={exam.id}>{exam.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-600 mb-1">Print for</label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-gray-100 rounded-lg">
                    {([['school', 'Whole school'], ['class', 'One class'], ['single', 'One student']] as const).map(([m, t]) => (
                      <button key={m} onClick={() => setPrintMode(m as PrintMode)}
                        className={`h-10 rounded-md text-sm font-semibold transition ${printMode === m ? 'bg-white text-indigo-700 shadow' : 'text-gray-600 hover:text-gray-800'}`}>{t}</button>
                    ))}
                  </div>
                </div>
                <div>
                  {printMode === 'class' && (
                    <>
                      <label className="block text-sm font-semibold text-gray-600 mb-1">Class</label>
                      <select value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="w-full h-12 text-base border border-gray-300 rounded-lg px-3 bg-white">
                        <option value="">All Classes</option>
                        {classes.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                      </select>
                    </>
                  )}
                  {printMode === 'single' && (
                    <>
                      <label className="block text-sm font-semibold text-gray-600 mb-1">Student</label>
                      <div className="relative">
                        <input value={studentQuery} onChange={e => { setStudentQuery(e.target.value); setStudentOpen(true); if (!e.target.value) setSelectedStudent(''); }}
                          onFocus={() => setStudentOpen(true)} onBlur={() => setTimeout(() => setStudentOpen(false), 150)}
                          placeholder="Type student name or admission no."
                          className="w-full h-12 text-base border border-gray-300 rounded-lg px-3 bg-white" />
                        {studentOpen && studentQuery.trim() && (
                          <div className="absolute z-30 left-0 right-0 mt-1 max-h-72 overflow-auto bg-white border border-gray-200 rounded-lg shadow-lg">
                            {studentMatches.length === 0 ? (
                              <div className="px-3 py-3 text-sm text-gray-500">{admitCards.length === 0 ? 'No admit cards yet — click Generate All first' : 'No student found'}</div>
                            ) : studentMatches.map(c => (
                              <button key={c.studentId} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pickStudent(c)}
                                className="w-full text-left px-3 py-2.5 border-b border-gray-100 last:border-0 hover:bg-indigo-50">
                                <span className="block text-base font-semibold text-gray-900">{c.student?.name || c.studentId}</span>
                                <span className="block text-sm text-gray-500">Adm. {(c.student as any)?.admissionNo || '-'} • {c.student?.className || ''} {c.student?.sectionName || ''} • Roll {c.student?.rollNo ?? c.rollNo ?? '-'}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                  {printMode === 'school' && (
                    <p className="text-sm text-gray-500 md:pt-6">All students of the school will be printed.</p>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Card style */}
            <div className="p-4 sm:p-5 border-b border-gray-100">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-sm font-bold flex items-center justify-center">2</span>
                <h2 className="text-base font-bold text-gray-800">Card style</h2>
                <span className="text-sm text-gray-400">A4 Landscape</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {([
                  ['rms', 'Only Admit Card', '4 cards on one page', 2, 2],
                  ['schedule', 'Full Admit Card', 'With exam schedule — 2 cards on one page', 2, 1],
                ] as const).map(([k, title, sub, c, r]) => {
                  const on = cardDesign === k;
                  return (
                    <button key={k} onClick={() => { setCardDesign(k); localStorage.setItem('admitDesign', k); }}
                      className={`text-left rounded-xl border-2 p-3 flex items-center gap-3 transition ${on ? 'border-indigo-600 bg-indigo-50' : 'border-gray-200 hover:border-indigo-300 bg-white'}`}>
                      <span className="flex-none w-16 h-12 rounded border border-gray-300 bg-white p-1 grid gap-0.5" style={{ gridTemplateColumns: `repeat(${c}, 1fr)`, gridTemplateRows: `repeat(${r}, 1fr)` }}>
                        {Array.from({ length: c * r }).map((_, i) => <span key={i} className={`rounded-sm ${on ? 'bg-indigo-400' : 'bg-gray-300'}`} />)}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-bold text-gray-900">{title}</span>
                        <span className="block text-sm text-gray-500">{sub}</span>
                      </span>
                      {on && <span className="ml-auto flex-none w-5 h-5 rounded-full bg-indigo-600 text-white text-sm flex items-center justify-center">✓</span>}
                    </button>
                  );
                })}
                <div className="rounded-xl border border-gray-200 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-sm font-semibold text-gray-700">Background colour</label>
                    <span className="text-sm font-bold text-indigo-700 bg-indigo-50 rounded px-1.5">{bgLevel}%</span>
                  </div>
                  <input type="range" min={0} max={100} step={5} value={bgLevel}
                    onChange={(e) => { const v = Number(e.target.value); setBgLevel(v); localStorage.setItem('admitBgLevel', String(v)); }}
                    className="w-full accent-indigo-600" />
                  <div className="flex justify-between text-sm text-gray-500"><span>White</span><span>Full colour</span></div>
                </div>
              </div>
            </div>

            {/* 3. Actions */}
            <div className="p-4 sm:p-5 bg-gray-50 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 mr-auto min-w-0">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white text-sm font-bold flex items-center justify-center flex-none">3</span>
                <span className="text-base text-gray-700">
                  {admitCards.length > 0
                    ? <><b>{filteredCards.length}</b> admit card{filteredCards.length === 1 ? '' : 's'} ready to print</>
                    : selectedExam ? 'No admit cards yet — click Generate' : 'Select an exam first'}
                </span>
              </div>
              <button onClick={handleGenerateAll} disabled={generating || !selectedExam}
                className="h-12 flex items-center gap-2 px-4 bg-emerald-600 text-white rounded-lg text-base font-semibold hover:bg-emerald-700 disabled:opacity-50">
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {generating ? 'Generating...' : 'Generate All'}
              </button>
              {admitCards.length > 0 && (
                <button onClick={handleBulkPrint} disabled={bulkPrinting || (printMode === 'single' && !selectedStudent)}
                  className="h-12 flex items-center gap-2 px-5 bg-indigo-600 text-white rounded-lg text-base font-semibold hover:bg-indigo-700 disabled:opacity-50">
                  {bulkPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                  {bulkPrinting ? 'Loading...' : `Print ${printMode === 'school' ? 'All' : printMode === 'class' ? 'Class' : 'Selected'} (${filteredCards.length})`}
                </button>
              )}
              {admitCards.length > 0 && (
                <button onClick={handleDeleteAll} title="Delete all admit cards of this exam" className="h-12 flex items-center gap-1.5 px-3 bg-red-50 text-red-600 border border-red-200 rounded-lg text-base font-semibold hover:bg-red-100">
                  <Trash2 className="w-4 h-4" /> <span className="hidden sm:inline">Delete all</span>
                </button>
              )}
            </div>
            <p className="px-5 pb-3 bg-gray-50 text-sm text-gray-500">In the print window tick <b>Background graphics</b> and choose <b>Landscape</b>, so colours and photo print correctly.</p>
          </div>

          <div className="bg-white rounded-xl border border-gray-200">
            <div className="px-5 py-4 border-b">
              <h2 className="text-lg font-semibold text-gray-800">
                Student Admit Cards
                {filteredCards.length !== admitCards.length && (
                  <span className="ml-2 text-sm text-gray-400">(showing {filteredCards.length} of {admitCards.length})</span>
                )}
              </h2>
            </div>

            {loading ? (
              <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-indigo-400" /></div>
            ) : !selectedExam ? (
              <div className="text-center py-12 text-gray-400">
                <CreditCard className="w-10 h-12 mx-auto mb-3 opacity-30" />
                <div>Select an exam to view admit cards</div>
              </div>
            ) : admitCards.length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <CreditCard className="w-10 h-12 mx-auto mb-3 opacity-30" />
                <div>No admit cards found. Click &quot;Generate All&quot; to create them.</div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-base">
                  <thead className="bg-gray-50 text-sm text-gray-600 uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left">#</th>
                      <th className="px-4 py-3 text-left">Student</th>
                      <th className="px-4 py-3 text-left">Roll No</th>
                      <th className="px-4 py-3 text-left">Class</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-left">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredCards.map((card, idx) => (
                      <tr key={card.id || card.studentId} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-500">{idx + 1}</td>
                        <td className="px-4 py-3 font-medium">{card.student?.name || '—'}</td>
                        <td className="px-4 py-3 text-gray-600">{card.student?.rollNo || card.rollNo}</td>
                        <td className="px-4 py-3 text-gray-600">{card.student?.className || '—'}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-sm font-medium ${card.isGenerated ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            {card.isGenerated ? 'Generated' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => handleView(card.examId, card.student?.id || card.studentId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-100">
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {(viewingCard || viewLoading) && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            {viewLoading ? (
              <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin" /></div>
            ) : viewingCard ? (
              <>
                <div className="flex items-center justify-between px-5 py-4 border-b">
                  <span className="font-semibold">Admit Card Preview</span>
                  <div className="flex gap-2">
                    <button onClick={handleSinglePrint} disabled={singlePrinting}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm disabled:opacity-50">
                      {singlePrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                      Print
                    </button>
                    <button onClick={() => setViewingCard(null)} className="p-2 rounded-lg hover:bg-gray-100">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="p-5">{renderAdmitCardJSX(viewingCard)}</div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
};

export default AdmitCardPage;
