import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div 
      className="findora-glass-dark px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 relative z-50 shadow-[0_8px_24px_-8px_rgba(249,92,75,0.3)] animate-in fade-in slide-in-from-top-1"
      role="alert"
    >
      <WifiOff className="w-4 h-4 text-[#F95C4B] shrink-0" aria-hidden="true" />
      <span>You are currently offline. Live product data and ordering require a connection.</span>
    </div>
  );
};
