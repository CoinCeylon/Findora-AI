import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../utils/supabaseClient';
import { normalizeDeviceCode, toPeerChannelKey } from '../utils/streamingDeviceCode';
import type { CoWatchCallMode, IncomingCoWatchRequest } from '../components/PeerLiveCallStage';

export type MediaAcquisitionMode = 'video-audio' | 'audio-only' | 'recvonly';

export type CallConnectionStatus =
  | 'idle'
  | 'waiting_accept'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'declined'
  | 'ended'
  | 'error';

export interface ActiveCallMetadata {
  videoId?: string;
  title?: string;
  thumbnail?: string;
  duration?: string;
  author?: string;
  currentTime?: number;
  isPlaying?: boolean;
}

export interface SignalingCallbacks {
  onIncomingInvite: (request: IncomingCoWatchRequest) => void;
  onCallAcceptedByPartner: (partner: {
    partnerCode: string;
    partnerName: string;
    callMode: CoWatchCallMode;
    roomChannelName: string;
  }) => void;
  onCallDeclinedByPartner: (reason?: string) => void;
  onLocalStreamChanged: (stream: MediaStream | null, mode: MediaAcquisitionMode) => void;
  onRemoteStreamChanged: (stream: MediaStream | null) => void;
  onSyncEvent: (payload: Record<string, unknown>) => void;
  onConnectionStatusChanged: (status: CallConnectionStatus, message?: string) => void;
  onPartnerLeft: () => void;
}

const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

const AUDIO_MAX_BITRATE_BPS = 96_000; // 48kHz Opus 96kbps
const VIDEO_MAX_BITRATE_BPS = 2_500_000; // 720p/1080p HD 2.5 Mbps
const ICE_DISCONNECT_RESTART_DELAY_MS = 4500;

const CHANNEL_SUBSCRIBE_TIMEOUT_MS = 8500;

export function makeSignalingEventId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Deterministic canonical channel topic shared by any two Device Codes.
 * E.g. FND-84K2 + FND-19AB -> findora:call:FND19AB__FND84K2
 */
export function getCanonicalCallChannelName(codeA: string, codeB: string): string {
  const keyA = toPeerChannelKey(normalizeDeviceCode(codeA));
  const keyB = toPeerChannelKey(normalizeDeviceCode(codeB));
  const sorted = [keyA, keyB].sort();
  return `findora:call:${sorted[0]}__${sorted[1]}`;
}

export function getPersonalInboxChannelName(myCode: string): string {
  const key = toPeerChannelKey(normalizeDeviceCode(myCode));
  return `findora:inbox:${key}`;
}

/**
 * Strictly awaits SUBSCRIBED state before returning so initial invite / accept / offer / ICE packets are NEVER dropped.
 */
export function subscribeChannelAndWait(
  channel: RealtimeChannel,
  timeoutMs = CHANNEL_SUBSCRIBE_TIMEOUT_MS
): Promise<RealtimeChannel> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Realtime signaling channel timed out while subscribing.'));
    }, timeoutMs);

    channel.subscribe((status) => {
      if (settled) return;
      if (status === 'SUBSCRIBED') {
        settled = true;
        window.clearTimeout(timer);
        resolve(channel);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        settled = true;
        window.clearTimeout(timer);
        reject(new Error(`Realtime signaling channel error (${status}).`));
      }
    });
  });
}

/**
 * Progressive Media Acquisition:
 * 1) Video + Audio -> 2) Audio-only -> 3) Receive-only fallback (never blocks Live Talk or Co-Watch sync!)
 */
export async function obtainLocalMediaWithFallback(wantVideo: boolean): Promise<{
  stream: MediaStream | null;
  mode: MediaAcquisitionMode;
  notice?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      mode: 'recvonly',
      notice: 'Listen & Co-Watch sync active (no media hardware detected).',
    };
  }

  if (wantVideo) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: { ideal: 48000 },
          channelCount: { ideal: 1 },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: {
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user',
        },
      });
      return { stream, mode: 'video-audio' };
    } catch {
      // Camera missing/denied -> fall through gracefully to audio-only
    }
  }

  try {
    const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        sampleRate: { ideal: 48000 },
        channelCount: { ideal: 1 },
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    return {
      stream: audioOnlyStream,
      mode: 'audio-only',
      notice: wantVideo ? 'Camera unavailable — connected in voice + co-watch mode.' : undefined,
    };
  } catch {
    return {
      stream: null,
      mode: 'recvonly',
      notice: 'Listen-only + Co-Watch sync active (mic/cam permission unavailable).',
    };
  }
}

export class FindoraWebRtcSignalingService {
  private myCode = '';
  private myName = 'Findora Friend';
  private callbacks: SignalingCallbacks;

  private inboxChannel: RealtimeChannel | null = null;
  private callChannel: RealtimeChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;

  private partnerCode: string | null = null;
  private activeCallMode: CoWatchCallMode = 'voice';
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private acquisitionMode: MediaAcquisitionMode = 'recvonly';

  private isInitiator = false;
  private makingOffer = false;
  private ignoreOffer = false;
  private iceRestartCount = 0;
  private iceRestartTimer: number | null = null;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private seenInviteIds = new Set<string>();
  private seenSyncEventIds = new Set<string>();
  private disposed = false;

  constructor(callbacks: SignalingCallbacks) {
    this.callbacks = callbacks;
  }

  public updateCallbacks(next: SignalingCallbacks): void {
    this.callbacks = next;
  }

  public getPartnerCode(): string | null {
    return this.partnerCode;
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  public getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }

  /**
   * Maintains the global personal inbox channel `findora:inbox:${myCode}` so incoming calls
   * immediately open the blur overlay anywhere inside Findora Streaming Studio.
   */
  public async connectPersonalInbox(myDeviceCode: string, displayName?: string): Promise<void> {
    const normalized = normalizeDeviceCode(myDeviceCode);
    if (!normalized) return;
    this.myName = displayName?.trim().slice(0, 48) || 'Findora Friend';

    if (this.myCode === normalized && this.inboxChannel) {
      return;
    }

    this.myCode = normalized;
    if (this.inboxChannel && supabase) {
      try {
        await supabase.removeChannel(this.inboxChannel);
      } catch {
        // Ignore cleanup error
      }
      this.inboxChannel = null;
    }

    if (!supabase || this.disposed) return;

    const topic = getPersonalInboxChannelName(normalized);
    const ch = supabase.channel(topic, {
      config: { broadcast: { self: false } },
    });

    ch.on('broadcast', { event: 'call:invite' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      this.handleIncomingInvite(payload as Record<string, unknown>);
    });

    ch.on('broadcast', { event: 'invite' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      this.handleIncomingInvite(payload as Record<string, unknown>);
    });

    ch.on('broadcast', { event: 'call:accept' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleInviteResponse({ ...(payload as Record<string, unknown>), decision: 'accept' });
    });

    ch.on('broadcast', { event: 'call:decline' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleInviteResponse({ ...(payload as Record<string, unknown>), decision: 'decline' });
    });

    ch.on('broadcast', { event: 'invite_response' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleInviteResponse(payload as Record<string, unknown>);
    });

    try {
      await subscribeChannelAndWait(ch);
      if (!this.disposed) {
        this.inboxChannel = ch;
      } else {
        void supabase.removeChannel(ch);
      }
    } catch {
      // Non-fatal if Supabase Realtime is offline
    }
  }

  private handleIncomingInvite(payload: Record<string, unknown>): void {
    const inviteId = typeof payload.inviteId === 'string' && payload.inviteId
      ? payload.inviteId
      : makeSignalingEventId();
    if (this.seenInviteIds.has(inviteId)) return;
    this.seenInviteIds.add(inviteId);

    const fromCode = normalizeDeviceCode(String(payload.fromCode || ''));
    if (!fromCode || toPeerChannelKey(fromCode) === toPeerChannelKey(this.myCode)) return;

    const rawMode = String(payload.callMode || 'voice');
    const callMode: CoWatchCallMode =
      rawMode === 'video' || rawMode === 'cowatch' ? rawMode : 'voice';

    const roomId =
      typeof payload.roomId === 'string' && payload.roomId
        ? payload.roomId
        : getCanonicalCallChannelName(this.myCode, fromCode);

    this.callbacks.onIncomingInvite({
      inviteId,
      roomId,
      fromCode,
      fromName:
        typeof payload.fromName === 'string' && payload.fromName.trim()
          ? payload.fromName.trim().slice(0, 48)
          : 'Findora Friend',
      callMode,
      videoId: typeof payload.videoId === 'string' ? payload.videoId : undefined,
      title: typeof payload.title === 'string' ? payload.title.slice(0, 140) : undefined,
      thumbnail:
        typeof payload.thumbnail === 'string' && payload.thumbnail.startsWith('https://')
          ? payload.thumbnail
          : undefined,
      duration: typeof payload.duration === 'string' ? payload.duration.slice(0, 20) : undefined,
      author: typeof payload.author === 'string' ? payload.author.slice(0, 80) : undefined,
      currentTime:
        typeof payload.currentTime === 'number' && Number.isFinite(payload.currentTime)
          ? payload.currentTime
          : 0,
      isPlaying: Boolean(payload.isPlaying),
      source: 'realtime',
    });
  }

  private async handleInviteResponse(msg: Record<string, unknown>): Promise<void> {
    const decision = String(msg.decision || '');
    if (decision === 'decline') {
      this.callbacks.onConnectionStatusChanged('declined', 'Connection request was declined.');
      this.callbacks.onCallDeclinedByPartner('Connection request was declined.');
      return;
    }

    if (decision !== 'accept') return;

    const acceptedCode = normalizeDeviceCode(String(msg.fromCode || ''));
    if (!acceptedCode) return;
    const acceptedName =
      typeof msg.fromName === 'string' && msg.fromName.trim()
        ? msg.fromName.trim().slice(0, 48)
        : 'Co-Watch Partner';
    const callMode: CoWatchCallMode =
      msg.callMode === 'video' || msg.callMode === 'cowatch' ? msg.callMode : this.activeCallMode;

    const roomChannelName = getCanonicalCallChannelName(this.myCode, acceptedCode);
    this.callbacks.onCallAcceptedByPartner({
      partnerCode: acceptedCode,
      partnerName: acceptedName,
      callMode,
      roomChannelName,
    });

    await this.establishCallSession(acceptedCode, callMode, true);
  }

  /**
   * Sends a direct invitation to a friend's personal inbox channel after strictly awaiting SUBSCRIBED.
   */
  public async sendCallInvite(
    targetDeviceCode: string,
    callMode: CoWatchCallMode,
    metadata: ActiveCallMetadata
  ): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) {
      return { ok: false, error: 'Live signaling server is not configured.' };
    }
    const targetCode = normalizeDeviceCode(targetDeviceCode);
    if (!targetCode || toPeerChannelKey(targetCode) === toPeerChannelKey(this.myCode)) {
      return { ok: false, error: 'Enter a valid friend Device Code.' };
    }

    this.activeCallMode = callMode;
    this.callbacks.onConnectionStatusChanged(
      'waiting_accept',
      `Calling ${targetCode}… waiting for response`
    );

    const inviteId = makeSignalingEventId();
    const roomId = getCanonicalCallChannelName(this.myCode, targetCode);
    const targetInboxTopic = getPersonalInboxChannelName(targetCode);
    const targetCh = supabase.channel(targetInboxTopic, {
      config: { broadcast: { self: false } },
    });

    try {
      await subscribeChannelAndWait(targetCh);
      const sendRes = await targetCh.send({
        type: 'broadcast',
        event: 'call:invite',
        payload: {
          type: 'call:invite',
          inviteId,
          roomId,
          fromCode: this.myCode,
          fromName: this.myName,
          callMode,
          ...metadata,
        },
      });
      window.setTimeout(() => {
        try {
          void supabase?.removeChannel(targetCh);
        } catch {
          // Ignore
        }
      }, 1500);
      if (sendRes !== 'ok') {
        return { ok: false, error: 'Could not reach friend right now. Try again.' };
      }
      return { ok: true };
    } catch (err: any) {
      try {
        void supabase.removeChannel(targetCh);
      } catch {
        // Ignore
      }
      const msg = err?.message || 'Could not reach friend right now.';
      this.callbacks.onConnectionStatusChanged('error', msg);
      return { ok: false, error: msg };
    }
  }

  /**
   * Callee accepts incoming invite:
   * 1) Joins & awaits SUBSCRIBED on canonical call room BEFORE notifying caller so zero SDP offers are missed.
   * 2) Prepares WebRTC PeerConnection with progressive media fallback.
   * 3) Strictly awaits SUBSCRIBED on caller's inbox to deliver `accept`.
   */
  public async acceptIncomingInvite(req: IncomingCoWatchRequest): Promise<void> {
    if (!supabase) return;
    await this.establishCallSession(req.fromCode, req.callMode, false);

    const callerInboxTopic = getPersonalInboxChannelName(req.fromCode);
    const callerCh = supabase.channel(callerInboxTopic, {
      config: { broadcast: { self: false } },
    });

    try {
      await subscribeChannelAndWait(callerCh);
      await callerCh.send({
        type: 'broadcast',
        event: 'call:accept',
        payload: {
          decision: 'accept',
          inviteId: req.inviteId,
          roomId: getCanonicalCallChannelName(this.myCode, req.fromCode),
          fromCode: this.myCode,
          fromName: this.myName,
          callMode: req.callMode,
        },
      });
    } catch {
      // Non-fatal
    } finally {
      window.setTimeout(() => {
        try {
          void supabase?.removeChannel(callerCh);
        } catch {
          // Ignore
        }
      }, 1500);
    }
  }

  public async declineIncomingInvite(req: IncomingCoWatchRequest): Promise<void> {
    if (!supabase) return;
    const callerInboxTopic = getPersonalInboxChannelName(req.fromCode);
    const callerCh = supabase.channel(callerInboxTopic, {
      config: { broadcast: { self: false } },
    });

    try {
      await subscribeChannelAndWait(callerCh, 4000);
      await callerCh.send({
        type: 'broadcast',
        event: 'call:decline',
        payload: {
          decision: 'decline',
          inviteId: req.inviteId,
          fromCode: this.myCode,
        },
      });
    } catch {
      // Ignore decline send failure
    } finally {
      window.setTimeout(() => {
        try {
          void supabase?.removeChannel(callerCh);
        } catch {
          // Ignore
        }
      }, 1000);
    }
  }

  /**
   * Sets up the canonical Realtime signaling room + native RTCPeerConnection (STUN + OpenRelay TURN + ICE Restart).
   */
  private async establishCallSession(
    partnerDeviceCode: string,
    callMode: CoWatchCallMode,
    isCallerInitiator: boolean
  ): Promise<void> {
    if (!supabase || this.disposed) return;

    await this.cleanupCallSession(false);

    const normalizedPartner = normalizeDeviceCode(partnerDeviceCode);
    this.partnerCode = normalizedPartner;
    this.activeCallMode = callMode;
    this.isInitiator = isCallerInitiator;
    this.iceRestartCount = 0;
    this.clearIceRestartTimer();
    this.pendingIceCandidates = [];

    this.callbacks.onConnectionStatusChanged(
      'connecting',
      `Connecting ${callMode === 'video' ? 'video' : callMode === 'voice' ? 'voice' : 'co-watch'} with ${normalizedPartner}…`
    );

    // 1. Acquire local media gracefully (never throws on denied/missing hardware)
    const wantVideo = callMode === 'video';
    const mediaResult = await obtainLocalMediaWithFallback(wantVideo);
    this.localStream = mediaResult.stream;
    this.acquisitionMode = mediaResult.mode;
    this.callbacks.onLocalStreamChanged(mediaResult.stream, mediaResult.mode);

    // 2. Create native RTCPeerConnection with Google/Twilio STUN + Metered/OpenRelay TURN
    const pc = new RTCPeerConnection({
      iceServers: RTC_ICE_SERVERS,
      iceCandidatePoolSize: 4,
    });
    this.pc = pc;

    const inboundStream = new MediaStream();
    this.remoteStream = inboundStream;

    if (mediaResult.stream) {
      mediaResult.stream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, mediaResult.stream!);
        void this.applySenderBitrateBudget(sender, track.kind);
      });
      // If audio-only, still add a recvonly video transceiver so partner can turn camera/screen share on later
      if (mediaResult.stream.getVideoTracks().length === 0) {
        try {
          pc.addTransceiver('video', { direction: 'recvonly' });
        } catch {
          // Ignore unsupported transceiver direction
        }
      }
    } else {
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      } catch {
        // Ignore
      }
    }

    // 3. Setup DataChannel for instant P2P Co-Watch sync
    if (isCallerInitiator) {
      const dc = pc.createDataChannel('findora-sync', { ordered: true });
      this.wireDataChannel(dc);
    } else {
      pc.ondatachannel = (ev) => {
        if (ev.channel) {
          this.wireDataChannel(ev.channel);
        }
      };
    }

    pc.ontrack = (ev) => {
      if (ev.streams && ev.streams[0]) {
        this.remoteStream = ev.streams[0];
        this.callbacks.onRemoteStreamChanged(ev.streams[0]);
        return;
      }
      if (ev.track) {
        inboundStream.addTrack(ev.track);
        this.remoteStream = inboundStream;
        this.callbacks.onRemoteStreamChanged(inboundStream);
      }
    };

    // 4. Join & strictly await SUBSCRIBED on canonical room `findora:call:${[a, b].sort().join('__')}`
    const roomTopic = getCanonicalCallChannelName(this.myCode, normalizedPartner);
    const callCh = supabase.channel(roomTopic, {
      config: { broadcast: { self: false } },
    });

    callCh.on('broadcast', { event: 'rtc:offer' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleIncomingWebRtcSignal({ ...(payload as Record<string, unknown>), kind: 'offer' });
    });

    callCh.on('broadcast', { event: 'rtc:answer' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleIncomingWebRtcSignal({ ...(payload as Record<string, unknown>), kind: 'answer' });
    });

    callCh.on('broadcast', { event: 'rtc:ice' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleIncomingWebRtcSignal({ ...(payload as Record<string, unknown>), kind: 'ice-candidate' });
    });

    callCh.on('broadcast', { event: 'webrtc-signal' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      void this.handleIncomingWebRtcSignal(payload as Record<string, unknown>);
    });

    callCh.on('broadcast', { event: 'sync' }, ({ payload }) => {
      if (this.disposed || !payload || typeof payload !== 'object') return;
      this.handleIncomingSyncMessage(payload as Record<string, unknown>);
    });

    try {
      await subscribeChannelAndWait(callCh);
      this.callChannel = callCh;
    } catch (err: any) {
      try {
        void supabase.removeChannel(callCh);
      } catch {
        // Ignore
      }
      this.callbacks.onConnectionStatusChanged(
        'error',
        err?.message || 'Could not join Co-Watch signaling room.'
      );
      return;
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.callChannel) {
        void this.callChannel.send({
          type: 'broadcast',
          event: 'rtc:ice',
          payload: {
            kind: 'ice-candidate',
            senderCode: this.myCode,
            candidate: ev.candidate.toJSON(),
          },
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        this.clearIceRestartTimer();
        this.iceRestartCount = 0;
        this.callbacks.onConnectionStatusChanged('connected', mediaResult.notice || '');
      } else if (iceState === 'disconnected') {
        this.scheduleDelayedIceRestart(pc);
      } else if (iceState === 'failed') {
        this.clearIceRestartTimer();
        void this.attemptIceRestart(pc);
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        this.clearIceRestartTimer();
        this.iceRestartCount = 0;
        this.callbacks.onConnectionStatusChanged('connected', mediaResult.notice || '');
      } else if (state === 'disconnected') {
        this.scheduleDelayedIceRestart(pc);
      } else if (state === 'failed') {
        this.clearIceRestartTimer();
        void this.attemptIceRestart(pc);
      }
    };

    pc.onnegotiationneeded = async () => {
      if (!this.pc || this.pc !== pc || !this.callChannel) return;
      if (!this.isInitiator && !pc.currentRemoteDescription) return;
      await this.createAndSendOffer(pc, false);
    };

    // If Co-Watch mode works via Supabase sync even before media finishes, mark connected once room subscribed
    this.callbacks.onConnectionStatusChanged(
      'connected',
      mediaResult.notice || 'Connected with Live Sync'
    );

    if (isCallerInitiator) {
      await this.createAndSendOffer(pc, false);
    }
  }

  private async applySenderBitrateBudget(sender: RTCRtpSender, kind: string): Promise<void> {
    if (!sender || typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') {
      return;
    }
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      if (kind === 'audio') {
        params.encodings[0].maxBitrate = AUDIO_MAX_BITRATE_BPS;
      } else if (kind === 'video') {
        params.encodings[0].maxBitrate = VIDEO_MAX_BITRATE_BPS;
      }
      await sender.setParameters(params);
    } catch {
      // Browser may restrict runtime encoding parameter changes
    }
  }

  private clearIceRestartTimer(): void {
    if (this.iceRestartTimer !== null) {
      window.clearTimeout(this.iceRestartTimer);
      this.iceRestartTimer = null;
    }
  }

  private scheduleDelayedIceRestart(pc: RTCPeerConnection): void {
    if (this.iceRestartTimer !== null) return;
    this.callbacks.onConnectionStatusChanged('reconnecting', 'Network fluctuation — stabilizing live call…');
    this.iceRestartTimer = window.setTimeout(() => {
      this.iceRestartTimer = null;
      if (
        !this.disposed &&
        this.pc === pc &&
        (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed' || pc.connectionState === 'disconnected')
      ) {
        void this.attemptIceRestart(pc);
      }
    }, ICE_DISCONNECT_RESTART_DELAY_MS);
  }

  private async createAndSendOffer(pc: RTCPeerConnection, iceRestart: boolean): Promise<void> {
    if (!this.callChannel || this.makingOffer || pc.signalingState === 'closed') return;
    try {
      this.makingOffer = true;
      if (iceRestart && typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
      const offer = await pc.createOffer({
        iceRestart,
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (this.disposed || this.pc !== pc || pc.connectionState === 'closed') return;
      await pc.setLocalDescription(offer);
      await this.callChannel.send({
        type: 'broadcast',
        event: 'rtc:offer',
        payload: {
          kind: 'offer',
          senderCode: this.myCode,
          sdp: pc.localDescription,
        },
      });
    } catch {
      // Non-fatal negotiation retry
    } finally {
      this.makingOffer = false;
    }
  }

  private async attemptIceRestart(pc: RTCPeerConnection): Promise<void> {
    if (this.disposed || this.pc !== pc || pc.signalingState === 'closed') return;
    if (this.iceRestartCount >= 3) {
      this.callbacks.onConnectionStatusChanged(
        'connected',
        'Co-Watch Sync active (peer media reconnecting on network change)'
      );
      return;
    }
    this.iceRestartCount += 1;
    this.callbacks.onConnectionStatusChanged('reconnecting', 'Reconnecting live audio/video…');

    try {
      if (typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
      const isPoliteOwner =
        this.isInitiator ||
        (this.partnerCode
          ? toPeerChannelKey(this.myCode) < toPeerChannelKey(this.partnerCode)
          : false);
      if (isPoliteOwner) {
        await this.createAndSendOffer(pc, true);
      }
    } catch {
      // Ignore transient ICE restart errors
    }
  }

  private async handleIncomingWebRtcSignal(msg: Record<string, unknown>): Promise<void> {
    const senderCode = normalizeDeviceCode(String(msg.senderCode || ''));
    if (!senderCode || toPeerChannelKey(senderCode) === toPeerChannelKey(this.myCode)) return;
    const pc = this.pc;
    if (!pc || pc.signalingState === 'closed') return;

    const kind = String(msg.kind || '');
    // Deterministic polite peer selection so mid-call renegotiation (camera / screen share) never deadlocks
    const polite = toPeerChannelKey(this.myCode) < toPeerChannelKey(senderCode);

    try {
      if (kind === 'offer' && msg.sdp) {
        const description = msg.sdp as RTCSessionDescriptionInit;
        const offerCollision =
          this.makingOffer || pc.signalingState !== 'stable';
        this.ignoreOffer = !polite && offerCollision;
        if (this.ignoreOffer) return;

        await pc.setRemoteDescription(new RTCSessionDescription(description));
        await this.flushPendingIceCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.callChannel?.send({
          type: 'broadcast',
          event: 'rtc:answer',
          payload: {
            kind: 'answer',
            senderCode: this.myCode,
            sdp: pc.localDescription,
          },
        });
        return;
      }

      if (kind === 'answer' && msg.sdp) {
        if (pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
        await this.flushPendingIceCandidates(pc);
        return;
      }

      if (kind === 'ice-candidate' && msg.candidate) {
        const candidateInit = msg.candidate as RTCIceCandidateInit;
        if (!pc.remoteDescription) {
          this.pendingIceCandidates.push(candidateInit);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
        } catch {
          if (!this.ignoreOffer) {
            // Ignore malformed or stale candidate
          }
        }
      }
    } catch {
      // Recoverable SDP/ICE race
    }
  }

  private async flushPendingIceCandidates(pc: RTCPeerConnection): Promise<void> {
    if (this.pendingIceCandidates.length === 0) return;
    const queued = [...this.pendingIceCandidates];
    this.pendingIceCandidates = [];
    for (const c of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private wireDataChannel(dc: RTCDataChannel): void {
    this.dataChannel = dc;
    dc.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data || '{}')) as Record<string, unknown>;
        this.handleIncomingSyncMessage(parsed);
      } catch {
        // Ignore malformed packet
      }
    };
    dc.onclose = () => {
      if (this.dataChannel === dc) {
        this.dataChannel = null;
      }
    };
  }

  private handleIncomingSyncMessage(msg: Record<string, unknown>): void {
    const senderCode = normalizeDeviceCode(String(msg.senderCode || ''));
    if (senderCode && toPeerChannelKey(senderCode) === toPeerChannelKey(this.myCode)) return;

    const eventId = typeof msg.eventId === 'string' ? msg.eventId : '';
    if (eventId) {
      if (this.seenSyncEventIds.has(eventId)) return;
      this.seenSyncEventIds.add(eventId);
      if (this.seenSyncEventIds.size > 160) {
        const oldest = this.seenSyncEventIds.values().next().value;
        if (oldest) this.seenSyncEventIds.delete(oldest);
      }
    }

    if (msg.type === 'leave') {
      void this.cleanupCallSession(false);
      this.callbacks.onPartnerLeft();
      return;
    }

    this.callbacks.onSyncEvent(msg);
  }

  /**
   * Broadcasts playback state over BOTH low-latency RTCDataChannel AND guaranteed Supabase Realtime call room.
   */
  public broadcastSyncEvent(payload: Record<string, unknown>): void {
    const packet = {
      ...payload,
      eventId: makeSignalingEventId(),
      senderCode: this.myCode,
    };
    this.seenSyncEventIds.add(packet.eventId);

    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify(packet));
      } catch {
        // Realtime broadcast below remains active
      }
    }

    if (this.callChannel) {
      try {
        void this.callChannel.send({
          type: 'broadcast',
          event: 'sync',
          payload: packet,
        });
      } catch {
        // Ignore transient Realtime error
      }
    }
  }

  public setMicMuted(muted: boolean): boolean {
    if (!this.localStream) return false;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
    return true;
  }

  public async setCameraEnabled(enable: boolean): Promise<{ enabled: boolean; stream: MediaStream | null }> {
    if (!enable) {
      this.localStream?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
      return { enabled: false, stream: this.localStream };
    }

    const existing = this.localStream?.getVideoTracks()[0];
    if (existing && existing.readyState === 'live') {
      existing.enabled = true;
      await this.replaceOutboundVideoTrack(existing);
      return { enabled: true, stream: this.localStream };
    }

    const res = await obtainLocalMediaWithFallback(true);
    if (!res.stream || res.stream.getVideoTracks().length === 0) {
      return { enabled: false, stream: this.localStream };
    }

    if (this.localStream && this.localStream !== res.stream) {
      // Preserve audio track if keeping original stream, or adopt new combined stream cleanly
      const oldAudio = this.localStream.getAudioTracks()[0];
      if (oldAudio && !oldAudio.enabled) {
        res.stream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      this.localStream.getTracks().forEach((t) => t.stop());
    }

    this.localStream = res.stream;
    this.acquisitionMode = res.mode;
    this.callbacks.onLocalStreamChanged(res.stream, res.mode);

    const newVideoTrack = res.stream.getVideoTracks()[0];
    const newAudioTrack = res.stream.getAudioTracks()[0];
    if (newAudioTrack) {
      await this.replaceOrAddTrack(newAudioTrack, res.stream);
    }
    if (newVideoTrack) {
      await this.replaceOrAddTrack(newVideoTrack, res.stream);
    }
    if (this.pc && this.callChannel) {
      await this.createAndSendOffer(this.pc, false);
    }
    return { enabled: true, stream: this.localStream };
  }

  public async toggleScreenShare(currentlySharing: boolean): Promise<{
    sharing: boolean;
    stream: MediaStream | null;
    error?: string;
  }> {
    if (currentlySharing) {
      if (this.screenStream) {
        this.screenStream.getTracks().forEach((t) => t.stop());
        this.screenStream = null;
      }
      const camTrack = this.localStream?.getVideoTracks()[0] || null;
      await this.replaceOutboundVideoTrack(camTrack);
      this.callbacks.onLocalStreamChanged(this.localStream, this.acquisitionMode);
      return { sharing: false, stream: this.localStream };
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      return { sharing: false, stream: this.localStream, error: 'Screen sharing is not supported in this browser.' };
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      this.screenStream = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0] || null;
      if (screenTrack) {
        await this.replaceOrAddTrack(screenTrack, displayStream);
        if (this.pc && this.callChannel) {
          await this.createAndSendOffer(this.pc, false);
        }
        screenTrack.onended = () => {
          this.screenStream = null;
          const camTrack = this.localStream?.getVideoTracks()[0] || null;
          void this.replaceOutboundVideoTrack(camTrack).then(() => {
            if (this.pc && this.callChannel) {
              void this.createAndSendOffer(this.pc, false);
            }
          });
          this.callbacks.onLocalStreamChanged(this.localStream, this.acquisitionMode);
        };
      }
      this.callbacks.onLocalStreamChanged(displayStream, this.acquisitionMode);
      return { sharing: true, stream: displayStream };
    } catch {
      return { sharing: false, stream: this.localStream };
    }
  }

  private async replaceOutboundVideoTrack(track: MediaStreamTrack | null): Promise<void> {
    const pc = this.pc;
    if (!pc || pc.signalingState === 'closed') return;
    const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (sender) {
      try {
        await sender.replaceTrack(track);
      } catch {
        // Ignore transient replaceTrack failure
      }
    }
  }

  private async replaceOrAddTrack(track: MediaStreamTrack, stream: MediaStream): Promise<void> {
    const pc = this.pc;
    if (!pc || pc.signalingState === 'closed') return;
    const existingSender = pc.getSenders().find((s) => s.track?.kind === track.kind);
    if (existingSender) {
      try {
        await existingSender.replaceTrack(track);
        return;
      } catch {
        // Fall through to addTrack / transceiver
      }
    }
    const matchingTransceiver = pc
      .getTransceivers()
      .find((t) => t.receiver?.track?.kind === track.kind && !t.sender.track);
    if (matchingTransceiver) {
      try {
        matchingTransceiver.direction = 'sendrecv';
        await matchingTransceiver.sender.replaceTrack(track);
        return;
      } catch {
        // Fall through to addTrack
      }
    }
    try {
      pc.addTrack(track, stream);
    } catch {
      // Ignore duplicate track
    }
  }

  public async cleanupCallSession(notifyPartner: boolean): Promise<void> {
    if (notifyPartner && this.partnerCode) {
      this.broadcastSyncEvent({ type: 'leave' });
    }

    if (this.dataChannel) {
      try {
        this.dataChannel.close();
      } catch {
        // Ignore
      }
      this.dataChannel = null;
    }

    if (this.pc) {
      try {
        this.pc.onicecandidate = null;
        this.pc.ontrack = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.onconnectionstatechange = null;
        this.pc.onnegotiationneeded = null;
        this.pc.ondatachannel = null;
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }

    if (this.callChannel && supabase) {
      try {
        await supabase.removeChannel(this.callChannel);
      } catch {
        // Ignore
      }
      this.callChannel = null;
    }

    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }

    this.clearIceRestartTimer();
    this.remoteStream = null;
    this.partnerCode = null;
    this.pendingIceCandidates = [];
    this.makingOffer = false;
    this.ignoreOffer = false;
    this.iceRestartCount = 0;

    this.callbacks.onLocalStreamChanged(null, 'recvonly');
    this.callbacks.onRemoteStreamChanged(null);
    this.callbacks.onConnectionStatusChanged('idle', '');
  }

  public destroy(): void {
    this.disposed = true;
    void this.cleanupCallSession(false);
    if (this.inboxChannel && supabase) {
      try {
        void supabase.removeChannel(this.inboxChannel);
      } catch {
        // Ignore
      }
      this.inboxChannel = null;
    }
  }
}
