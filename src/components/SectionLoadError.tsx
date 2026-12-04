import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { sanitizeUserErrorMessage, FRIENDLY_LISTINGS_ERROR } from '../utils/safeErrorMessages';

interface SectionLoadErrorProps {
  title?: string;
  message?: string | null;
  onRetry?: () => void;
  isRetrying?: boolean;
  compact?: boolean;
}

export const SectionLoadError: React.FC<SectionLoadErrorProps> = ({
  title = 'Unable to load this section',
  message,
  onRetry,
  isRetrying = false,
  compact = false
}) => {
  const safeMessage = sanitizeUserErrorMessage(message, FRIENDLY_LISTINGS_ERROR);

  if (compact) {
    return (
      <div
        role="alert"
        className="findora-glass bg-[#F95C4B]/[0.08] rounded-2xl p-4 flex items-center justify-between gap-3 text-xs shadow-[0_10px_28px_-12px_rgba(249,92,75,0.24)]"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertCircle className="w-4 h-4 text-[#F95C4B] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-semibold text-[#31372B]">{title}</div>
            <p className="text-[#5C6355] mt-0.5">{safeMessage}</p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className="min-h-[36px] px-3.5 py-1.5 glass-btn-secondary text-[#31372B] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#F95C4B] ${isRetrying ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="findora-glass rounded-2xl p-8 text-center space-y-3.5 shadow-[0_12px_32px_-12px_rgba(249,92,75,0.2)]"
    >
      <div className="w-12 h-12 rounded-2xl bg-[#F95C4B]/12 flex items-center justify-center mx-auto shadow-[0_8px_20px_-8px_rgba(249,92,75,0.28)]">
        <AlertCircle className="w-6 h-6 text-[#F95C4B]" />
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-[#31372B]">{title}</h3>
        <p className="text-xs text-[#5C6355] max-w-md mx-auto leading-relaxed">{safeMessage}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          disabled={isRetrying}
          onClick={onRetry}
          className="min-h-[40px] px-5 py-2 findora-btn-coral rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
};
