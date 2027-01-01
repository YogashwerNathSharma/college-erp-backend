import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import {
  Award,
  Search,
  Download,
  Printer,
  Eye,
  FileText,
  Clock,
  Loader2,
  X,
  Calendar,
  User,
  GraduationCap,
  Star,
  RefreshCw,
  BookOpen,
  PenSquare,
  Palette,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { API_BASE_URL } from "../../config/api";
import { getFullUrl } from "../../utils/url";
import { openYnUdpDesigner, listYnUdpTemplates } from "../../utils/ynudp";
import { PageHeader, LoadingSkeleton, EmptyState } from "../../components/enterprise";

// ─────────────────────────────────────────────────────────────────────────
// MiniDesignPreview — renders a small, automatic live preview of a saved
// design tile straight from its canvasJSON (no separately-generated
// thumbnail image needed). Falls back to a plain icon if there's nothing
// to draw yet.
// ─────────────────────────────────────────────────────────────────────────
function MiniDesignPreview({
  canvasJSON,
  pageWidth,
  pageHeight,
}: {
  canvasJSON?: { elements?: any[]; pageBg?: string } | null;
  pageWidth?: number;
  pageHeight?: number;
}) {
  const elements = canvasJSON?.elements;
  if (!elements || elements.length === 0) return <FileText className="w-5 h-5 text-slate-300" />;
  const w = pageWidth || 794;
  const h = pageHeight || 1123;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <rect x={0} y={0} width={w} height={h} fill={canvasJSON?.pageBg || "#ffffff"} />
      {elements.map((el: any) => {
        const key = el.id || Math.random();
        if (el.type === "rect") {
          return (
            <rect key={key} x={el.x} y={el.y} width={el.width} height={el.height}
              fill={el.fill === "transparent" ? "none" : el.fill || "none"}
              stroke={el.stroke === "transparent" ? "none" : el.stroke}
              strokeWidth={el.strokeWidth || 0} rx={el.borderRadius || 0} opacity={el.opacity ?? 1} />
          );
        }
        if (el.type === "circle") {
          const r = (el.width || 0) / 2;
          return (
            <circle key={key} cx={(el.x || 0) + r} cy={(el.y || 0) + r} r={r}
              fill={el.fill === "transparent" ? "none" : el.fill || "none"}
              stroke={el.stroke === "transparent" ? "none" : el.stroke}
              strokeWidth={el.strokeWidth || 0} opacity={el.opacity ?? 1} />
          );
        }
        if (el.type === "line") {
          return (
            <line key={key} x1={el.x} y1={el.y} x2={(el.x || 0) + (el.width || 0)} y2={el.y}
              stroke={el.stroke || "#333"} strokeWidth={el.strokeWidth || 1} opacity={el.opacity ?? 1} />
          );
        }
        if (el.type === "text" || el.type === "field") {
          return (
            <text key={key} x={el.x} y={(el.y || 0) + (el.fontSize || 12)}
              fontSize={el.fontSize || 12} fontWeight={el.fontWeight || "normal"}
              fill={el.color || "#333"} textAnchor={el.textAlign === "center" ? "middle" : el.textAlign === "right" ? "end" : "start"}
              opacity={el.opacity ?? 1}>
              {String(el.text || "").slice(0, 60)}
            </text>
          );
        }
        return null;
      })}
    </svg>
  );
}

// ═══════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════

interface StudentSearchResult {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  fatherName: string;
  enrollments: { class: { name: string }; section: { name: string } }[];
}

interface CertificateHistory {
  id: string;
  type: string;
  certificateNo: string;
  generatedAt: string;
  generatedBy: string;
  purpose: string;
  metadata?: { fileUrl?: string | null } | null;
}

type CertificateType = "bonafide" | "character" | "leaving" | "migration" | "study" | "custom";

// Matches the exact default wording each backend handler uses when no
// customText is sent — loaded into the textarea as a starting point so
// the user edits from real text instead of a blank box.
const DEFAULT_CERT_TEXT: Record<string, string> = {
  bonafide:
    "This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, " +
    "Date of Birth: {{dob}}, is a bonafide student of this institution. " +
    "He/She is presently studying in Class {{class_name}} Section {{section_name}} " +
    "for the Academic Session {{academic_year}}.",
  character:
    "This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, " +
    "has been a student of this institution. During {{possessive}} stay in the institution, " +
    "{{pronoun_lc}} bore a {{conduct_rating}} moral character. {{pronoun}} was regular and punctual in attendance. " +
    "{{pronoun}} has not been involved in any kind of ragging or anti-social activities.",
  migration:
    "This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, " +
    "bearing Admission No. {{admission_no}}, was a student of Class {{class_name}} " +
    "Section {{section_name}} of this institution during the Academic Year {{academic_year}}.",
  study:
    "This is to certify that {{student_name}}, Son/Daughter of {{father_name}}, " +
    "has been studying in this institution from {{from_date}} to {{to_date}}. " +
    "The student is currently enrolled in Class {{class_name}}, Section {{section_name}} " +
    "for the Academic Year {{academic_year}}.",
  leaving: "This is certify that above information is given as per the Admission Register.",
};

const CERTIFICATE_TYPES: {
  value: CertificateType;
  label: string;
  description: string;
  icon: typeof GraduationCap;
  color: string;
}[] = [
  { value: "bonafide", label: "Bonafide Certificate", description: "Proof of enrollment in institution", icon: GraduationCap, color: "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "character", label: "Character Certificate", description: "Conduct and character reference", icon: Star, color: "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "leaving", label: "Leaving Certificate", description: "Certificate issued on leaving school", icon: FileText, color: "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" },
  { value: "migration", label: "Migration Certificate", description: "For board/university transfer", icon: RefreshCw, color: "bg-cyan-50 text-cyan-600 dark:bg-cyan-900/30 dark:text-cyan-400" },
  { value: "study", label: "Study Certificate", description: "Proof of study period", icon: BookOpen, color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" },
  { value: "custom", label: "Custom Certificate", description: "Generate from custom template", icon: PenSquare, color: "bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400" },
];

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

function authHeaders() {
  return { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } };
}

export default function StudentCertificates() {
  const [searchParams] = useSearchParams();
  const preselectedId = searchParams.get("studentId");

  // State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<StudentSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentSearchResult | null>(null);
  const [selectedType, setSelectedType] = useState<CertificateType | "">("");
  const [generating, setGenerating] = useState(false);
  const [history, setHistory] = useState<CertificateHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  // ─── Certificate design/style (Settings > Certificates — Admin only) ───
  const [templateOptions, setTemplateOptions] = useState<{ id: string; label: string }[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("classic");
  const [savingTemplate, setSavingTemplate] = useState(false);

  useEffect(() => {
    axios
      .get(`${API_BASE_URL}/api/settings/certificate-template`, authHeaders())
      .then((res) => {
        setTemplateOptions(res.data?.data?.options || []);
        setSelectedTemplate(res.data?.data?.selected || "classic");
      })
      .catch(() => {
        // Non-admin users (or an older backend) get a 403/404 here — the
        // picker below is hidden for them anyway, so just stay on defaults.
      });
  }, []);

  // ─── YN-UDP custom design templates (Template Designer) ───
  const [customTemplates, setCustomTemplates] = useState<
    {
      id: string;
      name: string;
      thumbnail?: string | null;
      canvasJSON?: { elements?: any[]; pageBg?: string } | null;
      pageWidth?: number;
      pageHeight?: number;
    }[]
  >([]);
  const [customTemplatesAvailable, setCustomTemplatesAvailable] = useState(true);
  const [generatingCustomId, setGeneratingCustomId] = useState<string | null>(null);
  const [designerMinimized, setDesignerMinimized] = useState(true);

  useEffect(() => {
    listYnUdpTemplates("certificate")
      .then(setCustomTemplates)
      .catch(() => {
        // Template Designer service (yn-udp) isn't running — hide this
        // section instead of showing a broken list.
        setCustomTemplatesAvailable(false);
      });
  }, []);

  // Optional — only matters for a custom design that includes exam-result
  // fields ({{marks_obtained}}, {{grade}}, ...). Several exams can exist for
  // a class, so (unlike the fee data, which just uses the latest payment)
  // this needs the user to say which one.
  const [examOptions, setExamOptions] = useState<{ id: string; name: string }[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");

  useEffect(() => {
    axios
      .get(`${API_BASE_URL}/api/exam`, authHeaders())
      .then((res) => {
        const list = res.data?.data || res.data?.exams || [];
        setExamOptions(Array.isArray(list) ? list.map((e: any) => ({ id: e.id, name: e.name })) : []);
      })
      .catch(() => setExamOptions([]));
  }, []);

  const handleGenerateFromCustomTemplate = async (templateId: string) => {
    if (!selectedStudent) {
      toast.error("Please select a student first");
      return;
    }
    setGeneratingCustomId(templateId);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/students/certificates/${selectedStudent.id}/design-template/${templateId}`,
        { purpose: options.purpose, examId: selectedExamId || undefined },
        { ...authHeaders(), responseType: "blob" }
      );
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewOpen(true);
      toast.success("Certificate generated from your custom design!");

      // Refresh the Certificate History panel so this generation shows up
      // immediately, without needing to reselect the student.
      try {
        const histRes = await axios.get(
          `${API_BASE_URL}/api/students/certificates/${selectedStudent.id}/certificate-history`,
          authHeaders()
        );
        setHistory(histRes.data.data || []);
      } catch {
        /* non-fatal — history panel just won't refresh this time */
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to generate certificate from this design");
    } finally {
      setGeneratingCustomId(null);
    }
  };

  const handleTemplateChange = async (templateId: string) => {
    const previous = selectedTemplate;
    setSelectedTemplate(templateId);
    setSavingTemplate(true);
    try {
      await axios.put(`${API_BASE_URL}/api/settings/certificate-template`, { template: templateId }, authHeaders());
      toast.success("Certificate design updated");
    } catch (err: any) {
      setSelectedTemplate(previous);
      toast.error(err.response?.data?.message || "Failed to update certificate design");
    } finally {
      setSavingTemplate(false);
    }
  };

  // Certificate options
  const [options, setOptions] = useState({
    purpose: "",
    issueDate: new Date().toISOString().split("T")[0],
    conduct: "good",
    remarks: "",
    customText: "",
    reason: "",
    pen: "",
    belongsToSCST: "No",
    dateOfFirstAdmission: "",
    promotedTo: "Yes",
    promotedToClass: "",
    totalWorkingDays: "",
    totalPresent: "",
    dateOfApplication: "",
    fontFamily: "helvetica",
    fontSize: "medium",
    logoSize: "48",
    photoSize: "48",
    includeSignature: true,
  });

  // ─── Pre-select student from URL params ────────────────────
  useEffect(() => {
    if (preselectedId) {
      const fetch = async () => {
        try {
          const res = await axios.get(`${API_BASE_URL}/api/students/${preselectedId}`, authHeaders());
          if (res.data.success) setSelectedStudent(res.data.data);
        } catch {}
      };
      fetch();
    }
  }, [preselectedId]);

  // ─── Search Students ───────────────────────────────────────
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setSearchResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await axios.get(
          `${API_BASE_URL}/api/students?search=${encodeURIComponent(searchQuery)}&limit=8`,
          authHeaders()
        );
        setSearchResults(res.data.data?.students || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  // ─── Load Certificate History ──────────────────────────────
  useEffect(() => {
    if (!selectedStudent) {
      setHistory([]);
      return;
    }
    const fetchHistory = async () => {
      setLoadingHistory(true);
      try {
        const res = await axios.get(
          `${API_BASE_URL}/api/students/certificates/${selectedStudent.id}/certificate-history`,
          authHeaders()
        );
        setHistory(res.data.data || []);
      } catch {
        setHistory([]);
      } finally {
        setLoadingHistory(false);
      }
    };
    fetchHistory();
  }, [selectedStudent]);

  // ─── Generate Certificate ──────────────────────────────────
  const handleGenerate = async () => {
    if (!selectedStudent || !selectedType) {
      toast.error("Please select a student and certificate type");
      return;
    }

    setGenerating(true);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/students/certificates/${selectedStudent.id}/certificate/${selectedType}`,
        {
          purpose: options.purpose,
          issueDate: options.issueDate,
          conduct: options.conduct,
          remarks: options.remarks,
          date: options.issueDate,
          customText: options.customText,
          fontFamily: options.fontFamily,
          fontSize: options.fontSize,
          logoSize: options.logoSize,
          photoSize: options.photoSize,
          includeSignature: options.includeSignature,
          reason: options.reason,
          pen: options.pen,
          belongsToSCST: options.belongsToSCST,
          dateOfFirstAdmission: options.dateOfFirstAdmission,
          promotedTo: options.promotedTo,
          promotedToClass: options.promotedToClass,
          totalWorkingDays: options.totalWorkingDays,
          totalPresent: options.totalPresent,
          dateOfApplication: options.dateOfApplication,
        },
        { ...authHeaders(), responseType: "blob" }
      );

      // Create blob URL for preview
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewOpen(true);
      toast.success("Certificate generated successfully!");

      // Refresh history
      const histRes = await axios.get(
        `${API_BASE_URL}/api/students/certificates/${selectedStudent.id}/certificate-history`,
        authHeaders()
      );
      setHistory(histRes.data.data || []);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to generate certificate");
    } finally {
      setGenerating(false);
    }
  };

  // ─── Download ──────────────────────────────────────────────
  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `${selectedType}_certificate_${selectedStudent?.admissionNo || "student"}.pdf`;
    link.click();
  };

  // ─── Print ─────────────────────────────────────────────────
  const handlePrint = () => {
    if (!previewUrl) return;
    const printWindow = window.open(previewUrl, "_blank");
    if (printWindow) {
      // The new tab's "load" event fires as soon as the browser's PDF
      // viewer shell appears — not once the PDF itself has finished
      // rendering. Calling print() right away can capture a blank page.
      // A short delay gives the PDF content time to paint first.
      printWindow.onload = () => {
        setTimeout(() => {
          try {
            printWindow.print();
          } catch {
            /* tab may have been closed already */
          }
        }, 700);
      };
    }
  };

  // ─── Render ────────────────────────────────────────────────
  return (
    <div className="p-3 md:p-5 max-w-6xl mx-auto">
      <PageHeader
        title=""
        hideTitle
        breadcrumbs={[{ label: "Students", path: "/students" }, { label: "Certificates" }]}
      />

      {/* Big, centered page title (requested) */}
      <div className="text-center mb-4">
        <div className="inline-flex items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <Award className="w-7 h-7" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white">Certificate Generation</h1>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Generate official certificates for students</p>
      </div>

      {/* Row 1: Student search + Certificate design, side by side */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Student Selection */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <User className="w-4 h-4" />
            </div>
            Select Student
          </h3>

          {selectedStudent ? (
            <div className="flex items-center justify-between p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  {selectedStudent.firstName} {selectedStudent.lastName}
                </p>
                <p className="text-xs text-slate-500">
                  {selectedStudent.admissionNo} | {selectedStudent.enrollments?.[0]?.class?.name || ""} - {selectedStudent.enrollments?.[0]?.section?.name || ""}
                </p>
              </div>
              <button onClick={() => setSelectedStudent(null)} className="p-1.5 rounded hover:bg-indigo-100 dark:hover:bg-indigo-800/50">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student..."
                className="w-full pl-10 pr-4 py-2.5 border border-slate-200 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
              {searchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-10 max-h-48 overflow-y-auto">
                  {searchResults.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => { setSelectedStudent(s); setSearchQuery(""); setSearchResults([]); }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm border-b last:border-b-0 border-slate-100 dark:border-slate-700"
                    >
                      <span className="font-medium text-slate-900 dark:text-white">{s.firstName} {s.lastName}</span>
                      <span className="text-slate-400 ml-2">({s.admissionNo})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Certificate design picker — only shown when the backend lets this
            user manage it (ADMIN role); the fetch above silently fails and
            leaves templateOptions empty for everyone else. */}
        {templateOptions.length > 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4 flex flex-col justify-center">
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Palette className="w-4 h-4" />
              </div>
              <label htmlFor="cert-template-select" className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Certificate Design
              </label>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <select
                id="cert-template-select"
                value={selectedTemplate}
                disabled={savingTemplate}
                onChange={(e) => handleTemplateChange(e.target.value)}
                className="input sm:max-w-xs"
              >
                {templateOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-400">Applies to every certificate type for your school</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* YN-UDP: user's own custom-designed certificates */}
      {customTemplatesAvailable && (
        <div className="mt-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Your Custom Designs</h4>
              {customTemplates.length > 0 && (
                <span className="text-[11px] text-slate-400">({customTemplates.length})</span>
              )}
              <button
                type="button"
                onClick={() => setDesignerMinimized((v) => !v)}
                className="ml-1 p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400"
                title={designerMinimized ? "Expand" : "Minimize"}
              >
                {designerMinimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                await openYnUdpDesigner();
              }}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open Template Designer ↗
            </button>
          </div>
          {!designerMinimized && examOptions.length > 0 && (
            <div className="mt-2 flex items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                Link an exam (fills marks/grade/rank fields, if your design has them):
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="input text-xs py-1 max-w-[220px]"
              >
                <option value="">None</option>
                {examOptions.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.name}</option>
                ))}
              </select>
            </div>
          )}
          {designerMinimized ? null : customTemplates.length === 0 ? (
            <p className="text-xs text-slate-400 mt-2">
              No saved designs yet. Open the Template Designer to create one — it'll show up here.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {customTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 flex flex-col items-center gap-1 hover:shadow-sm transition-shadow"
                >
                  <div className="w-full h-20 bg-slate-50 dark:bg-slate-900 rounded-md overflow-hidden flex items-center justify-center">
                    {tpl.thumbnail ? (
                      <img src={tpl.thumbnail} alt={tpl.name} className="w-full h-full object-contain" />
                    ) : (
                      <MiniDesignPreview canvasJSON={tpl.canvasJSON} pageWidth={tpl.pageWidth} pageHeight={tpl.pageHeight} />
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-slate-700 dark:text-slate-200 text-center line-clamp-1 w-full">
                    {tpl.name}
                  </span>
                  <button
                    type="button"
                    disabled={generatingCustomId === tpl.id}
                    onClick={() => handleGenerateFromCustomTemplate(tpl.id)}
                    className="w-full text-[10px] font-medium bg-indigo-600 text-white rounded-md py-1 disabled:opacity-50"
                  >
                    {generatingCustomId === tpl.id ? "Generating..." : "Generate"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Certificate Type Selection — all 6 types in one row on larger screens */}
      <div className="mt-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4">
        <h3 className="font-semibold text-slate-900 dark:text-white mb-2.5 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          Certificate Type
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {CERTIFICATE_TYPES.map((type) => {
            const Icon = type.icon;
            const isSelected = selectedType === type.value;
            return (
            <button
              key={type.value}
              onClick={() => setSelectedType(type.value)}
              className={`flex flex-col items-center text-center gap-1.5 p-2.5 rounded-xl border-2 transition-all ${
                isSelected
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 shadow-sm"
                  : "border-slate-200 dark:border-slate-600 hover:border-indigo-300 dark:hover:border-slate-500 hover:shadow-sm"
              }`}
            >
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${type.color}`}>
                <Icon className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">{type.label}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{type.description}</p>
              </div>
            </button>
            );
          })}
        </div>
      </div>

      {/* Certificate Options — entry form as a 4-column row grid */}
      {selectedType && (
        <div className="mt-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-2.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            Options
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Purpose</label>
              <input
                type="text"
                value={options.purpose}
                onChange={(e) => setOptions((prev) => ({ ...prev, purpose: e.target.value }))}
                placeholder="e.g., Bank Account Opening"
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Font Style</label>
              <select
                value={options.fontFamily}
                onChange={(e) => setOptions((prev) => ({ ...prev, fontFamily: e.target.value }))}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="helvetica">Helvetica (Default)</option>
                <option value="times">Times New Roman</option>
                <option value="mangal">Mangal (Hindi)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Text Size</label>
              <select
                value={options.fontSize}
                onChange={(e) => setOptions((prev) => ({ ...prev, fontSize: e.target.value }))}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              >
                <option value="small">Small (fits more)</option>
                <option value="medium">Medium (Default)</option>
                <option value="large">Large (easier to read)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Logo Size (px)</label>
              <input
                type="number" min={24} max={100}
                value={options.logoSize}
                onChange={(e) => setOptions((prev) => ({ ...prev, logoSize: e.target.value }))}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Student Photo Size (px)</label>
              <input
                type="number" min={24} max={100}
                value={options.photoSize}
                onChange={(e) => setOptions((prev) => ({ ...prev, photoSize: e.target.value }))}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Issue Date</label>
              <input
                type="date"
                value={options.issueDate}
                onChange={(e) => setOptions((prev) => ({ ...prev, issueDate: e.target.value }))}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {selectedType === "leaving" && (
              <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-6">
                <input
                  type="checkbox"
                  id="includeSignature"
                  checked={options.includeSignature}
                  onChange={(e) => setOptions((prev) => ({ ...prev, includeSignature: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="includeSignature" className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Include digital Principal signature image
                </label>
              </div>
            )}
            {selectedType !== "custom" && (
              <div className="sm:col-span-2 lg:col-span-6">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Certificate Text <span className="text-slate-400 font-normal">(optional — write your own custom text{selectedType === "leaving" ? "; this applies only to the closing declaration line" : ""})</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => ({ ...prev, customText: DEFAULT_CERT_TEXT[selectedType] || "" }))}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Load default text to edit
                  </button>
                </div>
                <textarea
                  value={options.customText}
                  onChange={(e) => setOptions((prev) => ({ ...prev, customText: e.target.value }))}
                  rows={2}
                  placeholder="Leave empty to use the default (English) text. Type your own text here — fields like {{student_name}}, {{father_name}}, {{class_name}}, {{section_name}}, {{academic_year}}, {{admission_no}} will be filled in automatically."
                  className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
            {(selectedType === "character" || selectedType === "leaving") && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Conduct</label>
                <select
                  value={options.conduct}
                  onChange={(e) => setOptions((prev) => ({ ...prev, conduct: e.target.value }))}
                  className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="excellent">Excellent</option>
                  <option value="very good">Very Good</option>
                  <option value="good">Good</option>
                  <option value="satisfactory">Satisfactory</option>
                </select>
              </div>
            )}
            {selectedType === "leaving" && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">PEN</label>
                  <input
                    type="text"
                    value={options.pen}
                    onChange={(e) => setOptions((prev) => ({ ...prev, pen: e.target.value }))}
                    placeholder="Permanent Education Number"
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Belongs to SC/ST?</label>
                  <select
                    value={options.belongsToSCST}
                    onChange={(e) => setOptions((prev) => ({ ...prev, belongsToSCST: e.target.value }))}
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5 whitespace-nowrap">Date of First Admission</label>
                  <input
                    type="date"
                    value={options.dateOfFirstAdmission}
                    onChange={(e) => setOptions((prev) => ({ ...prev, dateOfFirstAdmission: e.target.value }))}
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Reason for Leaving</label>
                  <input
                    type="text"
                    value={options.reason}
                    onChange={(e) => setOptions((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder="e.g., Parent's wish"
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Qualified for Promotion?</label>
                  <select
                    value={options.promotedTo}
                    onChange={(e) => setOptions((prev) => ({ ...prev, promotedTo: e.target.value }))}
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">If so, to which Class</label>
                  <input
                    type="text"
                    value={options.promotedToClass}
                    onChange={(e) => setOptions((prev) => ({ ...prev, promotedToClass: e.target.value }))}
                    placeholder="e.g., IV"
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Total Working Days</label>
                  <input
                    type="number"
                    value={options.totalWorkingDays}
                    onChange={(e) => setOptions((prev) => ({ ...prev, totalWorkingDays: e.target.value }))}
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Total Days Attended</label>
                  <input
                    type="number"
                    value={options.totalPresent}
                    onChange={(e) => setOptions((prev) => ({ ...prev, totalPresent: e.target.value }))}
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5 whitespace-nowrap">Date of Application for Certificate</label>
                  <input
                    type="date"
                    value={options.dateOfApplication}
                    onChange={(e) => setOptions((prev) => ({ ...prev, dateOfApplication: e.target.value }))}
                    className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}
            <div className="sm:col-span-2 lg:col-span-6">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-0.5">Remarks</label>
              <textarea
                value={options.remarks}
                onChange={(e) => setOptions((prev) => ({ ...prev, remarks: e.target.value }))}
                placeholder="Additional remarks..."
                rows={1}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-xl px-2.5 py-1.5 bg-white dark:bg-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>
          </div>

          {/* Generate Button */}
          <button
            onClick={handleGenerate}
            disabled={!selectedStudent || !selectedType || generating}
            className="mt-3 w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-semibold rounded-xl px-6 py-2.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {generating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Award className="w-5 h-5" />
                Generate Certificate
              </>
            )}
          </button>
        </div>
      )}

      {/* Certificate History — moved to the very bottom, full width */}
      <div className="mt-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-4">
        <h3 className="font-semibold text-slate-900 dark:text-white mb-2.5 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          Certificate History
        </h3>

        {loadingHistory ? (
          <LoadingSkeleton variant="list" count={4} />
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">
            {selectedStudent ? "No certificates generated yet" : "Select a student to view history"}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.map((cert) => (
              <div
                key={cert.id}
                className="p-3 bg-slate-50 dark:bg-slate-700/50 rounded-xl border border-slate-100 dark:border-slate-600 border-l-[3px] border-l-indigo-400 dark:border-l-indigo-500"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-slate-900 dark:text-white capitalize">{cert.type}</span>
                  <span className="text-xs text-slate-400">{new Date(cert.generatedAt).toLocaleDateString("en-IN")}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">No: {cert.certificateNo}</p>
                {cert.purpose && <p className="text-xs text-slate-400 mt-0.5">Purpose: {cert.purpose}</p>}
                {cert.metadata?.fileUrl && (
                  <a
                    href={getFullUrl(cert.metadata.fileUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline mt-1.5"
                  >
                    View this certificate (as issued on {new Date(cert.generatedAt).toLocaleDateString("en-IN")}) ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewOpen && previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className={`bg-white dark:bg-slate-800 shadow-2xl flex flex-col ${isMaximized ? "w-screen h-screen rounded-none" : "rounded-2xl w-full max-w-4xl mx-4 h-[85vh]"}`}>
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700">
              <h3 className="font-semibold text-slate-900 dark:text-white">Certificate Preview</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsMaximized((prev) => !prev)}
                  title={isMaximized ? "Restore" : "Maximize"}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                >
                  {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 rounded-lg text-sm font-medium hover:bg-indigo-200 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Download
                </button>
                <button
                  onClick={handlePrint}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
                <button
                  onClick={() => { setPreviewOpen(false); URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
            </div>
            <div className="flex-1 p-4">
              <iframe
                src={previewUrl}
                className="w-full h-full rounded-lg border border-slate-200 dark:border-slate-700"
                title="Certificate Preview"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
