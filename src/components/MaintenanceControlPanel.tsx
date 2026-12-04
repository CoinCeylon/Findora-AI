import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  ShieldCheck, 
  Clock, 
  Calendar, 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw, 
  Radio, 
  Info, 
  Lock, 
  Eye, 
  Power,
  RotateCcw,
  Sparkles,
  ExternalLink,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface MaintenanceControlPanelProps {
  onPreviewScreen?: () => void;
  className?: string;
}

export const MaintenanceControlPanel: React.FC<MaintenanceControlPanelProps> = ({ 
  onPreviewScreen,
  className = ''
}) => {
  const { 
    currentUser, 
    maintenanceState, 
    setMaintenanceMode, 
    refreshMaintenanceState 
  } = useApp();

  // Local form state
  const [message, setMessage] = useState<string>(
    maintenanceState.message || 'We’re performing scheduled maintenance. Please try again soon.'
  );
  
  // Format estimated return time for datetime-local input
  const getInitialDateTimeString = (isoString?: string | null) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return '';
      // Convert to local YYYY-MM-DDTHH:mm
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return '';
    }
  };

  const [estimatedReturnTimeInput, setEstimatedReturnTimeInput] = useState<string>(
    getInitialDateTimeString(maintenanceState.estimatedReturnTime)
  );

  // Sync from props/context when maintenanceState updates from Supabase Realtime
  useEffect(() => {
    if (maintenanceState.message) {
      setMessage(maintenanceState.message);
    }
    setEstimatedReturnTimeInput(getInitialDateTimeString(maintenanceState.estimatedReturnTime));
  }, [maintenanceState.message, maintenanceState.estimatedReturnTime]);

  // Confirmation modal states
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<'enable' | 'disable' | null>(null);

  // Operation state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [isCheckingRealtime, setIsCheckingRealtime] = useState(false);

  // Security check: strictly require Master Admin
  if (!currentUser?.isMasterAdmin) {
    return (
      <div className="findora-glass rounded-2xl p-6 text-center space-y-3">
        <div className="w-10 h-10 rounded-xl bg-rose-50/90 text-rose-700 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-editorial text-base font-semibold text-[#31372B]">Access Restricted</h3>
        <p className="text-xs text-[#5C6355] max-w-md mx-auto">
          Platform Maintenance controls are restricted to authorized Master Administrators.
        </p>
      </div>
    );
  }

  // Quick preset messages
  const MESSAGE_PRESETS = [
    'We’re performing scheduled maintenance. Please try again soon.',
    'Platform upgrade in progress: Local store inventory and discovery systems are undergoing scheduled maintenance. Services will resume shortly.',
    'Database infrastructure optimization in progress. Customer accounts, orders, and store inventory are securely preserved.'
  ];

  // Quick preset times
  const handleApplyTimePreset = (minutesToAdd: number) => {
    const target = new Date(Date.now() + minutesToAdd * 60 * 1000);
    const pad = (n: number) => n.toString().padStart(2, '0');
    const formatted = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
    setEstimatedReturnTimeInput(formatted);
  };

  const handleClearTime = () => {
    setEstimatedReturnTimeInput('');
  };

  // Trigger Confirmation Modal
  const requestToggle = (enable: boolean) => {
    setErrorMessage(null);
    setSuccessBanner(null);
    if (enable) {
      setPendingAction('enable');
      setShowConfirmModal(true);
    } else {
      setPendingAction('disable');
      setShowConfirmModal(true);
    }
  };

  // Perform Toggle execution via AppContext and Server API
  const handleExecuteMaintenanceChange = async () => {
    if (!pendingAction) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessBanner(null);

    const willBeEnabled = pendingAction === 'enable';
    
    // Convert datetime-local string to ISO
    let returnTimeIso: string | null = null;
    if (estimatedReturnTimeInput.trim()) {
      try {
        const parsed = new Date(estimatedReturnTimeInput);
        if (!isNaN(parsed.getTime())) {
          returnTimeIso = parsed.toISOString();
        }
      } catch {
        returnTimeIso = null;
      }
    }

    try {
      const res = await setMaintenanceMode({
        isEnabled: willBeEnabled,
        message: message.trim() || 'We’re performing scheduled maintenance. Please try again soon.',
        estimatedReturnTime: willBeEnabled ? returnTimeIso : null
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to update maintenance mode. Supabase verification failed.');
      } else {
        setShowConfirmModal(false);
        setSuccessBanner(
          willBeEnabled
            ? 'Maintenance Mode has been activated worldwide. Public visitor traffic and store merchant portals are now held in real time.'
            : 'Maintenance Mode has been disabled. Full platform access is restored immediately for all users.'
        );
        // Auto-dismiss banner after 6 seconds
        setTimeout(() => setSuccessBanner(null), 6000);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network communication error with server API.');
    } finally {
      setIsSubmitting(false);
      setPendingAction(null);
    }
  };

  // Handle Save Message / Return Time without toggling enabled state
  const handleSaveConfigOnly = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessBanner(null);

    let returnTimeIso: string | null = null;
    if (estimatedReturnTimeInput.trim()) {
      try {
        const parsed = new Date(estimatedReturnTimeInput);
        if (!isNaN(parsed.getTime())) {
          returnTimeIso = parsed.toISOString();
        }
      } catch {
        returnTimeIso = null;
      }
    }

    try {
      const res = await setMaintenanceMode({
        isEnabled: maintenanceState.isEnabled,
        message: message.trim() || 'We’re performing scheduled maintenance. Please try again soon.',
        estimatedReturnTime: returnTimeIso
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to save configuration settings.');
      } else {
        setSuccessBanner('Maintenance notice and estimated return time saved to Supabase successfully.');
        setTimeout(() => setSuccessBanner(null), 5000);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Network communication error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Manual Supabase Refresh
  const handleManualSync = async () => {
    setIsCheckingRealtime(true);
    setErrorMessage(null);
    try {
      await refreshMaintenanceState();
    } catch (e: any) {
      setErrorMessage('Failed to query Supabase status.');
    } finally {
      setIsCheckingRealtime(false);
    }
  };

  return (
    <div className={`findora-glass rounded-2xl p-5 sm:p-7 space-y-6 text-[#31372B] ${className}`}>
      {/* Top Banner / Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#E8DEC8]/60 text-[#C93B2B] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-medium text-[#C93B2B] block">
                Platform Administration
              </span>
              <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#31372B] tracking-tight">
                System Maintenance Mode
              </h2>
            </div>
          </div>
          <p className="text-xs text-[#5C6355] max-w-xl leading-relaxed pt-1">
            When enabled, public browsing, checkout, and partner portals pause in real time across active sessions. Master Admins retain full access.
          </p>
        </div>

        {/* Live Status Indicator & Sync Button */}
        <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
            {maintenanceState.isEnabled ? (
              <ShieldAlert className="w-4 h-4 text-[#C93B2B]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
            )}
            <span className={maintenanceState.isEnabled ? 'text-[#C93B2B]' : 'text-emerald-800'}>
              {maintenanceState.isEnabled ? 'Active (Restricted)' : 'Operational'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleManualSync}
            disabled={isCheckingRealtime}
            className="text-[11px] font-medium text-[#5C6355] hover:text-[#31372B] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${isCheckingRealtime ? 'animate-spin text-[#C93B2B]' : ''}`} />
            <span>{isCheckingRealtime ? 'Syncing...' : 'Refresh Status'}</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="p-4 bg-emerald-50/85 backdrop-blur-xl rounded-2xl text-emerald-900 flex items-start gap-3 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed flex-1">
            <strong className="block font-bold">Success</strong>
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error Notification Banner */}
      {errorMessage && (
        <div className="p-4 bg-rose-50/85 backdrop-blur-xl rounded-2xl text-rose-900 flex items-start gap-3 animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed flex-1">
            <strong className="block font-bold">Operation Warning</strong>
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-700 hover:text-rose-900 p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Mode Toggle Switch Box */}
      <div className={`p-5 sm:p-6 rounded-2xl transition-colors ${
        maintenanceState.isEnabled 
          ? 'bg-amber-50/75 backdrop-blur-xl shadow-[0_12px_28px_-12px_rgba(180,83,9,0.2)]' 
          : 'glass-surface'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2">
              <Power className={`w-4 h-4 ${maintenanceState.isEnabled ? 'text-[#C93B2B]' : 'text-emerald-700'}`} />
              <span className="text-xs font-semibold text-[#5C6355]">
                Platform Traffic State
              </span>
            </div>
            <h3 className="font-editorial text-lg font-semibold text-[#31372B]">
              {maintenanceState.isEnabled 
                ? 'Maintenance Mode is Enabled' 
                : 'Maintenance Mode is Disabled'}
            </h3>
            <p className="text-xs text-[#5C6355] leading-relaxed">
              {maintenanceState.isEnabled
                ? 'Customers and partners see the maintenance screen in real time. API submissions for non-admins return 503 Service Unavailable.'
                : 'Platform is live and operating normally for all customers and partners.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {maintenanceState.isEnabled ? (
              <button
                type="button"
                onClick={() => requestToggle(false)}
                disabled={isSubmitting}
                className="w-full md:w-auto px-6 py-3 bg-emerald-700 hover:bg-emerald-800 text-[#FAF7EE] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Disable Maintenance Mode</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => requestToggle(true)}
                disabled={isSubmitting}
                className="w-full md:w-auto px-6 py-3 findora-btn-coral rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Enable Maintenance Mode</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Configuration Form: Customer Notice & Estimated Return Time */}
      <div className="space-y-4 pt-2">
        <h4 className="text-xs font-semibold text-[#5C6355]">
          Announcement Notice
        </h4>

        {/* Message Input */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#31372B]">
            Public Notice Message
          </label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="We’re performing scheduled maintenance. Please try again soon."
            className="w-full p-3 glass-input rounded-xl text-xs text-[#31372B] font-sans leading-relaxed"
          />
          
          {/* Preset Buttons */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-[#5C6355] block">
              Quick Presets
            </span>
            <div className="flex flex-wrap gap-2">
              {MESSAGE_PRESETS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMessage(preset)}
                  className="px-3 py-1.5 glass-btn-secondary rounded-xl text-[11px] font-medium text-left cursor-pointer"
                >
                  {idx === 0 ? 'Standard default' : idx === 1 ? 'Store upgrade notice' : 'Database optimization notice'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Estimated Return Time Input */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-[#31372B]">
              Estimated Return Time (Optional)
            </label>
            {estimatedReturnTimeInput && (
              <button
                type="button"
                onClick={handleClearTime}
                className="text-[11px] text-[#C93B2B] hover:text-[#F95C4B] font-semibold cursor-pointer"
              >
                Clear time
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <input
              type="datetime-local"
              value={estimatedReturnTimeInput}
              onChange={(e) => setEstimatedReturnTimeInput(e.target.value)}
              className="w-full p-2.5 glass-input rounded-xl text-xs text-[#31372B] font-mono tabular-nums"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#5C6355] block sm:inline mr-1">
                Presets:
              </span>
              <button
                type="button"
                onClick={() => handleApplyTimePreset(30)}
                className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] font-mono font-medium cursor-pointer tabular-nums"
              >
                +30m
              </button>
              <button
                type="button"
                onClick={() => handleApplyTimePreset(60)}
                className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] font-mono font-medium cursor-pointer tabular-nums"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => handleApplyTimePreset(120)}
                className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] font-mono font-medium cursor-pointer tabular-nums"
              >
                +2h
              </button>
              <button
                type="button"
                onClick={() => handleApplyTimePreset(240)}
                className="px-2.5 py-1 glass-btn-secondary rounded-lg text-[11px] font-mono font-medium cursor-pointer tabular-nums"
              >
                +4h
              </button>
            </div>
          </div>
        </div>

        {/* Save Notice / Details Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleSaveConfigOnly}
            disabled={isSubmitting}
            className="px-4 py-2.5 findora-btn-coral rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isSubmitting ? 'Saving...' : 'Save Notice Content'}
          </button>

          {onPreviewScreen && (
            <button
              type="button"
              onClick={onPreviewScreen}
              className="px-3.5 py-2.5 glass-btn-secondary rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5 text-[#C93B2B]" />
              <span>Preview Customer Overlay</span>
            </button>
          )}
        </div>
      </div>

      {/* Audit Log & Realtime Status Details */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between pb-1">
          <span className="text-xs font-semibold text-[#31372B]">
            Audit &amp; Realtime Sync
          </span>
          <span className="text-[11px] text-[#5C6355]">
            Synced live across active sessions
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs text-[#31372B]">
          <div>
            <span className="text-[11px] text-[#5C6355] block">Last Modified By</span>
            <span className="font-mono font-semibold truncate block">
              {maintenanceState.updatedByEmail || 'Platform System'}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-[#5C6355] block">Last Modified At</span>
            <span className="font-mono tabular-nums">
              {maintenanceState.updatedAt 
                ? new Date(maintenanceState.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
                : 'Initial Setup'}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-[#5C6355] block">Realtime Channel</span>
            <span className="flex items-center gap-1.5 text-emerald-700 font-semibold">
              <Radio className="w-3.5 h-3.5" />
              Connected
            </span>
          </div>
        </div>

        {/* Historical Audit Trail List */}
        {maintenanceState.auditTrail && maintenanceState.auditTrail.length > 0 && (
          <div className="pt-2 space-y-2">
            <span className="text-[11px] font-semibold text-[#31372B] block tabular-nums">
              Recent Maintenance Events &amp; Authorizations ({maintenanceState.auditTrail.length})
            </span>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {maintenanceState.auditTrail.slice().reverse().map((entry: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-[#FAF7EE]/45 text-[11px] gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`font-semibold capitalize shrink-0 ${
                      entry.action === 'enabled' 
                        ? 'text-amber-800' 
                        : entry.action === 'disabled'
                          ? 'text-emerald-800'
                          : 'text-[#5C6355]'
                    }`}>
                      {entry.action}
                    </span>
                    <span className="text-[#5C6355]" aria-hidden="true">·</span>
                    <span className="font-mono text-[#31372B] truncate">{entry.performed_by_email || 'Master Admin'}</span>
                  </div>
                  <span className="font-mono text-[#5C6355] shrink-0 tabular-nums">
                    {entry.timestamp ? new Date(entry.timestamp).toLocaleString() : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in-95 text-[#31372B]">
            <div className="flex items-start gap-3">
              <div className={`w-10 h-10 rounded-xl ${pendingAction === 'enable' ? 'bg-[#F95C4B] text-[#FAF7EE]' : 'bg-emerald-700 text-[#FAF7EE]'} flex items-center justify-center shrink-0`}>
                {pendingAction === 'enable' ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="font-editorial text-lg font-semibold text-[#31372B]">
                  {pendingAction === 'enable'
                    ? 'Confirm Enabling Maintenance Mode'
                    : 'Confirm Disabling Maintenance Mode'}
                </h3>
                <p className="text-xs text-[#5C6355] leading-relaxed">
                  {pendingAction === 'enable'
                    ? 'Enabling maintenance mode immediately pauses customer discovery, carts, and partner portals across all active sessions.'
                    : 'Disabling maintenance mode restores normal customer browsing and partner management immediately.'}
                </p>
              </div>
            </div>

            {/* Config summary */}
            <div className="glass-surface rounded-2xl p-3.5 space-y-2 text-xs">
              <div>
                <span className="text-[11px] font-medium text-[#5C6355] block">Customer Notice</span>
                <p className="font-sans italic text-[#31372B]">&ldquo;{message}&rdquo;</p>
              </div>
              {estimatedReturnTimeInput && pendingAction === 'enable' && (
                <div>
                  <span className="text-[11px] font-medium text-[#5C6355] block">Target Completion</span>
                  <p className="font-mono font-bold text-[#31372B] tabular-nums">
                    {new Date(estimatedReturnTimeInput).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </div>
              )}
              <div>
                <span className="text-[11px] font-medium text-[#5C6355] block">Authorized Master Admin</span>
                <p className="font-mono text-[#31372B]">{currentUser.email}</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowConfirmModal(false);
                  setPendingAction(null);
                }}
                disabled={isSubmitting}
                className="px-4 py-2 glass-btn-secondary rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteMaintenanceChange}
                disabled={isSubmitting}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-[#FAF7EE] transition-colors cursor-pointer flex items-center gap-2 ${
                  pendingAction === 'enable'
                    ? 'findora-btn-coral'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isSubmitting 
                    ? 'Updating...' 
                    : pendingAction === 'enable' 
                      ? 'Yes, Enable Maintenance Mode' 
                      : 'Yes, Restore Normal Access'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
