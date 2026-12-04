import React, { useState, useEffect } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X } from 'lucide-react';

export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const [isDismissed, setIsDismissed] = useState(true);

  useEffect(() => {
    try {
      const dismissed = localStorage.getItem('findora_pwa_banner_dismissed') === 'true';
      setIsDismissed(dismissed);
    } catch {
      setIsDismissed(false);
    }
  }, []);

  if (!isInstallable || isInstalled || isDismissed) {
    return null;
  }

  const handleDismiss = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem('findora_pwa_banner_dismissed', 'true');
    } catch {}
  };

  return (
    <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:bottom-6 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-sm z-30 findora-glass-dark p-4 rounded-2xl animate-in slide-in-from-bottom-3 duration-200">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <Download className="w-4 h-4 text-[#F95C4B]" aria-hidden="true" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#FAF7EE]">Install Findora AI</h4>
          </div>
          <p className="text-xs text-[#FAF7EE]/75 leading-relaxed">
            Install on your home screen for fast local discovery and catalog browsing.
          </p>
        </div>
        <button
          onClick={handleDismiss}
          className="text-[#FAF7EE]/60 hover:text-[#FAF7EE] p-1 cursor-pointer rounded-lg"
          aria-label="Dismiss banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={promptInstall}
          className="findora-btn-coral px-4 py-1.5 text-xs font-bold cursor-pointer rounded-xl"
        >
          Install Now
        </button>
        <button
          onClick={handleDismiss}
          className="px-3 py-1.5 text-xs text-[#FAF7EE]/70 hover:text-[#FAF7EE] cursor-pointer"
        >
          Not now
        </button>
      </div>
    </div>
  );
};
