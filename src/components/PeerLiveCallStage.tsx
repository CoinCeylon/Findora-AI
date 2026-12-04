import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  KeyRound,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneCall,
  PhoneOff,
  Radio,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';

export type CoWatchCallMode = 'voice' | 'video' | 'cowatch';

export interface IncomingCoWatchRequest {
  inviteId: string;
  roomId: string;
  fromCode: string;
  fromName: string;
  callMode: CoWatchCallMode;
  videoId?: string;
  title?: string;
  thumbnail?: string;
  duration?: string;
  author?: string;
  currentTime?: number;
  isPlaying?: boolean;
  source: 'realtime' | 'peerjs';
}

interface IncomingCallBlurOverlayProps {
  request: IncomingCoWatchRequest;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * Plays a gentle two-tone warm editorial chime via Web Audio API when an incoming Co-Watch request arrives.
 */
function playIncomingCallChime(): () => void {
  if (typeof window === 'undefined') return () => {};
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return () => {};

  let ctx: AudioContext | null = null;
  let repeatTimer: number | null = null;

  const ringOnce = () => {
    try {
      if (!ctx) {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const playTone = (freq: number, startOffset: number, dur: number) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };
      // Warm harmonic fifth (C5 -> G5)
      playTone(523.25, 0, 0.32);
      playTone(783.99, 0.16, 0.42);
    } catch {
      // Ignore Web Audio autoplay restrictions when user hasn't interacted yet
    }
  };

  ringOnce();
  repeatTimer = window.setInterval(ringOnce, 3200);

  return () => {
    if (repeatTimer !== null) {
      window.clearInterval(repeatTimer);
    }
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }
  };
}

export const IncomingCallBlurOverlay: React.FC<IncomingCallBlurOverlayProps> = ({
  request,
  onAccept,
  onDecline,
}) => {
  useEffect(() => {
    const stopChime = playIncomingCallChime();
    return () => stopChime();
  }, [request.inviteId]);

  const modeLabel =
    request.callMode === 'video'
      ? 'Video + Co-Watch'
      : request.callMode === 'voice'
        ? 'Live Voice + Co-Watch'
        : 'Synced Co-Watch';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Incoming Co-Watch invitation"
      className="absolute inset-0 z-50 rounded-3xl backdrop-blur-2xl bg-[#1E221A]/55 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
    >
      <div className="w-full max-w-sm rounded-3xl findora-glass-elevated shadow-[0_28px_70px_-14px_rgba(0,0,0,0.55)] p-5 sm:p-6 text-center space-y-4 text-[#31372B]">
        {/* Animated Coral Calling Avatar */}
        <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-[#F95C4B]/30 animate-ping" />
          <div className="relative w-16 h-16 rounded-full bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shadow-[0_0_24px_rgba(249,92,75,0.45)]">
            {request.callMode === 'video' ? (
              <Video className="w-7 h-7 text-[#F95C4B]" />
            ) : (
              <PhoneCall className="w-7 h-7 text-[#F95C4B]" />
            )}
          </div>
        </div>

        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F95C4B]/14 text-[#C93B2B] text-[10px] font-mono font-bold uppercase tracking-wider">
            <Radio className="w-3 h-3 animate-pulse" />
            {modeLabel}
          </span>
          <h3 className="font-editorial text-lg sm:text-xl font-bold text-[#31372B] truncate">
            {request.fromName}
          </h3>
          <p className="text-xs font-mono font-bold tracking-[0.16em] text-[#5C6355]">
            {request.fromCode}
          </p>
        </div>

        {request.title && (
          <div className="px-3 py-2 rounded-2xl bg-[#FAF7EE]/55 backdrop-blur-xl text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#5C6355]">
              Syncing Stream
            </p>
            <p className="text-xs font-semibold text-[#31372B] line-clamp-2 mt-0.5">
              {request.title}
            </p>
          </div>
        )}

        <div className="flex items-center justify-center gap-4 pt-1">
          <button
            type="button"
            onClick={onDecline}
            aria-label="Decline invitation"
            className="w-12 h-12 rounded-full bg-[#31372B]/12 hover:bg-red-600 text-[#31372B] hover:text-white flex items-center justify-center transition-colors cursor-pointer shadow-sm"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onAccept}
            className="h-12 px-6 rounded-full bg-[#F95C4B] hover:bg-[#E14939] text-[#FAF7EE] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-[0_12px_28px_-6px_rgba(249,92,75,0.75)] transition-transform active:scale-95 cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[2.6]" />
            <span>Accept &amp; Sync</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface PeerLiveCallStageProps {
  friendCode: string;
  friendName?: string;
  callMode: CoWatchCallMode;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMicMuted: boolean;
  isCameraEnabled: boolean;
  isScreenSharing: boolean;
  isAudioDucked: boolean;
  connectionStatus?: 'idle' | 'waiting_accept' | 'connecting' | 'connected' | 'reconnecting' | 'declined' | 'ended' | 'error';
  mediaAcquisitionMode?: 'video-audio' | 'audio-only' | 'recvonly';
  lastSyncNotice?: string | null;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onLeave: () => void;
}

export const PeerLiveCallStage: React.FC<PeerLiveCallStageProps> = ({
  friendCode,
  friendName = 'Co-Watch Partner',
  callMode,
  localStream,
  remoteStream,
  isMicMuted,
  isCameraEnabled,
  isScreenSharing,
  isAudioDucked,
  connectionStatus = 'connected',
  mediaAcquisitionMode = 'audio-only',
  lastSyncNotice,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onLeave,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const hasRemoteVideo = Boolean(remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === 'live'));
  const hasLocalVideo = Boolean(localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled));
  const showVideoTiles = hasRemoteVideo || hasLocalVideo || isScreenSharing;

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, isCameraEnabled, isScreenSharing]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  return (
    <div className="rounded-3xl findora-glass-dark text-[#FAF7EE] p-3.5 sm:p-4 space-y-3">
      {/* Top Status & Dual-Control Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#F95C4B]/22 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-[#F95C4B]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  connectionStatus === 'reconnecting' || connectionStatus === 'connecting'
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-emerald-400 animate-pulse'
                }`}
              />
              <span className="text-xs font-bold text-[#FAF7EE] truncate">
                {friendName} · <span className="font-mono">{friendCode}</span>
              </span>
              {connectionStatus === 'reconnecting' && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 text-[10px] font-mono">
                  Reconnecting…
                </span>
              )}
              {mediaAcquisitionMode === 'recvonly' && (
                <span className="px-2 py-0.5 rounded-full bg-[#FAF7EE]/12 text-[#FAF7EE]/80 text-[10px] font-mono">
                  Listen-only sync
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#FAF7EE]/70 truncate">
              {lastSyncNotice || 'Shared Dual Control Active · Both can Play, Pause, Seek & Pick'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAudioDucked && (
            <span className="px-2.5 py-1 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold inline-flex items-center gap-1 animate-pulse">
              <Volume2 className="w-3 h-3" />
              <span>Voice Duck 20%</span>
            </span>
          )}

          {/* Mic Toggle */}
          <button
            type="button"
            onClick={onToggleMic}
            aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isMicMuted
                ? 'bg-[#F95C4B] text-[#FAF7EE]'
                : 'bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 text-[#FAF7EE]'
            }`}
          >
            {isMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Camera Toggle */}
          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={isCameraEnabled ? 'Turn camera off' : 'Turn camera on'}
            title={isCameraEnabled ? 'Camera Off' : 'Camera On'}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isCameraEnabled
                ? 'bg-[#FAF7EE] text-[#31372B]'
                : 'bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 text-[#FAF7EE]'
            }`}
          >
            {isCameraEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          </button>

          {/* Screen Share Toggle */}
          <button
            type="button"
            onClick={onToggleScreenShare}
            aria-label={isScreenSharing ? 'Stop screen sharing' : 'Share screen'}
            title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isScreenSharing
                ? 'bg-[#F95C4B] text-[#FAF7EE]'
                : 'bg-[#FAF7EE]/12 hover:bg-[#FAF7EE]/22 text-[#FAF7EE]'
            }`}
          >
            {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
          </button>

          {/* Leave / End Call */}
          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave Group Co-Watch session"
            title="Leave Group"
            className="w-9 h-9 rounded-full bg-red-500/85 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Video / Screen-Share PiP Strip (shown automatically when Video or Screen Share is active) */}
      {showVideoTiles && (
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-[#1E221A]">
            {hasRemoteVideo ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-[#FAF7EE]/60 text-[11px] gap-1">
                <Users className="w-5 h-5 text-[#F95C4B]" />
                <span>{friendCode} ({callMode === 'video' ? 'Connecting video…' : 'Voice only'})</span>
              </div>
            )}
            <span className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded-full bg-[#1E221A]/80 text-[10px] font-mono text-[#FAF7EE]">
              {friendCode}
            </span>
          </div>

          <div className="relative aspect-video rounded-2xl overflow-hidden bg-[#1E221A]">
            {hasLocalVideo || isScreenSharing ? (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-[#FAF7EE]/60 text-[11px] gap-1">
                <Mic className="w-5 h-5 text-emerald-400" />
                <span>You (Audio Live)</span>
              </div>
            )}
            <span className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded-full bg-[#1E221A]/80 text-[10px] font-mono text-[#FAF7EE]">
              {isScreenSharing ? 'Your Screen' : 'You'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export interface StreamingLiveRadialOrbProps {
  isConnected: boolean;
  isMicMuted: boolean;
  isCameraEnabled: boolean;
  isScreenSharing: boolean;
  isAudioDucked: boolean;
  onOpenSecretCode: () => void;
  onVoiceAction: () => void;
  onVideoAction: () => void;
  onScreenShareAction: () => void;
  onEndCall: () => void;
}

const LIVE_ORB_SATELLITES = [
  { id: 'secretCode' as const, dx: -102, dy: -8 },
  { id: 'voiceTalk' as const, dx: -92, dy: -50 },
  { id: 'videoCall' as const, dx: -66, dy: -82 },
  { id: 'screenShare' as const, dx: -28, dy: -100 },
  { id: 'endCall' as const, dx: 12, dy: -102 },
];

/**
 * Curved icon-only Radial Live Orb for Findora Streaming Studio (Secret Code, Voice Talk, HD Video Call, Screen Share, End Call).
 */
export const StreamingLiveRadialOrb: React.FC<StreamingLiveRadialOrbProps> = ({
  isConnected,
  isMicMuted,
  isCameraEnabled,
  isScreenSharing,
  isAudioDucked,
  onOpenSecretCode,
  onVoiceAction,
  onVideoAction,
  onScreenShareAction,
  onEndCall,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))] right-5 z-40 flex items-center justify-center">
      {LIVE_ORB_SATELLITES.map((sat, idx) => {
        const transform = open
          ? `translate(${sat.dx}px, ${sat.dy}px) scale(1)`
          : 'translate(0px, 0px) scale(0)';

        const baseCls = `absolute w-[42px] h-[42px] rounded-full flex items-center justify-center backdrop-blur-2xl shadow-[0_10px_24px_-6px_rgba(24,28,20,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] cursor-pointer ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`;

        const style = {
          transform,
          transitionDelay: open ? `${idx * 26}ms` : '0ms',
        };

        if (sat.id === 'secretCode') {
          return (
            <button
              key={sat.id}
              type="button"
              aria-label="Permanent Device Secret Code & Pairing"
              tabIndex={open ? 0 : -1}
              onClick={() => {
                setOpen(false);
                onOpenSecretCode();
              }}
              style={style}
              className={`${baseCls} bg-[#31372B]/82 text-[#FAF7EE] hover:bg-[#31372B]`}
            >
              <KeyRound className="w-4 h-4 text-[#F95C4B]" />
            </button>
          );
        }

        if (sat.id === 'voiceTalk') {
          return (
            <button
              key={sat.id}
              type="button"
              aria-label={isConnected ? (isMicMuted ? 'Unmute voice' : 'Mute voice') : 'Start Live Voice Talk'}
              tabIndex={open ? 0 : -1}
              onClick={() => {
                onVoiceAction();
                if (!isConnected) setOpen(false);
              }}
              style={style}
              className={`${baseCls} ${
                isConnected && !isMicMuted
                  ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_0_18px_rgba(249,92,75,0.65)]'
                  : 'bg-[#31372B]/82 text-[#FAF7EE] hover:bg-[#31372B]'
              }`}
            >
              {isConnected && isMicMuted ? <MicOff className="w-4 h-4 text-[#F95C4B]" /> : <Mic className="w-4 h-4" />}
            </button>
          );
        }

        if (sat.id === 'videoCall') {
          return (
            <button
              key={sat.id}
              type="button"
              aria-label={isConnected ? (isCameraEnabled ? 'Turn camera off' : 'Turn camera on') : 'Start HD Video Call'}
              tabIndex={open ? 0 : -1}
              onClick={() => {
                onVideoAction();
                if (!isConnected) setOpen(false);
              }}
              style={style}
              className={`${baseCls} ${
                isConnected && isCameraEnabled
                  ? 'bg-[#FAF7EE] text-[#31372B]'
                  : 'bg-[#31372B]/82 text-[#FAF7EE] hover:bg-[#31372B]'
              }`}
            >
              {isConnected && !isCameraEnabled ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </button>
          );
        }

        if (sat.id === 'screenShare') {
          return (
            <button
              key={sat.id}
              type="button"
              aria-label={isScreenSharing ? 'Stop screen share' : 'Share screen'}
              tabIndex={open ? 0 : -1}
              onClick={() => {
                onScreenShareAction();
                if (!isConnected) setOpen(false);
              }}
              style={style}
              className={`${baseCls} ${
                isScreenSharing
                  ? 'bg-[#F95C4B] text-[#FAF7EE]'
                  : 'bg-[#31372B]/82 text-[#FAF7EE] hover:bg-[#31372B]'
              }`}
            >
              {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
            </button>
          );
        }

        // endCall
        return (
          <button
            key={sat.id}
            type="button"
            disabled={!isConnected}
            aria-label="End live call"
            tabIndex={open && isConnected ? 0 : -1}
            onClick={() => {
              setOpen(false);
              onEndCall();
            }}
            style={style}
            className={`${baseCls} ${
              isConnected
                ? 'bg-red-600 hover:bg-red-700 text-white shadow-[0_0_16px_rgba(220,38,38,0.6)]'
                : 'bg-[#31372B]/55 text-[#FAF7EE]/35 cursor-not-allowed'
            }`}
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        );
      })}

      {/* Main 54px Curved Live Orb Trigger */}
      <button
        type="button"
        aria-label="Live Call, Video & Screen Share Hub"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`relative w-[54px] h-[54px] rounded-full flex items-center justify-center backdrop-blur-2xl shadow-[0_14px_32px_-6px_rgba(24,28,20,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 cursor-pointer ${
          isConnected
            ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_12px_28px_-4px_rgba(249,92,75,0.65)]'
            : open
              ? 'bg-[#31372B] text-[#F95C4B]'
              : 'bg-[#31372B]/78 text-[#FAF7EE] hover:bg-[#31372B]'
        }`}
      >
        {isConnected && (
          <span
            aria-hidden="true"
            className={`absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full shadow-sm ${
              isAudioDucked ? 'bg-amber-300 animate-ping' : 'bg-emerald-400 animate-pulse'
            }`}
          />
        )}
        <Radio className={`w-5 h-5 transition-transform duration-300 ${open ? 'rotate-45 scale-110' : ''}`} />
      </button>
    </div>
  );
};
