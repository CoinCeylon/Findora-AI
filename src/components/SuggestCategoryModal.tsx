import React, { useState } from 'react';
import { X, Sparkles, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { MarketplaceService } from '../services/marketplaceService';

interface SuggestCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserEmail?: string;
  onSuccess?: () => void;
}

export const SuggestCategoryModal: React.FC<SuggestCategoryModalProps> = ({
  isOpen,
  onClose,
  currentUserEmail = '',
  onSuccess
}) => {
  const [suggestedName, setSuggestedName] = useState('');
  const [parentGroup, setParentGroup] = useState('Services');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState(currentUserEmail);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestedName.trim()) {
      setError('Please provide the name of the profession or category.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await MarketplaceService.suggestCategory({
        suggestedName: suggestedName.trim(),
        parentGroup,
        description: description.trim(),
        userEmail: email.trim() || undefined
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to submit suggestion.');
      }

      setSuccess(true);
      setTimeout(() => {
        if (onSuccess) onSuccess();
        onClose();
        setSuccess(false);
        setSuggestedName('');
        setDescription('');
      }, 1800);
    } catch (err: any) {
      setError(err.message || 'An error occurred while submitting.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg findora-glass-elevated rounded-3xl p-6 sm:p-7 relative max-h-[90dvh] overflow-y-auto text-[#31372B]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="suggest-category-title"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#31372B]/8 transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {success ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 bg-emerald-500/12 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-[0_8px_20px_-8px_rgba(16,185,129,0.28)]">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-editorial text-xl font-bold text-[#31372B]">Suggestion Submitted</h3>
            <p className="text-xs text-[#5C6355] max-w-md mx-auto leading-relaxed">
              Thank you. Platform administrators will review and enable &ldquo;{suggestedName}&rdquo; shortly.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5 pr-8">
              <p className="text-xs font-semibold text-[#C93B2B] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Marketplace Categories</span>
              </p>
              <h2 id="suggest-category-title" className="font-editorial text-2xl font-bold text-[#31372B] tracking-tight">
                Suggest a Profession or Service
              </h2>
              <p className="text-xs text-[#5C6355]">
                Propose a trade, subject, or service category for platform review.
              </p>
            </div>

            {error && (
              <div className="p-3 bg-red-500/10 backdrop-blur-md rounded-xl text-red-700 text-xs flex items-center gap-2 shadow-[0_6px_18px_-8px_rgba(220,38,38,0.22)]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#31372B]">
                Profession or Category Name <span className="text-[#C93B2B]">*</span>
              </label>
              <input
                type="text"
                value={suggestedName}
                onChange={(e) => setSuggestedName(e.target.value)}
                placeholder="e.g. Solar Panel Installer, Music Tutor, Physiotherapist"
                required
                className="w-full px-3.5 py-2.5 glass-input text-sm placeholder-[#5C6355]/70"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#31372B]">
                Primary Group <span className="text-[#C93B2B]">*</span>
              </label>
              <select
                value={parentGroup}
                onChange={(e) => setParentGroup(e.target.value)}
                className="w-full px-3.5 py-2.5 glass-input text-sm"
              >
                <option value="Services">Services (General, On-Demand, Creative)</option>
                <option value="Education">Education &amp; Tutoring (Teachers, Classes, Institutes)</option>
                <option value="Jobs & Work">Jobs &amp; Recruitment (Roles, Trades, Positions)</option>
                <option value="Healthcare">Healthcare &amp; Wellness (Ayurveda, Medical, Clinics)</option>
                <option value="Trades">Trades &amp; Construction (Carpentry, Electrical, Plumbing)</option>
                <option value="Hospitality">Hospitality &amp; Dining (Hotels, Catering, Cafes)</option>
                <option value="Logistics">Logistics &amp; Courier (Transport, Delivery, Drivers)</option>
                <option value="Personal Care">Personal Care &amp; Beauty (Salons, Spas, Styling)</option>
                <option value="Technical">Technical &amp; Automotive (Mechanics, Repairs, IT)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#31372B]">
                Description (Optional)
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe the providers or services in this category..."
                rows={3}
                className="w-full px-3.5 py-2.5 glass-input text-xs placeholder-[#5C6355]/70"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#31372B]">
                Contact Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 glass-input text-xs placeholder-[#5C6355]/70"
              />
            </div>

            <div className="pt-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2.5 min-h-[40px] text-xs font-semibold glass-btn-secondary cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 min-h-[40px] text-xs font-semibold findora-btn-coral rounded-xl flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit Suggestion'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
