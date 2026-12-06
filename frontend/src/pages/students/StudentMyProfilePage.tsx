import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student mobile "My Profile" view — read-only.
// New, additive page. Uses the existing, already-working
// GET /api/student-portal/me endpoint.
//////////////////////////////////////////////////////

interface StudentProfile {
  id: string;
  firstName: string;
  lastName: string;
  fullName?: string;
  email: string;
  phone: string;
  gender: string;
  dob: string;
  bloodGroup: string;
  address: string;
  photoUrl: string;
  admissionNo: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
  fatherName: string;
  motherName: string;
  fatherPhone: string;
  motherPhone: string;
  guardianName: string;
  guardianPhone: string;
}

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm font-medium text-gray-800 text-right">{value}</span>
    </div>
  );
}

export default function StudentMyProfilePage() {
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(getFullUrl("/api/student-portal/me"));
        if (!cancelled) setProfile(res.data?.data || null);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load profile");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal/home" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold">My Profile</h1>
      </div>

      <div className="px-4 pt-6 pb-8">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : !profile ? (
          <p className="text-center text-sm text-gray-500">No profile data found.</p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-indigo-100 flex items-center justify-center text-xl font-bold text-indigo-700 overflow-hidden">
                {profile.photoUrl ? (
                  <img src={profile.photoUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  profile.firstName?.charAt(0) || "S"
                )}
              </div>
              <div>
                <p className="text-base font-bold text-gray-800">
                  {profile.fullName || `${profile.firstName} ${profile.lastName}`}
                </p>
                <p className="text-xs text-gray-500">
                  {profile.className} {profile.sectionName ? `- ${profile.sectionName}` : ""}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Basic Info</h3>
              <Row label="Admission No." value={profile.admissionNo} />
              <Row label="Roll No." value={profile.rollNumber} />
              <Row label="Academic Year" value={profile.academicYear} />
              <Row label="Gender" value={profile.gender} />
              <Row label="DOB" value={profile.dob ? new Date(profile.dob).toLocaleDateString("en-IN") : undefined} />
              <Row label="Blood Group" value={profile.bloodGroup} />
              <Row label="Email" value={profile.email} />
              <Row label="Phone" value={profile.phone} />
              <Row label="Address" value={profile.address} />
            </div>

            <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Parent / Guardian</h3>
              <Row label="Father" value={profile.fatherName} />
              <Row label="Father Phone" value={profile.fatherPhone} />
              <Row label="Mother" value={profile.motherName} />
              <Row label="Mother Phone" value={profile.motherPhone} />
              <Row label="Guardian" value={profile.guardianName} />
              <Row label="Guardian Phone" value={profile.guardianPhone} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
