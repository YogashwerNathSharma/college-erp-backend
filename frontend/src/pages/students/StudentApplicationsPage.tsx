import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2, Plus, X } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student/Parent "Applications" page (leave-like).
// Reason presets (bilingual Hindi + English) auto-generate the
// application body text — student only needs to pick a reason and
// the from/to dates. The generated text can still be edited by hand
// before submitting.
//////////////////////////////////////////////////////

interface Application {
  id: string;
  type: string;
  reason: string;
  fromDate?: string | null;
  toDate?: string | null;
  status: string;
  reviewNote?: string | null;
  createdAt: string;
}

interface ReasonPreset {
  key: string;
  labelHi: string;
  labelEn: string;
  emoji: string;
  // Builds the bilingual application body from the student's info + dates.
  build: (ctx: { name: string; className: string; from: string; to: string }) => string;
}

function formatDate(d: string) {
  if (!d) return "____";
  try {
    return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return d;
  }
}

const REASON_PRESETS: ReasonPreset[] = [
  {
    key: "FEVER",
    labelHi: "बुखार / बीमारी",
    labelEn: "Fever / Illness",
    emoji: "🤒",
    build: ({ name, className, from, to }) =>
      `Respected Teacher,\n\nI, ${name || "___"} of class ${className || "___"}, am suffering from fever and am unable to attend school from ${formatDate(from)} to ${formatDate(to)}. Kindly grant me leave for the said period.\n\nThank you.\n\n— — —\n\nरिस्पेक्टेड टीचर,\n\nमैं, ${name || "___"}, कक्षा ${className || "___"} का विद्यार्थी/विद्यार्थिनी हूं। मुझे बुखार/बीमारी है, जिसकी वजह से मैं ${formatDate(from)} से ${formatDate(to)} तक स्कूल नहीं आ पाऊंगा/पाऊंगी। कृपया मुझे इस अवधि के लिए अवकाश स्वीकृत करें।\n\nधन्यवाद।`,
  },
  {
    key: "URGENT_WORK",
    labelHi: "ज़रूरी काम",
    labelEn: "Urgent Work",
    emoji: "⚡",
    build: ({ name, className, from, to }) =>
      `Respected Teacher,\n\nI, ${name || "___"} of class ${className || "___"}, have some urgent work to attend to and will be unable to come to school from ${formatDate(from)} to ${formatDate(to)}. Kindly grant me leave for the said period.\n\nThank you.\n\n— — —\n\nरिस्पेक्टेड टीचर,\n\nमैं, ${name || "___"}, कक्षा ${className || "___"} का विद्यार्थी/विद्यार्थिनी हूं। मुझे एक ज़रूरी काम से जाना है, जिसकी वजह से मैं ${formatDate(from)} से ${formatDate(to)} तक स्कूल नहीं आ पाऊंगा/पाऊंगी। कृपया मुझे इस अवधि के लिए अवकाश स्वीकृत करें।\n\nधन्यवाद।`,
  },
  {
    key: "OUTING",
    labelHi: "कहीं घूमने जाना है",
    labelEn: "Going Out / Trip",
    emoji: "🧳",
    build: ({ name, className, from, to }) =>
      `Respected Teacher,\n\nI, ${name || "___"} of class ${className || "___"}, am going out of town with my family from ${formatDate(from)} to ${formatDate(to)}. Kindly grant me leave for the said period.\n\nThank you.\n\n— — —\n\nरिस्पेक्टेड टीचर,\n\nमैं, ${name || "___"}, कक्षा ${className || "___"} का विद्यार्थी/विद्यार्थिनी हूं। मैं अपने परिवार के साथ ${formatDate(from)} से ${formatDate(to)} तक बाहर घूमने जा रहा/रही हूं। कृपया मुझे इस अवधि के लिए अवकाश स्वीकृत करें।\n\nधन्यवाद।`,
  },
  {
    key: "WEDDING",
    labelHi: "किसी की शादी में जाना है",
    labelEn: "Attending a Wedding",
    emoji: "💍",
    build: ({ name, className, from, to }) =>
      `Respected Teacher,\n\nI, ${name || "___"} of class ${className || "___"}, need to attend a family wedding from ${formatDate(from)} to ${formatDate(to)}. Kindly grant me leave for the said period.\n\nThank you.\n\n— — —\n\nरिस्पेक्टेड टीचर,\n\nमैं, ${name || "___"}, कक्षा ${className || "___"} का विद्यार्थी/विद्यार्थिनी हूं। मुझे ${formatDate(from)} से ${formatDate(to)} तक एक शादी समारोह में शामिल होना है। कृपया मुझे इस अवधि के लिए अवकाश स्वीकृत करें।\n\nधन्यवाद।`,
  },
  {
    key: "WEATHER",
    labelHi: "मौसम ख़राब / गड़बड़ है",
    labelEn: "Bad Weather",
    emoji: "🌧️",
    build: ({ name, className, from, to }) =>
      `Respected Teacher,\n\nI, ${name || "___"} of class ${className || "___"}, am unable to attend school from ${formatDate(from)} to ${formatDate(to)} due to bad weather conditions. Kindly grant me leave for the said period.\n\nThank you.\n\n— — —\n\nरिस्पेक्टेड टीचर,\n\nमैं, ${name || "___"}, कक्षा ${className || "___"} का विद्यार्थी/विद्यार्थिनी हूं। मौसम ख़राब होने की वजह से मैं ${formatDate(from)} से ${formatDate(to)} तक स्कूल नहीं आ पाऊंगा/पाऊंगी। कृपया मुझे इस अवधि के लिए अवकाश स्वीकृत करें।\n\nधन्यवाद।`,
  },
  {
    key: "DOCTOR",
    labelHi: "डॉक्टर को दिखाना है",
    labelEn: "Doctor's Visit",
    emoji: "🏥",
    build: ({ name, className, from, to }) =>
      `Respected Teacher,\n\nI, ${name || "___"} of class ${className || "___"}, need to visit the doctor for a check-up from ${formatDate(from)} to ${formatDate(to)}. Kindly grant me leave for the said period.\n\nThank you.\n\n— — —\n\nरिस्पेक्टेड टीचर,\n\nमैं, ${name || "___"}, कक्षा ${className || "___"} का विद्यार्थी/विद्यार्थिनी हूं। मुझे ${formatDate(from)} से ${formatDate(to)} तक डॉक्टर को दिखाने जाना है। कृपया मुझे इस अवधि के लिए अवकाश स्वीकृत करें।\n\nधन्यवाद।`,
  },
  {
    key: "OTHER",
    labelHi: "अन्य",
    labelEn: "Other",
    emoji: "📝",
    build: () => "",
  },
];

function statusColor(status: string) {
  switch ((status || "").toUpperCase()) {
    case "APPROVED":
      return "bg-green-100 text-green-700";
    case "REJECTED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-amber-100 text-amber-700";
  }
}

export default function StudentApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState("LEAVE");
  const [reasonKey, setReasonKey] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [studentInfo, setStudentInfo] = useState<{ name: string; className: string }>({ name: "", className: "" });

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/student-portal/applications"));
      setApplications(res.data?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not load applications");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // Fetch name + class for the auto-generated application body.
    axios
      .get(getFullUrl("/api/student-portal/dashboard"))
      .then((res) => {
        const student = res.data?.data?.student;
        if (student) {
          setStudentInfo({
            name: `${student.firstName || ""} ${student.lastName || ""}`.trim(),
            className: [student.className, student.sectionName].filter(Boolean).join(" - "),
          });
        }
      })
      .catch(() => {});
  }, []);

  // Regenerate the body whenever the selected preset or dates change —
  // the student can still freely edit the text afterwards.
  useEffect(() => {
    if (!reasonKey) return;
    const preset = REASON_PRESETS.find((p) => p.key === reasonKey);
    if (!preset || preset.key === "OTHER") return;
    setReason(preset.build({ name: studentInfo.name, className: studentInfo.className, from: fromDate, to: toDate }));
  }, [reasonKey, fromDate, toDate, studentInfo]);

  const submit = async () => {
    if (!reason.trim()) {
      setSubmitError("Please select a reason or enter one");
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await axios.post(getFullUrl("/api/student-portal/applications"), {
        type,
        reason,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setReason("");
      setReasonKey(null);
      setFromDate("");
      setToDate("");
      setShowForm(false);
      await load();
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || "Could not submit application");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 dark:from-indigo-800 dark:to-purple-900 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal/home" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold flex-1">Applications</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="p-2 rounded-full bg-white/20"
          aria-label="New application"
        >
          {showForm ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {showForm && (
          <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-slate-200">New Application</h3>

            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
            >
              <option value="LEAVE">Leave</option>
              <option value="OTHER">Other</option>
            </select>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-500 dark:text-slate-400">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-slate-400">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Reason presets — select one and the application body fills in automatically */}
            <div>
              <label className="text-xs text-gray-500 dark:text-slate-400 mb-1.5 block">
                Reason / कारण चुनें
              </label>
              <div className="grid grid-cols-2 gap-2">
                {REASON_PRESETS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setReasonKey(p.key)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border text-left transition ${
                      reasonKey === p.key
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-200 border-gray-200 dark:border-slate-700"
                    }`}
                  >
                    <span className="text-base">{p.emoji}</span>
                    <span>
                      <span className="block">{p.labelEn}</span>
                      <span className="block opacity-80">{p.labelHi}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <textarea
              placeholder="Application text (auto-filled — you can edit it)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={7}
              className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
            />
            {submitError && <p className="text-xs text-red-600">{submitError}</p>}
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="w-full bg-indigo-600 text-white rounded-lg py-2 text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Submitting..." : "Submit"}
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : applications.length === 0 ? (
          <p className="text-center text-sm text-gray-500 dark:text-slate-400">No applications yet.</p>
        ) : (
          applications.map((a) => (
            <div key={a.id} className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 p-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-gray-800 dark:text-white">{a.type}</p>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${statusColor(a.status)}`}>
                  {a.status}
                </span>
              </div>
              {(a.fromDate || a.toDate) && (
                <p className="text-xs text-gray-400 dark:text-slate-500 mb-2">
                  {a.fromDate ? new Date(a.fromDate).toLocaleDateString("en-IN") : "?"} -{" "}
                  {a.toDate ? new Date(a.toDate).toLocaleDateString("en-IN") : "?"}
                </p>
              )}
              <p className="text-sm text-gray-600 dark:text-slate-300 whitespace-pre-line">{a.reason}</p>
              {a.reviewNote && (
                <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-700">
                  <p className="text-xs text-gray-500 dark:text-slate-400 mb-1">Teacher's Note</p>
                  <p className="text-sm text-gray-700 dark:text-slate-200">{a.reviewNote}</p>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
