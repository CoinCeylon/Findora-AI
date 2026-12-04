import React, { useState } from 'react';
import { X, GraduationCap, Calendar, Clock, DollarSign, CheckCircle2, AlertCircle, BookOpen } from 'lucide-react';
import { EducationClass } from '../types';
import { MarketplaceService } from '../services/marketplaceService';

interface EducationEnrollModalProps {
  educationClass: EducationClass | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const EducationEnrollModal: React.FC<EducationEnrollModalProps> = ({
  educationClass,
  onClose,
  onSuccess
}) => {
  const [studentName, setStudentName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!educationClass) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim() || !phone.trim()) {
      setError('Student name and contact phone are required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await MarketplaceService.enrollInClass({
        classId: educationClass.id,
        studentName: studentName.trim(),
        guardianName: guardianName.trim() || undefined,
        studentEmail: email.trim() || undefined,
        studentPhone: phone.trim(),
        notes: notes.trim() || undefined
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to submit enrollment request.');
      }

      setSuccess(true);
      setTimeout(() => {
        if (onSuccess) onSuccess();
        onClose();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Error submitting enrollment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg findora-glass-elevated rounded-3xl p-6 sm:p-7 relative max-h-[92dvh] overflow-y-auto text-[#31372B]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-[#5C6355] hover:text-[#31372B] glass-btn-secondary rounded-xl cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {success ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 bg-emerald-500/12 text-emerald-700 rounded-xl flex items-center justify-center mx-auto shadow-[0_8px_20px_-8px_rgba(16,185,129,0.28)]">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-editorial text-xl font-semibold text-[#31372B]">Enrollment Request Sent</h3>
            <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
              Your placement request for <strong className="text-[#31372B]">{educationClass.title}</strong> has been sent to {educationClass.teacher_name}.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1 pr-6">
              <span className="text-[11px] font-mono text-[#C93B2B] font-semibold">
                Student Enrollment Request
              </span>
              <h2 className="font-editorial text-xl font-semibold text-[#31372B]">{educationClass.title}</h2>
              <p className="text-xs text-[#5C6355]">
                Instructor: <strong className="text-[#31372B]">{educationClass.teacher_name}</strong> {educationClass.institution_name ? `· ${educationClass.institution_name}` : ''}
              </p>
            </div>

            <div className="p-3.5 glass-surface rounded-xl text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#5C6355]">Subject &amp; Level:</span>
                <span className="font-bold text-[#31372B]">{educationClass.subject} ({educationClass.level})</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5C6355]">Teaching Format:</span>
                <span className="font-medium text-[#31372B] capitalize">{educationClass.format.replace('_', ' ')}</span>
              </div>
              {educationClass.schedule_details && (
                <div className="flex items-center justify-between">
                  <span className="text-[#5C6355]">Schedule:</span>
                  <span className="font-medium text-[#31372B]">{educationClass.schedule_details}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2.5 mt-1 rounded-xl bg-[#FAF7EE]/45 px-2.5 py-2">
                <span className="text-[#5C6355]">Tuition Fee:</span>
                <span className="font-bold font-mono text-[#31372B] tabular-nums">
                  {educationClass.currency} {educationClass.fee.toLocaleString()} / {educationClass.fee_type === 'per_class' ? 'class' : 'month'}
                </span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-500/10 backdrop-blur-md rounded-xl text-red-800 text-xs flex items-center gap-2 shadow-[0_6px_18px_-8px_rgba(220,38,38,0.22)]">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Student Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Kasun Fernando"
                  required
                  className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Parent / Guardian Name (If applicable)
                </label>
                <input
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder="e.g. Priyantha Fernando"
                  className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Contact Phone <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+94 77 123 4567"
                    required
                    className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Notes / Preferred Timings
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Specify current school, syllabus, or topics needed..."
                  rows={2}
                  className="w-full px-3.5 py-2.5 glass-input text-xs"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold glass-btn-secondary rounded-xl cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[40px] px-5 py-2 text-xs font-bold findora-btn-coral rounded-xl cursor-pointer whitespace-nowrap"
              >
                {isSubmitting ? 'Submitting...' : 'Request Placement'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
