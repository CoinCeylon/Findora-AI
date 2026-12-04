import React, { useState } from 'react';
import { X, Briefcase, Building2, MapPin, DollarSign, CheckCircle2, AlertCircle, FileText, Send } from 'lucide-react';
import { JobPosting } from '../types';
import { MarketplaceService } from '../services/marketplaceService';

interface JobApplyModalProps {
  job: JobPosting | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const JobApplyModal: React.FC<JobApplyModalProps> = ({
  job,
  onClose,
  onSuccess
}) => {
  const [applicantName, setApplicantName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [experienceSummary, setExperienceSummary] = useState('');
  const [coverNote, setCoverNote] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!job) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicantName.trim() || !email.trim()) {
      setError('Full name and email address are required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await MarketplaceService.applyToJob({
        jobId: job.id,
        applicantName: applicantName.trim(),
        applicantEmail: email.trim(),
        applicantPhone: phone.trim() || undefined,
        experienceSummary: experienceSummary.trim() || undefined,
        coverNote: coverNote.trim() || undefined,
        portfolioUrl: portfolioUrl.trim() || undefined,
        resumeUrl: resumeUrl.trim() || undefined
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to submit application.');
      }

      setSuccess(true);
      setTimeout(() => {
        if (onSuccess) onSuccess();
        onClose();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Error submitting application.');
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
            <h3 className="font-editorial text-xl font-semibold text-[#31372B]">Application Submitted</h3>
            <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
              Your application for <strong className="text-[#31372B]">{job.title}</strong> has been sent to <strong className="text-[#31372B]">{job.company_name}</strong>.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1 pr-6">
              <span className="text-[11px] font-mono text-[#C93B2B] font-semibold">
                Candidate Application
              </span>
              <h2 className="font-editorial text-xl font-semibold text-[#31372B]">{job.title}</h2>
              <p className="text-xs text-[#5C6355]">
                Company: <strong className="text-[#31372B]">{job.company_name}</strong> {job.city ? `· ${job.city}` : ''}
              </p>
            </div>

            <div className="p-3.5 glass-surface rounded-xl text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#5C6355]">Employment &amp; Location:</span>
                <span className="font-bold text-[#31372B] capitalize">
                  {job.employment_type.replace('_', ' ')} · {job.remote_type.replace('_', ' ')}
                </span>
              </div>
              {job.pay_min != null && (
                <div className="flex items-center justify-between">
                  <span className="text-[#5C6355]">Compensation:</span>
                  <span className="font-bold font-mono text-[#31372B] tabular-nums">
                    {job.currency} {job.pay_min.toLocaleString()}{job.pay_max ? ` - ${job.pay_max.toLocaleString()}` : '+'} / {job.pay_period}
                  </span>
                </div>
              )}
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
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="e.g. Nimalka Jayawardena"
                  required
                  className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Email Address <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="candidate@example.com"
                    required
                    className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#31372B]">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+94 71 234 5678"
                    className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Experience Summary
                </label>
                <input
                  type="text"
                  value={experienceSummary}
                  onChange={(e) => setExperienceSummary(e.target.value)}
                  placeholder="e.g. 4 years as Frontend Developer with React & TypeScript"
                  className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Cover Note
                </label>
                <textarea
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder="Explain why you are a good fit for this role..."
                  rows={3}
                  className="w-full px-3.5 py-2.5 glass-input text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#31372B]">
                  Portfolio / LinkedIn / Resume Link (Optional)
                </label>
                <input
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full min-h-[42px] px-3.5 py-2.5 glass-input text-xs"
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
                className="min-h-[40px] px-5 py-2 text-xs font-bold findora-btn-coral rounded-xl cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit Application'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
