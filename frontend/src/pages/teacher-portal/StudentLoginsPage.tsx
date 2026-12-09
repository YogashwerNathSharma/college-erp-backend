import { useEffect, useState } from "react";
import axios from "axios";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Teacher — My Class Student Logins
// Lets the class teacher view login status for every student in
// their own section, and generate/reset credentials so they can
// note down the ID + password and share it with the student —
// reducing Admin's manual work. Admin is only needed for edge
// cases outside the teacher's own section.
//
// New, additive page. Does not touch TeacherPortal.tsx logic;
// only reachable via its own route + (optionally) a mobile-home card.
//////////////////////////////////////////////////////

interface StudentCred {
  studentId: string;
  name: string;
  admissionNo: string;
  rollNumber: string | null;
  hasLogin: boolean;
  username: string | null;
  isActive: boolean | null;
  lastUpdated: string | null;
}

interface RevealedCred {
  username: string;
  password: string;
}

export default function StudentLoginsPage() {
  const [students, setStudents] = useState<StudentCred[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, RevealedCred>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/teacher/my-class-students/credentials"));
      setStudents(res.data?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not load students");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const generate = async (studentId: string) => {
    try {
      setBusyId(studentId);
      setActionError(null);
      const res = await axios.post(getFullUrl(`/api/teacher/my-class-students/${studentId}/generate-login`));
      setRevealed((prev) => ({ ...prev, [studentId]: res.data?.data }));
      await load();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Could not generate login");
    } finally {
      setBusyId(null);
    }
  };

  const reset = async (studentId: string) => {
    try {
      setBusyId(studentId);
      setActionError(null);
      const res = await axios.post(getFullUrl(`/api/teacher/my-class-students/${studentId}/reset-password`));
      setRevealed((prev) => ({ ...prev, [studentId]: res.data?.data }));
      await load();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Could not reset password");
    } finally {
      setBusyId(null);
    }
  };

  const regenerate = async (studentId: string) => {
    try {
      setBusyId(studentId);
      setActionError(null);
      const res = await axios.post(getFullUrl(`/api/teacher/my-class-students/${studentId}/regenerate-login`));
      setRevealed((prev) => ({ ...prev, [studentId]: res.data?.data }));
      await load();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Could not regenerate login");
    } finally {
      setBusyId(null);
    }
  };

  const generateAll = async () => {
    try {
      setBulkBusy(true);
      setActionError(null);
      const res = await axios.post(getFullUrl("/api/teacher/my-class-students/generate-login-bulk"));
      const results: any[] = res.data?.data || [];
      const next: Record<string, RevealedCred> = {};
      for (const r of results) {
        if (r.username && r.password) {
          next[r.studentId] = { username: r.username, password: r.password };
        }
      }
      setRevealed((prev) => ({ ...prev, ...next }));
      await load();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Could not generate logins");
    } finally {
      setBulkBusy(false);
    }
  };

  const pendingCount = students.filter((s) => !s.hasLogin).length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-800">My Class — Student Logins</h2>
        <p className="text-sm text-gray-500 mt-1">
          Generate or reset portal login for your students, then note it down and share with them.
        </p>
      </div>

      <div className="space-y-4">
        {pendingCount > 0 && (
          <button
            type="button"
            onClick={generateAll}
            disabled={bulkBusy}
            className="w-full sm:w-auto sm:px-6 bg-indigo-600 text-white rounded-xl py-3 text-sm font-semibold disabled:opacity-60"
          >
            {bulkBusy ? "Generating..." : `Generate login for all ${pendingCount} student(s) without one`}
          </button>
        )}

        {actionError && <p className="text-sm text-red-600 text-center">{actionError}</p>}

        {loading ? (
          <p className="text-center text-sm text-gray-500 py-10">Loading...</p>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : students.length === 0 ? (
          <p className="text-center text-sm text-gray-500">
            You are not currently set as class teacher for any section.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {students.map((s) => {
              const r = revealed[s.studentId];
              return (
                <div key={s.studentId} className="rounded-2xl bg-white shadow-sm border border-gray-100 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-800 truncate">{s.name}</p>
                      <p className="text-xs text-gray-500">
                        Roll {s.rollNumber || "-"} · {s.admissionNo}
                      </p>
                    </div>
                    {s.hasLogin ? (
                      <span className="shrink-0 text-xs font-semibold px-2 py-1 rounded-full bg-green-100 text-green-700">
                        Has Login
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-600">
                        No Login
                      </span>
                    )}
                  </div>

                  {s.username && (
                    <p className="text-xs text-gray-500 mt-2 break-all">
                      Username: <span className="font-mono text-gray-700">{s.username}</span>
                    </p>
                  )}

                  {r && (
                    <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                      <p className="text-xs text-amber-700">Note this down and share with the student:</p>
                      <p className="text-sm font-mono font-semibold text-amber-900 break-all">
                        {r.username} / {r.password}
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2 mt-3">
                    {!s.hasLogin ? (
                      <button
                        type="button"
                        onClick={() => generate(s.studentId)}
                        disabled={busyId === s.studentId}
                        className="flex-1 bg-indigo-600 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyId === s.studentId ? "Generating..." : "Generate Login"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => reset(s.studentId)}
                        disabled={busyId === s.studentId}
                        className="flex-1 bg-gray-700 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyId === s.studentId ? "Resetting..." : "Reset Password"}
                      </button>
                    )}
                    {s.hasLogin && (
                      <button
                        type="button"
                        onClick={() => regenerate(s.studentId)}
                        disabled={busyId === s.studentId}
                        className="flex-1 bg-amber-600 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                        title="Use this if the student's old username (e.g. a short number) doesn't work at login"
                      >
                        {busyId === s.studentId ? "..." : "Fix Login (Regenerate)"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
