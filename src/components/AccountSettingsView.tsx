import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { AccountDeletionBlocker, AccountDeletionPreview } from '../types';
import { getAccountTypeDisplayLabel } from '../data/accountTypes';

const CONFIRM_PHRASE = 'DELETE MY ACCOUNT';

export const AccountSettingsView: React.FC = () => {
  const {
    currentUser,
    setActiveView,
    getAccountDeletionPreview,
    reauthenticateForAccountDeletion,
    deleteOwnAccount,
    retryAccountDeletionCleanup
  } = useApp();
  const { toast } = useFeedback();

  const [preview, setPreview] = useState<AccountDeletionPreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Re-authentication state
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [reauthToken, setReauthToken] = useState<string | null>(null);
  const [reauthExpiresAt, setReauthExpiresAt] = useState<string | null>(null);

  // Explicit confirmations
  const [explicitConfirmed, setExplicitConfirmed] = useState(false);
  const [typedPhrase, setTypedPhrase] = useState('');

  // Final Confirmation Dialog & Deletion Execution
  const [isFinalDialogOpen, setIsFinalDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const [isRetryableCleanup, setIsRetryableCleanup] = useState(false);
  const [isRetryingCleanup, setIsRetryingCleanup] = useState(false);

  const isProtectedGovernanceAccount = Boolean(
    currentUser?.isMasterAdmin ||
    currentUser?.isPlatformApprover ||
    currentUser?.accountType === 'master_admin' ||
    currentUser?.accountType === 'platform_approver'
  );

  const loadPreview = useCallback(async () => {
    if (!currentUser || isProtectedGovernanceAccount) return;
    setIsLoadingPreview(true);
    setPreviewError(null);
    const res = await getAccountDeletionPreview();
    if (!res.success || !res.preview) {
      setPreviewError(res.error || 'Unable to verify account deletion eligibility right now.');
    } else {
      setPreview(res.preview);
      if (res.preview.resumableJob) {
        setIsRetryableCleanup(true);
      }
    }
    setIsLoadingPreview(false);
  }, [currentUser, isProtectedGovernanceAccount, getAccountDeletionPreview]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  // Invalidate local reauth token if it has expired
  useEffect(() => {
    if (!reauthExpiresAt) return;
    const msLeft = new Date(reauthExpiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      setReauthToken(null);
      setReauthExpiresAt(null);
      return;
    }
    const timer = setTimeout(() => {
      setReauthToken(null);
      setReauthExpiresAt(null);
    }, msLeft);
    return () => clearTimeout(timer);
  }, [reauthExpiresAt]);

  useEffect(() => {
    if (!isFinalDialogOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        setIsFinalDialogOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isFinalDialogOpen, isDeleting]);

  const handleBackToWorkspace = () => {
    if (!currentUser) {
      setActiveView('home');
      return;
    }
    if (currentUser.isMasterAdmin || currentUser.role === 'admin') {
      if (currentUser.approvalStatus !== 'approved' && !currentUser.isMasterAdmin) {
        setActiveView('pending_approval');
      } else if (currentUser.isDriver || currentUser.accountType === 'driver') {
        setActiveView('driver');
      } else {
        setActiveView('admin');
      }
      return;
    }
    if (
      ['store_admin', 'service_provider', 'driver', 'educational_provider', 'employer'].includes(currentUser.accountType) &&
      currentUser.approvalStatus !== 'approved'
    ) {
      setActiveView('pending_approval');
      return;
    }
    if (currentUser.isDriver || currentUser.accountType === 'driver') {
      setActiveView('driver');
      return;
    }
    setActiveView('profile');
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setReauthError('Enter your current password.');
      return;
    }
    setIsVerifyingPassword(true);
    setReauthError(null);
    const res = await reauthenticateForAccountDeletion(password);
    setIsVerifyingPassword(false);
    if (!res.success || !res.reauthToken) {
      setReauthToken(null);
      setReauthExpiresAt(null);
      setReauthError(res.error || 'Password verification failed.');
      return;
    }
    setPassword('');
    setReauthToken(res.reauthToken);
    setReauthExpiresAt(res.expiresAt || null);
    toast.success('Identity verified. You may proceed to confirm permanent deletion.');
  };

  const handleOpenFinalDialog = () => {
    setDeletionError(null);
    if (!preview?.eligible) return;
    if (!reauthToken) {
      setReauthError('Verify your current password first.');
      return;
    }
    if (!explicitConfirmed || typedPhrase.trim() !== CONFIRM_PHRASE) return;
    setIsFinalDialogOpen(true);
  };

  const handleConfirmPermanentDelete = async () => {
    if (!reauthToken) {
      setIsFinalDialogOpen(false);
      setReauthError('Your password verification expired. Verify your password again.');
      return;
    }
    setIsDeleting(true);
    setDeletionError(null);

    const outcome = await deleteOwnAccount({
      reauthToken,
      confirmPhrase: typedPhrase.trim(),
      explicitConfirmed
    });

    setIsDeleting(false);

    if (!outcome.success || !outcome.accountDeleted || !outcome.complete) {
      setIsFinalDialogOpen(false);
      if (outcome.blockers && outcome.blockers.length > 0) {
        setPreview((prev) =>
          prev ? { ...prev, eligible: false, blockers: outcome.blockers || [] } : prev
        );
      }
      if (outcome.retryable) {
        setIsRetryableCleanup(true);
      }
      if (outcome.error?.toLowerCase().includes('re-auth')) {
        setReauthToken(null);
        setReauthExpiresAt(null);
      }
      setDeletionError(outcome.error || 'Account deletion did not complete. Nothing was falsely marked complete.');
      return;
    }

    setIsFinalDialogOpen(false);
    toast.success('Your account and personal data have been permanently deleted.');
  };

  const handleRetryCleanup = async () => {
    setIsRetryingCleanup(true);
    setDeletionError(null);
    const outcome = await retryAccountDeletionCleanup();
    setIsRetryingCleanup(false);

    if (!outcome.success || !outcome.accountDeleted || !outcome.complete) {
      setIsRetryableCleanup(Boolean(outcome.retryable));
      setDeletionError(outcome.error || 'Pending cleanup retry did not complete yet.');
      return;
    }

    toast.success('Pending media and account cleanup has completed and been verified.');
  };

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto my-8 findora-glass-elevated rounded-3xl p-8 text-center space-y-4 text-[#31372B]">
        <div className="w-12 h-12 rounded-xl glass-surface text-[#F95C4B] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="font-editorial text-2xl font-bold text-[#31372B]">Sign in required</h1>
          <p className="text-xs text-[#5C6355]">
            Sign in to view Account Settings or manage permanent account deletion.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
          <button
            type="button"
            onClick={() => setActiveView('sign_in')}
            className="findora-btn-coral min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="glass-btn-secondary min-h-[44px] px-5 py-2.5 text-xs font-semibold cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const accountRoleLabel = getAccountTypeDisplayLabel(
    currentUser.accountType,
    currentUser.providerType || currentUser.requestedProviderType,
    currentUser.retailCategory
  );
  const canOpenFinalDialog = Boolean(
    preview?.eligible &&
    reauthToken &&
    explicitConfirmed &&
    typedPhrase.trim() === CONFIRM_PHRASE &&
    !isDeleting
  );

  return (
    <div className="max-w-4xl mx-auto space-y-5 text-[#31372B] pb-8">
      {/* Top Bar */}
      <div className="findora-glass rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleBackToWorkspace}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C93B2B] hover:text-[#F95C4B] cursor-pointer mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to workspace</span>
          </button>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#31372B]">
            Account Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#5C6355]">
            Review your account identity, privacy disclosures, and permanent deletion controls.
          </p>
        </div>

        <div className="glass-surface rounded-2xl px-4 py-3 text-xs space-y-0.5 shrink-0">
          <div className="font-bold text-[#31372B]">{currentUser.name}</div>
          <div className="font-mono text-[#5C6355] break-all">{currentUser.email}</div>
          <div className="text-[11px] font-semibold text-[#C93B2B] pt-0.5">
            {accountRoleLabel} · {currentUser.approvalStatus}
          </div>
        </div>
      </div>

      {/* Master Admin / Platform Governance Guard */}
      {isProtectedGovernanceAccount ? (
        <div className="findora-glass rounded-3xl p-6 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl glass-surface text-[#F95C4B] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                Protected Governance Account
              </h2>
              <p className="text-xs sm:text-sm text-[#5C6355] leading-relaxed">
                Self-service account deletion is permanently disabled for the Master Administrator and delegated governance accounts to prevent accidental lockout of platform approvals, taxonomy controls, and security oversight.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Resumable Partial Cleanup Notice (when DB deleted but ImageKit/Auth retry needed) */}
          {(isRetryableCleanup || preview?.resumableJob) && (
            <div className="bg-amber-500/12 backdrop-blur-md shadow-[0_12px_32px_-12px_rgba(245,158,11,0.22)] rounded-3xl p-5 space-y-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <h2 className="text-sm font-bold text-amber-950">
                    Pending Account Cleanup Verification
                  </h2>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {preview?.resumableJob?.lastError ||
                      deletionError ||
                      'Database records were cleaned up, but media or authentication removal requires verification before completion.'}
                  </p>
                  {preview?.resumableJob && (
                    <p className="text-[11px] font-mono text-amber-800">
                      Job status: {preview.resumableJob.status} · Pending media assets: {preview.resumableJob.pendingAssetCount}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isRetryingCleanup}
                  onClick={() => void handleRetryCleanup()}
                  className="min-h-[44px] px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isRetryingCleanup ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying Cleanup...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Pending Cleanup Now</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Eligibility / Pre-flight Loading & Error States */}
          {isLoadingPreview && !preview && (
            <div className="findora-glass rounded-3xl p-6 flex items-center gap-3 text-xs text-[#5C6355]">
              <Loader2 className="w-4 h-4 animate-spin text-[#F95C4B]" />
              <span>Checking active orders, rides, bookings, and stored media assets...</span>
            </div>
          )}

          {previewError && (
            <div className="bg-red-500/10 backdrop-blur-md shadow-[0_12px_32px_-12px_rgba(239,68,68,0.22)] rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-800">
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{previewError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadPreview()}
                className="glass-btn-secondary min-h-[44px] px-4 py-2 text-red-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Check</span>
              </button>
            </div>
          )}

          {/* Active Transactions Blocker Panel */}
          {preview && preview.blockers.length > 0 && (
            <div className="findora-glass rounded-3xl shadow-[0_14px_36px_-12px_rgba(245,158,11,0.24)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/14 text-amber-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-editorial text-lg font-bold text-[#31372B]">
                      Resolve Active Transactions Before Deleting
                    </h2>
                    <p className="text-xs text-[#5C6355] mt-0.5">
                      Permanent account deletion is paused while orders, rides, bookings, or unpaid repair bills are actively in progress.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isLoadingPreview}
                  onClick={() => void loadPreview()}
                  className="glass-btn-secondary min-h-[44px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPreview ? 'animate-spin' : ''}`} />
                  <span>Re-check Eligibility</span>
                </button>
              </div>

              <div className="space-y-3">
                {preview.blockers.map((blocker: AccountDeletionBlocker) => (
                  <div
                    key={blocker.category}
                    className="p-4 glass-surface rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-xs sm:text-sm font-bold text-[#31372B] tabular-nums">
                        {blocker.title}
                      </div>
                      <p className="text-xs text-[#5C6355]">{blocker.description}</p>
                      <p className="text-xs font-medium text-[#31372B]">{blocker.resolutionAction}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView(blocker.targetView)}
                      className="glass-btn-secondary min-h-[44px] px-4 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <span>Open &amp; Resolve</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#F95C4B]" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Data Scope Disclosure Cards */}
          {preview && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="findora-glass rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between pb-1">
                  <h2 className="font-editorial text-base font-bold text-[#31372B]">What Will Be Permanently Removed</h2>
                  <span className="text-[11px] font-mono text-[#5C6355] tabular-nums">
                    {preview.accountSummary.imagekitAssetCount} media file{preview.accountSummary.imagekitAssetCount === 1 ? '' : 's'}
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-[#5C6355] leading-relaxed list-disc pl-4">
                  {preview.disclosures.willDelete.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="findora-glass rounded-3xl p-5 space-y-3">
                <div className="pb-1">
                  <h2 className="font-editorial text-base font-bold text-[#31372B]">What Is Preserved &amp; Anonymized</h2>
                </div>
                <ul className="space-y-2 text-xs text-[#5C6355] leading-relaxed list-disc pl-4">
                  {preview.disclosures.willRetainAnonymized.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Danger Zone: Delete account permanently */}
          <div className="findora-glass rounded-3xl shadow-[0_14px_38px_-14px_rgba(239,68,68,0.22)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-1">
              <div className="space-y-1">
                <span className="text-xs font-mono font-semibold text-red-700 uppercase tracking-wider">
                  Danger Zone
                </span>
                <h2 className="font-editorial text-xl font-bold text-[#31372B]">
                  Delete account permanently
                </h2>
                <p className="text-xs text-[#5C6355] leading-relaxed">
                  Once deleted, your account, sign-in credentials, profile, and owned business listings cannot be recovered. Complete all three verification steps below.
                </p>
              </div>
            </div>

            {deletionError && (
              <div className="p-3.5 bg-red-500/10 backdrop-blur-md shadow-[0_8px_24px_-10px_rgba(239,68,68,0.2)] rounded-2xl text-xs text-red-800 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{deletionError}</span>
              </div>
            )}

            {/* Step 1: Recent Re-authentication */}
            <div className="p-4 glass-surface rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#F95C4B]" />
                  <h3 className="text-xs sm:text-sm font-bold text-[#31372B]">
                    1. Re-authenticate with your password
                  </h3>
                </div>
                {reauthToken && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verified</span>
                  </span>
                )}
              </div>

              {!reauthToken ? (
                <form onSubmit={handleVerifyPassword} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setReauthError(null);
                        }}
                        placeholder="Enter your current account password"
                        autoComplete="current-password"
                        disabled={!preview?.eligible || isVerifyingPassword}
                        className="glass-input w-full min-h-[44px] pl-3.5 pr-10 py-2 text-xs text-[#31372B] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={!preview?.eligible || !password || isVerifyingPassword}
                      className="findora-btn-obsidian min-h-[44px] px-4 py-2 disabled:opacity-40 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      {isVerifyingPassword ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <span>Verify Password</span>
                      )}
                    </button>
                  </div>
                  {reauthError && (
                    <p className="text-xs text-red-700 font-medium">{reauthError}</p>
                  )}
                </form>
              ) : (
                <p className="text-xs text-[#5C6355]">
                  Password verified for <span className="font-mono text-[#31372B]">{currentUser.email}</span>. Verification expires automatically in 5 minutes.
                </p>
              )}
            </div>

            {/* Step 2: Explicit Confirmation Checkbox */}
            <label className="flex items-start gap-3 p-4 glass-surface rounded-2xl cursor-pointer">
              <input
                type="checkbox"
                checked={explicitConfirmed}
                onChange={(e) => setExplicitConfirmed(e.target.checked)}
                disabled={!preview?.eligible}
                className="mt-0.5 w-4 h-4 accent-red-600 rounded cursor-pointer disabled:opacity-50"
              />
              <span className="text-xs text-[#31372B] leading-relaxed">
                <strong>2. Explicit confirmation:</strong> I understand that deleting my account permanently removes my login, personal profile, saved items, and owned store/provider listings and media, and that completed/historical transaction records are anonymized for compliance.
              </span>
            </label>

            {/* Step 3: Typed Confirmation Phrase */}
            <div className="p-4 glass-surface rounded-2xl space-y-2">
              <label htmlFor="delete-account-phrase" className="block text-xs font-bold text-[#31372B]">
                3. Type <span className="font-mono text-red-700 bg-red-500/12 px-2 py-0.5 rounded-md">{CONFIRM_PHRASE}</span> to continue:
              </label>
              <input
                id="delete-account-phrase"
                type="text"
                value={typedPhrase}
                onChange={(e) => setTypedPhrase(e.target.value)}
                placeholder={CONFIRM_PHRASE}
                disabled={!preview?.eligible}
                autoComplete="off"
                spellCheck={false}
                className="glass-input w-full min-h-[44px] px-3.5 py-2 text-xs font-mono text-[#31372B] disabled:opacity-50"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <p className="text-[11px] text-[#5C6355]">
                {preview && !preview.eligible
                  ? 'Resolve the active transaction blockers above before deletion can proceed.'
                  : 'Clicking below opens a final confirmation dialog before anything is deleted.'}
              </p>
              <button
                type="button"
                disabled={!canOpenFinalDialog}
                onClick={handleOpenFinalDialog}
                className="min-h-[44px] px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-[#31372B]/10 disabled:text-[#5C6355] disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete account permanently</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Final Confirmation Dialog */}
      {isFinalDialogOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="final-delete-dialog-title"
        >
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-6 space-y-4 text-[#31372B]">
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-500/12 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsFinalDialogOpen(false)}
                className="glass-btn-secondary p-1.5 rounded-xl cursor-pointer disabled:opacity-50"
                aria-label="Cancel deletion"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h3 id="final-delete-dialog-title" className="font-editorial text-xl font-bold text-[#31372B]">
                Confirm Permanent Account Deletion
              </h3>
              <p className="text-xs text-[#5C6355] leading-relaxed">
                This will permanently delete <strong className="font-mono text-[#31372B]">{currentUser.email}</strong>, sign you out, clear cached session data, remove your owned ImageKit uploads, and anonymize any retained financial records. This action cannot be undone.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setIsFinalDialogOpen(false)}
                className="glass-btn-secondary min-h-[44px] px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmPermanentDelete()}
                className="min-h-[44px] px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting Account &amp; Media...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Permanently Delete Account</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
