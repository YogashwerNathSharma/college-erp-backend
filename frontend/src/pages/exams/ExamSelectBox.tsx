// ExamSelectBox.tsx — the "Select Exam" box at the top of Exam Schedule,
// Question Papers and Invigilators (was copy-pasted in all three pages).
import React from "react";

export default function ExamSelectBox({ exams, value, onChange }: {
  exams: { id: string; name: string; class?: { name?: string } | null }[];
  value: string;
  onChange: (examId: string) => void;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Select Exam
          </label>
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-lg border-gray-300 shadow-sm focus:border-primary-500 focus:ring-primary-500 text-sm"
          >
            <option value="">-- Select Exam --</option>
            {exams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.name} {exam.class ? `(${exam.class.name})` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
