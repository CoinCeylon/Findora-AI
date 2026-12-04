import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveDialogState,
  ToastRecord,
  ToastVariant,
  useFeedback,
} from '../context/FeedbackContext';

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const selectors = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  return Array.from(container.querySelectorAll<HTMLElement>(selectors)).filter(
    (el) => !el.hasAttribute('aria-hidden') && el.offsetParent !== null
  );
}

const ToastItemCard: React.FC<{
  item: ToastRecord;
  onDismiss: (id: string) => void;
}> = ({ item, onDismiss }) => {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const duration = item.durationMs ?? 4500;
    if (duration <= 0 || isPaused) return;
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [item.id, item.createdAt, item.durationMs, isPaused, onDismiss]);

  const variantStyles: Record<
    ToastVariant,
    { container: string; iconBg: string; titleColor: string; Icon: React.FC<{ className?: string }> }
  > = {
    success: {
      container: 'findora-glass-elevated text-[#31372B]',
      iconBg: 'bg-emerald-50/80 text-emerald-700',
      titleColor: 'text-[#31372B]',
      Icon: CheckCircle2,
    },
    error: {
      container: 'findora-glass-elevated text-[#31372B]',
      iconBg: 'bg-rose-50/80 text-rose-700',
      titleColor: 'text-rose-800',
      Icon: AlertCircle,
    },
    warning: {
      container: 'findora-glass-elevated text-[#31372B]',
      iconBg: 'bg-amber-50/80 text-amber-700',
      titleColor: 'text-amber-900',
      Icon: AlertTriangle,
    },
    info: {
      container: 'findora-glass-elevated text-[#31372B]',
      iconBg: 'bg-[#E8DEC8]/55 text-[#C93B2B]',
      titleColor: 'text-[#31372B]',
      Icon: Info,
    },
  };

  const style = variantStyles[item.type];
  const IconComp = style.Icon;
  const isUrgent = item.type === 'error' || item.type === 'warning';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={`pointer-events-auto rounded-2xl p-3.5 flex items-start gap-3 transition-all duration-150 ${style.container}`}
    >
      <div
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${style.iconBg}`}
        aria-hidden="true"
      >
        <IconComp className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        {item.title && (
          <p className={`text-xs font-bold leading-snug ${style.titleColor}`}>
            {item.title}
          </p>
        )}
        <p className="text-xs text-[#31372B] leading-relaxed break-words">
          {item.message}
        </p>
        {item.detail && (
          <p className="text-[11px] text-[#5C6355] leading-relaxed break-words">
            {item.detail}
          </p>
        )}
        {item.actionLabel && item.onAction && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                const actionFn = item.onAction;
                onDismiss(item.id);
                actionFn?.();
              }}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg findora-btn-coral text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] focus-visible:ring-offset-1"
            >
              {item.actionLabel}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        className="w-8 h-8 -mr-1 -mt-1 flex items-center justify-center rounded-lg text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
        aria-label="Dismiss notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

const ActiveDialogModal: React.FC<{
  dialog: ActiveDialogState;
}> = ({ dialog }) => {
  const { closeActiveDialog, showToast } = useFeedback();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const promptInputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const isSubmittingRef = useRef(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionErrorDetail, setActionErrorDetail] = useState<string | null>(null);
  const [promptValue, setPromptValue] = useState(
    dialog.kind === 'prompt' ? dialog.options.defaultValue || '' : ''
  );
  const [promptError, setPromptError] = useState<string | null>(null);

  const titleId = useId();
  const descId = useId();
  const inputId = useId();

  // Reset per-dialog local state whenever a new dialog ID mounts
  useEffect(() => {
    setIsProcessing(false);
    isSubmittingRef.current = false;
    setActionError(null);
    setActionErrorDetail(null);
    setPromptError(null);
    setPromptValue(dialog.kind === 'prompt' ? dialog.options.defaultValue || '' : '');
  }, [dialog.id]);

  // Body scroll lock, initial focus, and focus restoration
  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      if (dialog.kind === 'prompt' && promptInputRef.current) {
        promptInputRef.current.focus();
      } else if (cancelBtnRef.current) {
        cancelBtnRef.current.focus();
      } else {
        const focusables = getFocusableElements(dialogRef.current);
        focusables[0]?.focus();
      }
    }, 10);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
    };
  }, [dialog.id, dialog.kind]);

  // Keyboard handling: Escape to dismiss (unless processing) and Tab focus trap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSubmittingRef.current || isProcessing) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        closeActiveDialog(dialog.kind === 'prompt' ? null : false);
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeActiveDialog, dialog.kind, isProcessing]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (isSubmittingRef.current || isProcessing) return;
    closeActiveDialog(dialog.kind === 'prompt' ? null : false);
  };

  const handleCancel = () => {
    if (isSubmittingRef.current || isProcessing) return;
    closeActiveDialog(dialog.kind === 'prompt' ? null : false);
  };

  const executeConfirmAction = async () => {
    if (dialog.kind !== 'confirm_action') return;
    if (isSubmittingRef.current || isProcessing) return;

    isSubmittingRef.current = true;
    setIsProcessing(true);
    setActionError(null);
    setActionErrorDetail(null);

    try {
      const result = await dialog.options.onConfirm();
      if (result && typeof result === 'object' && result.success === false) {
        setActionError(result.error || 'The action could not be completed.');
        if (result.detail) setActionErrorDetail(result.detail);
        return;
      }

      const customMessage =
        (result && typeof result === 'object' && result.message) ||
        dialog.options.successMessage;

      closeActiveDialog(true);

      if (customMessage) {
        showToast({
          type: 'success',
          title: dialog.options.successTitle,
          message: customMessage,
          dedupeKey: `confirm-success:${dialog.options.title}:${customMessage}`,
        });
      }
    } catch (err: any) {
      setActionError(
        err?.message || 'Unable to complete this action. Please review and try again.'
      );
      if (err?.detail && typeof err.detail === 'string') {
        setActionErrorDetail(err.detail);
      }
    } finally {
      isSubmittingRef.current = false;
      setIsProcessing(false);
    }
  };

  const executeAlertRetry = async () => {
    if (dialog.kind !== 'alert' || !dialog.options.onRetry) return;
    if (isSubmittingRef.current || isProcessing) return;

    isSubmittingRef.current = true;
    setIsProcessing(true);
    setActionError(null);
    try {
      await dialog.options.onRetry();
      closeActiveDialog();
    } catch (err: any) {
      setActionError(err?.message || 'Retry failed. Please try again.');
    } finally {
      isSubmittingRef.current = false;
      setIsProcessing(false);
    }
  };

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialog.kind !== 'prompt') return;

    const trimmed = promptValue.trim();
    if (dialog.options.required && !trimmed) {
      setPromptError('This field is required.');
      promptInputRef.current?.focus();
      return;
    }
    if (dialog.options.minLength && trimmed.length < dialog.options.minLength) {
      setPromptError(`Please enter at least ${dialog.options.minLength} characters.`);
      promptInputRef.current?.focus();
      return;
    }
    if (dialog.options.validate) {
      const validationMessage = dialog.options.validate(trimmed);
      if (validationMessage) {
        setPromptError(validationMessage);
        promptInputRef.current?.focus();
        return;
      }
    }

    closeActiveDialog(trimmed);
  };

  const tone =
    dialog.kind === 'alert'
      ? dialog.options.tone === 'error'
        ? 'danger'
        : dialog.options.tone === 'warning'
          ? 'warning'
          : 'primary'
      : dialog.options.tone || (dialog.kind === 'prompt' ? 'primary' : 'danger');

  const iconBoxClass =
    tone === 'danger'
      ? 'bg-rose-50/85 text-rose-700'
      : tone === 'warning'
        ? 'bg-amber-50/85 text-amber-700'
        : 'bg-[#E8DEC8]/55 text-[#C93B2B]';

  const primaryButtonClass =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
      : tone === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
        : 'findora-btn-coral';

  const DialogIcon =
    tone === 'danger'
      ? dialog.kind === 'confirm_action' || dialog.kind === 'confirm'
        ? Trash2
        : AlertCircle
      : tone === 'warning'
        ? AlertTriangle
        : dialog.kind === 'alert' && dialog.options.tone === 'success'
          ? CheckCircle2
          : Info;

  const isAlertDialog = dialog.kind !== 'prompt';

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onMouseDown={handleBackdropClick}
      aria-hidden={false}
    >
      <div
        ref={dialogRef}
        role={isAlertDialog ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="findora-glass-elevated rounded-3xl max-w-md w-full p-5 sm:p-6 text-[#31372B] space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto my-auto"
      >
        {/* Header with Icon and Close */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBoxClass}`}
              aria-hidden="true"
            >
              <DialogIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 pt-0.5">
              <h3 id={titleId} className="font-editorial text-lg font-semibold text-[#31372B] leading-snug">
                {dialog.options.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancel}
            disabled={isProcessing}
            className="w-9 h-9 -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45 transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        {dialog.kind === 'confirm_action' || dialog.kind === 'confirm' ? (
          <div id={descId} className="space-y-3 text-xs text-[#5C6355] leading-relaxed">
            <p>{dialog.options.description}</p>

            {(dialog.options.itemName || dialog.options.itemMeta) && (
              <div className="p-3 glass-surface rounded-xl space-y-0.5">
                {dialog.options.itemName && (
                  <p className="text-xs font-bold text-[#31372B] break-words">
                    {dialog.options.itemName}
                  </p>
                )}
                {dialog.options.itemMeta && (
                  <p className="text-[11px] text-[#5C6355] break-words">
                    {dialog.options.itemMeta}
                  </p>
                )}
              </div>
            )}

            {dialog.options.warningNote && (
              <p className="text-[11px] text-[#5C6355] glass-surface rounded-xl p-2.5">
                {dialog.options.warningNote}
              </p>
            )}

            {actionError && (
              <div
                role="alert"
                className="p-3 bg-rose-50/85 rounded-xl text-rose-800 space-y-1"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-bold">Unable to complete action</p>
                    <p className="text-xs leading-relaxed break-words">{actionError}</p>
                    {actionErrorDetail && (
                      <p className="text-[11px] text-rose-700 leading-relaxed break-words">
                        {actionErrorDetail}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : dialog.kind === 'alert' ? (
          <div id={descId} className="space-y-3 text-xs text-[#5C6355] leading-relaxed">
            <p className="text-xs text-[#31372B] leading-relaxed break-words">
              {dialog.options.message}
            </p>
            {dialog.options.detail && (
              <div className="p-3 glass-surface rounded-xl text-[11px] text-[#5C6355] break-words">
                {dialog.options.detail}
              </div>
            )}
            {actionError && (
              <div
                role="alert"
                className="p-3 bg-rose-50/85 rounded-xl text-xs text-rose-800"
              >
                {actionError}
              </div>
            )}
          </div>
        ) : (
          <form id={`prompt-form-${dialog.id}`} onSubmit={handlePromptSubmit} className="space-y-3">
            {dialog.options.description && (
              <p id={descId} className="text-xs text-[#5C6355] leading-relaxed">
                {dialog.options.description}
              </p>
            )}
            <div className="space-y-1.5">
              <label htmlFor={inputId} className="block text-xs font-semibold text-[#31372B]">
                {dialog.options.label}
                {dialog.options.required && <span className="text-[#C93B2B] ml-0.5">*</span>}
              </label>
              {dialog.options.multiline ? (
                <textarea
                  id={inputId}
                  ref={promptInputRef as React.RefObject<HTMLTextAreaElement>}
                  rows={3}
                  value={promptValue}
                  maxLength={dialog.options.maxLength}
                  onChange={(e) => {
                    setPromptValue(e.target.value);
                    if (promptError) setPromptError(null);
                  }}
                  placeholder={dialog.options.placeholder}
                  className="w-full px-3.5 py-2.5 glass-input rounded-xl text-xs text-[#31372B] focus:outline-none focus:ring-2 focus:ring-[#F95C4B]/20"
                />
              ) : (
                <input
                  id={inputId}
                  ref={promptInputRef as React.RefObject<HTMLInputElement>}
                  type="text"
                  value={promptValue}
                  maxLength={dialog.options.maxLength}
                  onChange={(e) => {
                    setPromptValue(e.target.value);
                    if (promptError) setPromptError(null);
                  }}
                  placeholder={dialog.options.placeholder}
                  className="w-full min-h-[40px] px-3.5 py-2 glass-input rounded-xl text-xs text-[#31372B] focus:outline-none focus:ring-2 focus:ring-[#F95C4B]/20"
                />
              )}
              {promptError && (
                <p role="alert" className="text-[11px] font-medium text-rose-700">
                  {promptError}
                </p>
              )}
            </div>
          </form>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
          {dialog.kind === 'confirm_action' && (
            <>
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={handleCancel}
                disabled={isProcessing}
                className="min-h-[40px] px-4 py-2 rounded-xl glass-btn-secondary text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              >
                {dialog.options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmAction()}
                disabled={isProcessing}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F95C4B] ${
                  actionError ? 'findora-btn-coral' : primaryButtonClass
                }`}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{dialog.options.processingLabel || 'Processing...'}</span>
                  </>
                ) : actionError ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{dialog.options.retryLabel || 'Retry'}</span>
                  </>
                ) : (
                  <span>{dialog.options.confirmLabel || 'Confirm'}</span>
                )}
              </button>
            </>
          )}

          {dialog.kind === 'confirm' && (
            <>
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={handleCancel}
                className="min-h-[40px] px-4 py-2 rounded-xl glass-btn-secondary text-xs font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              >
                {dialog.options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => closeActiveDialog(true)}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F95C4B] ${primaryButtonClass}`}
              >
                {dialog.options.confirmLabel || 'Confirm'}
              </button>
            </>
          )}

          {dialog.kind === 'alert' && (
            <>
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={() => closeActiveDialog()}
                disabled={isProcessing}
                className="min-h-[40px] px-4 py-2 rounded-xl glass-btn-secondary text-xs font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              >
                {dialog.options.closeLabel || 'Close'}
              </button>
              {dialog.options.onRetry && (
                <button
                  type="button"
                  onClick={() => void executeAlertRetry()}
                  disabled={isProcessing}
                  className="min-h-[40px] px-4 py-2 rounded-xl findora-btn-coral text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F95C4B]"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Retrying...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{dialog.options.retryLabel || 'Retry'}</span>
                    </>
                  )}
                </button>
              )}
            </>
          )}

          {dialog.kind === 'prompt' && (
            <>
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={handleCancel}
                className="min-h-[40px] px-4 py-2 rounded-xl glass-btn-secondary text-xs font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              >
                {dialog.options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="submit"
                form={`prompt-form-${dialog.id}`}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F95C4B] ${primaryButtonClass}`}
              >
                {dialog.options.confirmLabel || 'Submit'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const InAppFeedbackOverlay: React.FC = () => {
  const { toasts, activeDialog, dismissToast } = useFeedback();

  return (
    <>
      {/* Accessible Toast Stack (non-blocking, above mobile bottom nav, below modal dialogs) */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-[110] max-w-md w-[calc(100%-1.5rem)] sm:w-[380px] flex flex-col gap-2.5 pointer-events-none"
          aria-label="Notifications"
        >
          {toasts.map((item) => (
            <ToastItemCard key={item.id} item={item} onDismiss={dismissToast} />
          ))}
        </div>
      )}

      {/* Accessible Modal Dialog (Confirmation / Error Alert / Input Prompt) */}
      {activeDialog && <ActiveDialogModal key={activeDialog.id} dialog={activeDialog} />}
    </>
  );
};
