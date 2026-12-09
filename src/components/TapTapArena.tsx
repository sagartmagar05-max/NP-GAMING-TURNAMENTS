import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  Heart,
  Infinity as InfinityIcon,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  ShieldCheck,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  TapTapMatch,
  TapTapRtcSignalMessage,
  TapTapState,
  TapTapTierSummary,
  TapTapVoiceChunkMessage,
  UserProfile,
} from '../types';

interface TapTapArenaProps {
  tapTap: TapTapState | null;
  currentUser: UserProfile;
  onBack: () => void;
  onJoinTapTap: (entryCoins?: number) => Promise<boolean>;
  onLeaveTapTap: () => Promise<boolean>;
  onReadyTapTap: (matchId?: string, ready?: boolean) => Promise<boolean>;
  onSendTapDelta: (matchId: string, delta: number) => void;
  onRefreshTapTap: () => void;
  onSendTapTapRtcSignal: (
    matchId: string,
    toUserId: string,
    signalType: 'offer' | 'answer' | 'ice' | 'mic-state',
    data: unknown
  ) => void;
  onSubscribeTapTapRtc: (listener: (msg: TapTapRtcSignalMessage) => void) => () => void;
  onSendTapTapVoiceChunk: (
    matchId: string,
    toUserId: string,
    sampleRate: number,
    pcmB64: string
  ) => void;
  onSubscribeTapTapVoice: (listener: (msg: TapTapVoiceChunkMessage) => void) => () => void;
  onAdminStartTapTap?: (matchId?: string, entryCoins?: number) => Promise<boolean>;
  onGoToWithdraw: () => void;
}

const DEFAULT_TIERS: { tierIndex: 1 | 2 | 3 | 4; entryCoins: number; prizeCoins: number }[] = [
  { tierIndex: 1, entryCoins: 30, prizeCoins: 50 },
  { tierIndex: 2, entryCoins: 50, prizeCoins: 90 },
  { tierIndex: 3, entryCoins: 70, prizeCoins: 130 },
  { tierIndex: 4, entryCoins: 100, prizeCoins: 190 },
];

function formatMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

const TARGET_VOICE_RATE = 16000;

function encodeInt16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const chunk = 0x4000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return window.btoa(binary);
}

function decodeBase64ToFloat32(b64: string): Float32Array {
  const binary = window.atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const out = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    out[i] = int16[i] / 32768;
  }
  return out;
}

function downsampleToInt16(input: Float32Array, inputRate: number, outputRate: number): Int16Array {
  if (inputRate <= outputRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / outputRate;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < newLength) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += input[i];
      count += 1;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

interface TapTapVoiceMicBarProps {
  match: TapTapMatch;
  currentUserId: string;
  onSendSignal: (
    matchId: string,
    toUserId: string,
    signalType: 'offer' | 'answer' | 'ice' | 'mic-state',
    data: unknown
  ) => void;
  onSubscribeRtc: (listener: (msg: TapTapRtcSignalMessage) => void) => () => void;
  onSendVoiceChunk: (
    matchId: string,
    toUserId: string,
    sampleRate: number,
    pcmB64: string
  ) => void;
  onSubscribeVoice: (listener: (msg: TapTapVoiceChunkMessage) => void) => () => void;
}

const TapTapVoiceMicBar: React.FC<TapTapVoiceMicBarProps> = ({
  match,
  currentUserId,
  onSendSignal,
  onSubscribeRtc,
  onSendVoiceChunk,
  onSubscribeVoice,
}) => {
  const opponent = match.players.find((p) => p.userId !== currentUserId) || null;
  const opponentId = opponent?.userId || '';
  const me = match.players.find((p) => p.userId === currentUserId) || null;
  const isPolite = (me?.slotNumber || 2) > (opponent?.slotNumber || 1);

  const [micMuted, setMicMuted] = useState(true);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [opponentMicMuted, setOpponentMicMuted] = useState(true);
  const [opponentSpeaking, setOpponentSpeaking] = useState(false);
  const [selfSpeaking, setSelfSpeaking] = useState(false);
  const [speakerBlocked, setSpeakerBlocked] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>(
    'idle'
  );
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const micMutedRef = useRef(true);
  const speakerMutedRef = useRef(false);
  const rtcConnectedRef = useRef(false);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const speakerGainRef = useRef<GainNode | null>(null);
  const nextPlayTimeRef = useRef(0);
  const oppSpeakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selfSpeakingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSamplesRef = useRef<number[]>([]);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerGainRef.current && playbackCtxRef.current) {
      speakerGainRef.current.gain.setValueAtTime(
        speakerMuted ? 0 : 1.2,
        playbackCtxRef.current.currentTime
      );
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = speakerMuted;
    }
  }, [speakerMuted]);

  const ensurePlaybackAudio = useCallback(() => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!playbackCtxRef.current) {
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = speakerMutedRef.current ? 0 : 1.2;
      gain.connect(ctx.destination);
      playbackCtxRef.current = ctx;
      speakerGainRef.current = gain;
    }
    if (playbackCtxRef.current.state === 'suspended') {
      void playbackCtxRef.current
        .resume()
        .then(() => {
          setSpeakerBlocked(false);
        })
        .catch(() => {});
    } else {
      setSpeakerBlocked(false);
    }
    if (remoteAudioRef.current && remoteAudioRef.current.srcObject) {
      void remoteAudioRef.current.play().catch(() => {});
    }
    return playbackCtxRef.current;
  }, []);

  // Auto-unlock audio output on any tap anywhere on screen
  useEffect(() => {
    const unlock = () => {
      ensurePlaybackAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, [ensurePlaybackAudio]);

  const cleanupVoice = useCallback(() => {
    rtcConnectedRef.current = false;
    if (oppSpeakingTimerRef.current) clearTimeout(oppSpeakingTimerRef.current);
    if (selfSpeakingTimerRef.current) clearTimeout(selfSpeakingTimerRef.current);
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore disconnect error
      }
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close().catch(() => {});
      captureCtxRef.current = null;
    }
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
      speakerGainRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore close error
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingIceRef.current = [];
    pendingSamplesRef.current = [];
  }, []);

  const ensurePeerConnection = useCallback(() => {
    if (pcRef.current) return pcRef.current;
    if (typeof RTCPeerConnection === 'undefined') return null;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    pc.onicecandidate = (evt) => {
      if (evt.candidate && opponentId) {
        onSendSignal(match.id, opponentId, 'ice', evt.candidate.toJSON());
      }
    };

    pc.ontrack = (evt) => {
      const [remoteStream] = evt.streams;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream || new MediaStream([evt.track]);
        remoteAudioRef.current.muted = speakerMutedRef.current;
        void remoteAudioRef.current.play().catch(() => {});
      }
      setVoiceStatus('connected');
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        rtcConnectedRef.current = true;
        setVoiceStatus('connected');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        rtcConnectedRef.current = false;
        setVoiceStatus('connecting');
      }
    };

    pcRef.current = pc;
    return pc;
  }, [match.id, opponentId, onSendSignal]);

  const sendOffer = useCallback(
    async (pc: RTCPeerConnection) => {
      if (!opponentId || makingOfferRef.current) return;
      try {
        makingOfferRef.current = true;
        setVoiceStatus((s) => (s === 'connected' ? s : 'connecting'));
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        onSendSignal(match.id, opponentId, 'offer', pc.localDescription);
      } catch {
        // ignore transient offer error
      } finally {
        makingOfferRef.current = false;
      }
    },
    [match.id, opponentId, onSendSignal]
  );

  // Subscribe to WebRTC signaling
  useEffect(() => {
    if (!opponentId) return;
    const unsubscribe = onSubscribeRtc((msg) => {
      if (msg.matchId !== match.id || msg.fromUserId !== opponentId) return;

      if (msg.signalType === 'mic-state') {
        const payload = msg.data as { muted?: boolean } | null;
        if (payload && typeof payload.muted === 'boolean') {
          setOpponentMicMuted(payload.muted);
          if (payload.muted) setOpponentSpeaking(false);
        }
        return;
      }

      const pc = ensurePeerConnection();
      if (!pc) return;

      void (async () => {
        try {
          if (msg.signalType === 'offer') {
            const desc = msg.data as RTCSessionDescriptionInit;
            const offerCollision =
              makingOfferRef.current || pc.signalingState !== 'stable';
            ignoreOfferRef.current = !isPolite && offerCollision;
            if (ignoreOfferRef.current) return;

            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            for (const cand of pendingIceRef.current.splice(0)) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            onSendSignal(match.id, opponentId, 'answer', pc.localDescription);
          } else if (msg.signalType === 'answer') {
            const desc = msg.data as RTCSessionDescriptionInit;
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(desc));
              for (const cand of pendingIceRef.current.splice(0)) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
            }
          } else if (msg.signalType === 'ice') {
            const cand = msg.data as RTCIceCandidateInit;
            if (cand) {
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              } else {
                pendingIceRef.current.push(cand);
              }
            }
          }
        } catch {
          // ignore stale RTC signaling frames
        }
      })();
    });

    return () => {
      unsubscribe();
    };
  }, [match.id, opponentId, isPolite, ensurePeerConnection, onSendSignal, onSubscribeRtc]);

  // Subscribe to reliable WS live voice chunks (guaranteed delivery even behind 4G/Cloud NAT)
  useEffect(() => {
    if (!opponentId) return;
    const unsubscribe = onSubscribeVoice((msg) => {
      if (msg.matchId !== match.id || msg.fromUserId !== opponentId) return;
      setOpponentMicMuted(false);

      // If direct WebRTC P2P is already connected and active, avoid duplicate playback
      if (rtcConnectedRef.current) return;

      try {
        const samples = decodeBase64ToFloat32(msg.pcmB64);
        if (samples.length === 0) return;

        let sumSq = 0;
        for (let i = 0; i < samples.length; i += 4) {
          sumSq += samples[i] * samples[i];
        }
        const rms = Math.sqrt(sumSq / Math.max(1, Math.ceil(samples.length / 4)));
        if (rms > 0.008) {
          setOpponentSpeaking(true);
          if (oppSpeakingTimerRef.current) clearTimeout(oppSpeakingTimerRef.current);
          oppSpeakingTimerRef.current = setTimeout(() => setOpponentSpeaking(false), 450);
        }

        const ctx = ensurePlaybackAudio();
        if (!ctx || !speakerGainRef.current) return;

        if (ctx.state === 'suspended') {
          setSpeakerBlocked(true);
          void ctx.resume().catch(() => {});
          return;
        }
        setSpeakerBlocked(false);
        setVoiceStatus('connected');

        const audioBuf = ctx.createBuffer(1, samples.length, msg.sampleRate || TARGET_VOICE_RATE);
        audioBuf.getChannelData(0).set(samples);

        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.connect(speakerGainRef.current);

        const now = ctx.currentTime;
        if (nextPlayTimeRef.current < now || nextPlayTimeRef.current > now + 0.45) {
          nextPlayTimeRef.current = now + 0.035;
        }
        src.start(nextPlayTimeRef.current);
        nextPlayTimeRef.current += audioBuf.duration;
      } catch {
        // ignore corrupted audio frame
      }
    });

    return () => {
      unsubscribe();
    };
  }, [match.id, opponentId, ensurePlaybackAudio, onSubscribeVoice]);

  useEffect(() => {
    return () => {
      cleanupVoice();
    };
  }, [match.id, cleanupVoice]);

  const startCapturePipeline = useCallback(
    (stream: MediaStream) => {
      if (processorRef.current || !opponentId) return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const capCtx = new AudioCtx();
        captureCtxRef.current = capCtx;
        if (capCtx.state === 'suspended') {
          void capCtx.resume().catch(() => {});
        }
        const source = capCtx.createMediaStreamSource(stream);
        const processor = capCtx.createScriptProcessor(2048, 1, 1);
        const zeroGain = capCtx.createGain();
        zeroGain.gain.value = 0;

        processor.onaudioprocess = (evt) => {
          if (micMutedRef.current) return;
          const input = evt.inputBuffer.getChannelData(0);

          let sumSq = 0;
          for (let i = 0; i < input.length; i += 8) {
            sumSq += input[i] * input[i];
          }
          const rms = Math.sqrt(sumSq / Math.max(1, Math.ceil(input.length / 8)));
          if (rms > 0.01) {
            setSelfSpeaking(true);
            if (selfSpeakingTimerRef.current) clearTimeout(selfSpeakingTimerRef.current);
            selfSpeakingTimerRef.current = setTimeout(() => setSelfSpeaking(false), 350);
          }

          // When P2P WebRTC is connected, skip WS voice chunks
          if (rtcConnectedRef.current) return;

          const pcmChunk = downsampleToInt16(input, capCtx.sampleRate, TARGET_VOICE_RATE);
          for (let i = 0; i < pcmChunk.length; i += 1) {
            pendingSamplesRef.current.push(pcmChunk[i]);
          }
          if (pendingSamplesRef.current.length >= 1024) {
            const batch = new Int16Array(pendingSamplesRef.current.splice(0));
            const b64 = encodeInt16ToBase64(batch);
            onSendVoiceChunk(match.id, opponentId, TARGET_VOICE_RATE, b64);
          }
        };

        source.connect(processor);
        processor.connect(zeroGain);
        zeroGain.connect(capCtx.destination);
        processorRef.current = processor;
      } catch {
        // Ignore capture AudioContext init failures cleanly
      }
    },
    [match.id, opponentId, onSendVoiceChunk]
  );

  const handleToggleMic = async () => {
    setVoiceError(null);
    if (!opponentId) return;

    // Always unlock playback AudioContext on user tap
    ensurePlaybackAudio();

    if (!micMuted) {
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
      }
      pendingSamplesRef.current = [];
      setSelfSpeaking(false);
      setMicMuted(true);
      onSendSignal(match.id, opponentId, 'mic-state', { muted: true });
      return;
    }

    try {
      if (!localStreamRef.current) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setVoiceError('Voice mic requires HTTPS or a browser supporting microphone access.');
          setVoiceStatus('error');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        localStreamRef.current = stream;

        startCapturePipeline(stream);

        const pc = ensurePeerConnection();
        if (pc) {
          stream.getAudioTracks().forEach((track) => {
            track.enabled = true;
            const audioTransceiver = pc
              .getTransceivers()
              .find(
                (t) => t.receiver?.track?.kind === 'audio' || t.sender?.track?.kind === 'audio'
              );
            if (audioTransceiver) {
              audioTransceiver.direction = 'sendrecv';
              void audioTransceiver.sender.replaceTrack(track);
            } else {
              pc.addTrack(track, stream);
            }
          });
          await sendOffer(pc);
        }
      } else {
        localStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
        if (captureCtxRef.current?.state === 'suspended') {
          void captureCtxRef.current.resume().catch(() => {});
        }
      }

      setMicMuted(false);
      onSendSignal(match.id, opponentId, 'mic-state', { muted: false });
    } catch {
      setVoiceError('Microphone permission blocked. Allow Mic in browser/app settings to talk.');
      setVoiceStatus('error');
    }
  };

  if (!opponent) return null;

  return (
    <div className="bg-[#0D0F20] border border-sky-400/35 rounded-2xl p-3 space-y-2">
      <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
              !micMuted
                ? selfSpeaking
                  ? 'bg-emerald-500/35 border-emerald-300 text-emerald-200'
                  : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-white/6 border-white/10 text-slate-400'
            }`}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 animate-pulse" />}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white truncate">
              1v1 Voice Chat · @{opponent.username}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              {opponentSpeaking
                ? `@${opponent.username} is speaking live...`
                : !micMuted && selfSpeaking
                ? 'Sending your voice to opponent...'
                : !micMuted
                ? 'Your mic is ON · Speak to talk'
                : voiceStatus === 'connected' && !opponentMicMuted
                ? 'Voice LIVE · Opponent mic ON'
                : 'Tap Mic Muted to talk with your opponent'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {speakerBlocked && (
            <button
              type="button"
              onClick={() => ensurePlaybackAudio()}
              className="min-h-[36px] px-2.5 rounded-xl bg-amber-500 text-slate-950 text-[11px] font-extrabold"
            >
              Tap to Hear Audio
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleMic()}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition-all ${
              micMuted
                ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/45 text-rose-200'
                : 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-slate-950'
            }`}
          >
            {micMuted ? (
              <>
                <MicOff className="w-3.5 h-3.5" />
                <span>Mic Muted</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>Mic ON</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              ensurePlaybackAudio();
              setSpeakerMuted((prev) => !prev);
            }}
            title={speakerMuted ? 'Unmute Opponent Audio' : 'Mute Opponent Audio'}
            className={`min-h-[36px] px-2.5 rounded-xl text-xs font-bold flex items-center gap-1 border ${
              speakerMuted
                ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                : 'bg-white/8 border-white/15 text-slate-200 hover:border-white/30'
            }`}
          >
            {speakerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {voiceError && (
        <p className="text-[11px] text-rose-300 bg-rose-500/15 border border-rose-500/35 rounded-xl px-2.5 py-1.5">
          {voiceError}
        </p>
      )}
    </div>
  );
};

interface LiveTapPadProps {
  match: TapTapMatch;
  currentUserId: string;
  serverOffsetMs: number;
  isParticipant: boolean;
  onSendTapDelta: (matchId: string, delta: number) => void;
  onRefreshTapTap: () => void;
}

const POOL_SIZE = 8;

const LiveTapPad: React.FC<LiveTapPadProps> = React.memo(
  ({
    match,
    currentUserId,
    serverOffsetMs,
    isParticipant,
    onSendTapDelta,
    onRefreshTapTap,
  }) => {
    const p1 = match.players[0];
    const p2 = match.players[1];
    const amP1 = p1?.userId === currentUserId;
    const amP2 = p2?.userId === currentUserId;
    const myPlayer = amP1 ? p1 : amP2 ? p2 : undefined;

    const [localMyTaps, setLocalMyTaps] = useState(0);
    const [gateTappedLocally, setGateTappedLocally] = useState(false);
    const localTotalRef = useRef(0);
    const flushedTotalRef = useRef(0);
    const lastMatchIdRef = useRef(match.id);
    const lastStatusRef = useRef(match.status);

    const tapButtonRef = useRef<HTMLButtonElement | null>(null);
    const timerHeaderRef = useRef<HTMLSpanElement | null>(null);
    const timerPadRef = useRef<HTMLSpanElement | null>(null);
    const statusLabelRef = useRef<HTMLSpanElement | null>(null);
    const gateTimerRef = useRef<HTMLSpanElement | null>(null);
    const poolNodesRef = useRef<(HTMLSpanElement | null)[]>([]);
    const poolCursorRef = useRef(0);
    const didRequestGateExpireSyncRef = useRef(false);
    const didRequestEndSyncRef = useRef(false);

    const initialAdjustedNow = Date.now() + serverOffsetMs;
    const [phase, setPhase] = useState<'awaiting_taps' | 'playing' | 'ending'>(() => {
      if (match.status === 'awaiting_taps') return 'awaiting_taps';
      if (match.battleEndsAtMs && initialAdjustedNow >= match.battleEndsAtMs) return 'ending';
      return 'playing';
    });

    useEffect(() => {
      if (lastMatchIdRef.current !== match.id) {
        lastMatchIdRef.current = match.id;
        lastStatusRef.current = match.status;
        localTotalRef.current = 0;
        flushedTotalRef.current = 0;
        setLocalMyTaps(0);
        setGateTappedLocally(Boolean(myPlayer?.hasStartedTapping));
        didRequestGateExpireSyncRef.current = false;
        didRequestEndSyncRef.current = false;
      } else if (lastStatusRef.current !== match.status) {
        lastStatusRef.current = match.status;
        if (match.status === 'playing') {
          // Both players tapped -> 60s battle starts fresh at 0 VS 0!
          localTotalRef.current = 0;
          flushedTotalRef.current = 0;
          setLocalMyTaps(0);
          didRequestEndSyncRef.current = false;
        }
      }
    }, [match.id, match.status, myPlayer?.hasStartedTapping]);

    useEffect(() => {
      if (match.status === 'awaiting_taps') {
        if (myPlayer?.hasStartedTapping) {
          setGateTappedLocally(true);
        }
        return;
      }
      const serverMe = amP1 ? p1?.taps || 0 : amP2 ? p2?.taps || 0 : 0;
      if (serverMe > localTotalRef.current) {
        localTotalRef.current = serverMe;
        flushedTotalRef.current = Math.max(flushedTotalRef.current, serverMe);
        setLocalMyTaps(serverMe);
      }
    }, [match.status, amP1, amP2, p1?.taps, p2?.taps, myPlayer?.hasStartedTapping]);

    useEffect(() => {
      let rafId = 0;
      const tick = () => {
        const adjNow = Date.now() + serverOffsetMs;

        if (match.status === 'awaiting_taps') {
          setPhase((prev) => (prev !== 'awaiting_taps' ? 'awaiting_taps' : prev));
          const gateEndMs = match.tapGateEndsAtMs || adjNow + 300000;
          const remMs = Math.max(0, gateEndMs - adjNow);
          const mmss = formatMmSs(remMs);
          if (gateTimerRef.current) {
            gateTimerRef.current.textContent = mmss;
          }
          if (timerHeaderRef.current) {
            timerHeaderRef.current.textContent = `Gate ${mmss} · 60s Wait`;
          }
          if (statusLabelRef.current) {
            statusLabelRef.current.textContent =
              '60s timer starts ONLY when BOTH players tap! (Hidden 0 VS 0)';
          }
          if (remMs <= 0 && !didRequestGateExpireSyncRef.current) {
            didRequestGateExpireSyncRef.current = true;
            onRefreshTapTap();
          }
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        const startMs = match.battleStartsAtMs || adjNow;
        const endMs = match.battleEndsAtMs || startMs + (match.durationSec || 60) * 1000;

        if (adjNow < endMs) {
          const remSec = ((endMs - adjNow) / 1000).toFixed(1);
          if (timerHeaderRef.current) {
            timerHeaderRef.current.textContent = `${remSec}s left`;
          }
          if (timerPadRef.current) {
            timerPadRef.current.textContent = `${remSec}s Remaining`;
          }
          if (statusLabelRef.current) {
            statusLabelRef.current.textContent = 'BOTH ACTIVE — TAP FAST (60s BATTLE)!';
          }
          setPhase((prev) => (prev !== 'playing' ? 'playing' : prev));
        } else {
          if (timerHeaderRef.current) {
            timerHeaderRef.current.textContent = '0.0s left';
          }
          if (timerPadRef.current) {
            timerPadRef.current.textContent = 'Calculating Winner...';
          }
          if (statusLabelRef.current) {
            statusLabelRef.current.textContent = 'Calculating Winner...';
          }
          setPhase((prev) => (prev !== 'ending' ? 'ending' : prev));
          if (!didRequestEndSyncRef.current) {
            didRequestEndSyncRef.current = true;
            onRefreshTapTap();
          }
          return;
        }

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    }, [
      match.id,
      match.status,
      match.tapGateEndsAtMs,
      match.battleStartsAtMs,
      match.battleEndsAtMs,
      match.durationSec,
      serverOffsetMs,
      onRefreshTapTap,
    ]);

    useEffect(() => {
      if (!isParticipant || phase !== 'playing') return;

      const flush = () => {
        const diff = localTotalRef.current - flushedTotalRef.current;
        if (diff > 0) {
          const chunk = Math.min(50, diff);
          flushedTotalRef.current += chunk;
          onSendTapDelta(match.id, chunk);
        }
      };

      const interval = setInterval(flush, 120);
      return () => {
        flush();
        clearInterval(interval);
      };
    }, [match.id, isParticipant, phase, onSendTapDelta]);

    const handlePointerTap = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!isParticipant) return;

      if (phase === 'awaiting_taps') {
        if (!gateTappedLocally && !myPlayer?.hasStartedTapping) {
          setGateTappedLocally(true);
          onSendTapDelta(match.id, 1);
        }
        return;
      }

      if (phase !== 'playing') return;
      const adjNow = Date.now() + serverOffsetMs;
      if (match.battleEndsAtMs && adjNow >= match.battleEndsAtMs) return;

      const nextCount = localTotalRef.current + 1;
      localTotalRef.current = nextCount;
      setLocalMyTaps(nextCount);

      const btn = tapButtonRef.current;
      if (btn) {
        const rect = btn.getBoundingClientRect();
        const x = Math.max(
          24,
          Math.min(rect.width - 24, (e.clientX || rect.left + rect.width / 2) - rect.left)
        );
        const y = Math.max(
          24,
          Math.min(rect.height - 24, (e.clientY || rect.top + rect.height / 2) - rect.top)
        );

        const slotIdx = poolCursorRef.current % POOL_SIZE;
        poolCursorRef.current += 1;
        const particle = poolNodesRef.current[slotIdx];
        if (particle) {
          particle.style.left = `${x}px`;
          particle.style.top = `${y}px`;
          particle.getAnimations().forEach((a) => a.cancel());
          particle.animate(
            [
              { opacity: 1, transform: 'translate(-50%, -50%) scale(0.95)' },
              { opacity: 0, transform: 'translate(-50%, -140%) scale(1.25)' },
            ],
            { duration: 380, easing: 'ease-out', fill: 'forwards' }
          );
        }

        btn.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(0.975)' }, { transform: 'scale(1)' }],
          { duration: 75, easing: 'ease-out' }
        );
      }
    };

    const isGatePhase = phase === 'awaiting_taps';
    const iHaveTappedInGate = isGatePhase && (gateTappedLocally || Boolean(myPlayer?.hasStartedTapping));

    // Strictly hide any solo tap counts during awaiting_taps -> always show 0 VS 0
    const p1Taps = isGatePhase ? 0 : amP1 ? Math.max(localMyTaps, p1?.taps || 0) : p1?.taps || 0;
    const p2Taps = isGatePhase ? 0 : amP2 ? Math.max(localMyTaps, p2?.taps || 0) : p2?.taps || 0;
    const totalSum = p1Taps + p2Taps;
    const p1Pct =
      totalSum > 0 ? Math.max(10, Math.min(90, Math.round((p1Taps / totalSum) * 100))) : 50;

    return (
      <div className="bg-[#131629] border border-rose-400/45 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200">
            ₹{match.entryCoins} Entry → Win ₹{match.prizeCoins}
          </span>
          <span className="text-amber-300">
            {isGatePhase ? 'Waiting for Both Taps (5m Window)' : 'Higher Taps Wins!'}
          </span>
        </div>

        {/* Top VS Scoreboard: Always 0 VS 0 until both start tapping */}
        <div className="grid grid-cols-11 items-center gap-2">
          <div
            className={`col-span-5 rounded-2xl p-3 border ${
              amP1 ? 'bg-indigo-600/20 border-indigo-400/55' : 'bg-[#0D0F20] border-white/10'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-300 truncate">
              @{p1?.username || 'Player 1'} {amP1 ? '(YOU)' : ''}
            </p>
            <p className="text-3xl font-black text-white tabular-nums mt-0.5 flex items-center gap-1.5">
              <Heart className="w-5 h-5 text-rose-400 fill-rose-400 shrink-0" />
              <span>{p1Taps}</span>
            </p>
          </div>

          <div className="col-span-1 flex flex-col items-center justify-center">
            <span className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black tracking-wider">
              VS
            </span>
          </div>

          <div
            className={`col-span-5 rounded-2xl p-3 border text-right ${
              amP2 ? 'bg-indigo-600/20 border-indigo-400/55' : 'bg-[#0D0F20] border-white/10'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-300 truncate">
              @{p2?.username || 'Player 2'} {amP2 ? '(YOU)' : ''}
            </p>
            <p className="text-3xl font-black text-white tabular-nums mt-0.5 flex items-center justify-end gap-1.5">
              <span>{p2Taps}</span>
              <Heart className="w-5 h-5 text-pink-400 fill-pink-400 shrink-0" />
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-3.5 w-full rounded-full bg-pink-600/40 overflow-hidden flex border border-white/10">
            <div
              style={{ width: `${p1Pct}%`, willChange: 'width' }}
              className="h-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-[width] duration-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs font-bold gap-2">
            <span ref={statusLabelRef} className="text-sky-300 truncate">
              {isGatePhase
                ? '60s timer starts ONLY when BOTH players tap! (Hidden 0 VS 0)'
                : phase === 'playing'
                ? 'BOTH ACTIVE — TAP FAST (60s BATTLE)!'
                : 'Calculating Winner...'}
            </span>
            <span ref={timerHeaderRef} className="font-mono text-amber-300 tabular-nums shrink-0">
              {isGatePhase ? 'Gate 5:00' : `${match.durationSec || 60}.0s left`}
            </span>
          </div>
        </div>

        {isGatePhase ? (
          isParticipant ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-amber-500/12 border border-amber-400/35 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-200 font-semibold">
                  5-Min Start Window (Auto Draw &amp; ₹{match.entryCoins} Refund if both do not tap)
                </span>
                <span
                  ref={gateTimerRef}
                  className="font-mono font-extrabold text-amber-300 tabular-nums shrink-0"
                >
                  5:00
                </span>
              </div>

              <button
                type="button"
                onPointerDown={handlePointerTap}
                disabled={iHaveTappedInGate}
                style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
                className={`w-full min-h-[150px] rounded-3xl border-2 flex flex-col items-center justify-center gap-2 p-5 text-center transition-all ${
                  iHaveTappedInGate
                    ? 'bg-indigo-500/15 border-indigo-400/45 text-indigo-100 cursor-default'
                    : 'bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-500 border-white/40 text-slate-950 shadow-lg'
                }`}
              >
                {iHaveTappedInGate ? (
                  <>
                    <Timer className="w-9 h-9 text-amber-300 animate-spin" />
                    <span className="text-base font-black text-white">
                      Your First Tap Registered! Waiting for Opponent...
                    </span>
                    <span className="text-xs text-slate-300 max-w-sm">
                      Score stays hidden at 0 VS 0 so nobody gets a solo head-start. The 60s timer
                      starts the instant both players tap!
                    </span>
                  </>
                ) : (
                  <>
                    <Flame className="w-10 h-10 text-slate-950 animate-bounce" />
                    <span className="text-xl font-black uppercase tracking-wide">
                      TAP TO START 60s BATTLE!
                    </span>
                    <span className="text-xs font-bold text-slate-900/90 max-w-sm">
                      Both players must tap within 5 minutes — otherwise match draws &amp; ₹
                      {match.entryCoins} refunds automatically.
                    </span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="py-8 rounded-3xl bg-[#0D0F20] border border-amber-400/30 text-center space-y-2 px-4">
              <Timer className="w-8 h-8 text-amber-300 mx-auto animate-spin" />
              <p className="text-sm font-bold text-white">
                @{p1?.username} vs @{p2?.username} — Waiting for Both Players to Start Tapping
              </p>
              <p className="text-xs text-slate-400">
                Single-player taps stay hidden at 0 VS 0 until both players tap within 5 minutes.
              </p>
            </div>
          )
        ) : isParticipant ? (
          <button
            ref={tapButtonRef}
            type="button"
            onPointerDown={handlePointerTap}
            disabled={phase === 'ending'}
            style={{
              touchAction: 'manipulation',
              WebkitTapHighlightColor: 'transparent',
              userSelect: 'none',
              willChange: 'transform',
            }}
            className="relative w-full h-60 rounded-3xl bg-gradient-to-br from-rose-600 via-pink-600 to-orange-500 border-4 border-white/30 flex flex-col items-center justify-center gap-2 select-none overflow-hidden disabled:opacity-60"
          >
            {Array.from({ length: POOL_SIZE }).map((_, idx) => (
              <span
                key={idx}
                ref={(el) => {
                  poolNodesRef.current[idx] = el;
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className="pointer-events-none absolute text-white font-black text-lg"
              >
                +1 ❤️
              </span>
            ))}
            <Heart className="w-16 h-16 text-white fill-white pointer-events-none" />
            <span className="text-2xl font-black text-white tracking-wide pointer-events-none">
              TAP LIKE FAST!
            </span>
            <span
              ref={timerPadRef}
              className="text-xs font-bold text-white bg-black/30 px-3.5 py-1 rounded-full tabular-nums pointer-events-none"
            >
              60.0s Remaining
            </span>
          </button>
        ) : (
          <div className="py-8 rounded-3xl bg-[#0D0F20] border border-white/10 text-center space-y-2">
            <Users className="w-8 h-8 text-sky-400 mx-auto" />
            <p className="text-sm font-bold text-white">
              @{p1?.username} vs @{p2?.username} Live 60s Battle (₹{match.entryCoins} → ₹
              {match.prizeCoins})!
            </p>
            <p className="text-xs text-slate-400">
              Pick any tier below (₹30, ₹50, ₹70, ₹100) to join your own match.
            </p>
          </div>
        )}
      </div>
    );
  }
);

LiveTapPad.displayName = 'LiveTapPad';

export const TapTapArena: React.FC<TapTapArenaProps> = ({
  tapTap,
  currentUser,
  onBack,
  onJoinTapTap,
  onLeaveTapTap,
  onReadyTapTap,
  onSendTapDelta,
  onRefreshTapTap,
  onSendTapTapRtcSignal,
  onSubscribeTapTapRtc,
  onSendTapTapVoiceChunk,
  onSubscribeTapTapVoice,
  onAdminStartTapTap,
  onGoToWithdraw,
}) => {
  const [busy, setBusy] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<number>(30);

  const serverOffsetMs = tapTap ? tapTap.serverNowMs - Date.now() : 0;
  const tiers: TapTapTierSummary[] =
    tapTap?.tiers && tapTap.tiers.length > 0
      ? tapTap.tiers
      : DEFAULT_TIERS.map((t) => ({
          ...t,
          durationSec: 60,
          openMatch: null,
          readyMatch: null,
          liveMatch: null,
        }));

  const liveMatches = tapTap?.liveMatches || (tapTap?.liveMatch ? [tapTap.liveMatch] : []);
  const myLiveMatch =
    liveMatches.find((m) => m.players.some((p) => p.userId === currentUser.id)) || null;
  const readyMatches = tapTap?.readyMatches || (tapTap?.readyMatch ? [tapTap.readyMatch] : []);
  const myReadyMatch =
    readyMatches.find((m) => m.players.some((p) => p.userId === currentUser.id)) || null;
  const myOpenTier = tiers.find((t) =>
    t.openMatch?.players.some((p) => p.userId === currentUser.id)
  );

  // Active selected tier (auto-follows user's joined waiting tier if active)
  const activeTier =
    tiers.find((t) => t.entryCoins === (myOpenTier?.entryCoins ?? selectedEntry)) || tiers[0];
  const openMatch = activeTier.openMatch;
  const isWaitingInOpen = Boolean(
    openMatch && openMatch.players.some((p) => p.userId === currentUser.id)
  );

  // If user isn't battling, also show live match of selected tier if spectating
  const displayLiveMatch = myLiveMatch || activeTier.liveMatch || null;
  const isInLiveMatch = Boolean(myLiveMatch);

  const lastCompleted = tapTap?.lastCompletedMatch || null;
  const recentMatches = tapTap?.recentMatches || [];

  const totalBalance =
    currentUser.depositBalance + currentUser.winningBalance + currentUser.earnedCoins;

  const handleJoin = async (entryCoins: number) => {
    if (busy) return;
    setBusy(true);
    await onJoinTapTap(entryCoins);
    setBusy(false);
  };

  const handleLeave = async () => {
    if (busy) return;
    setBusy(true);
    await onLeaveTapTap();
    setBusy(false);
  };

  const handleToggleReady = async (matchId: string, ready: boolean) => {
    if (busy) return;
    setBusy(true);
    await onReadyTapTap(matchId, ready);
    setBusy(false);
  };

  const handleStartMatch = async (matchId?: string, entryCoins?: number) => {
    if (busy || !onAdminStartTapTap) return;
    setBusy(true);
    await onAdminStartTapTap(matchId, entryCoins);
    setBusy(false);
  };

  const renderCompletedBanner = (match: TapTapMatch) => {
    const [p1, p2] = match.players;
    const iParticipated = match.players.some((p) => p.userId === currentUser.id);
    const iWon = !match.isTie && match.winnerUserId === currentUser.id;
    return (
      <div
        className={`rounded-3xl p-4 sm:p-5 border space-y-3 ${
          match.isTie
            ? 'bg-sky-500/15 border-sky-400/40'
            : iWon
            ? 'bg-emerald-500/15 border-emerald-400/50'
            : 'bg-[#131629] border-amber-400/35'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                {match.timeoutDraw
                  ? `5-Min Timeout Draw (₹${match.entryCoins}) — ₹${match.entryCoins} Refunded Each!`
                  : match.isTie
                  ? `Exact Tie (₹${match.entryCoins}) — ₹${match.entryCoins} Refunded Each!`
                  : iWon
                  ? `YOU WON! +₹${match.prizeCoins}.00 Credited!`
                  : `Winner (₹${match.entryCoins} → ₹${match.prizeCoins}): @${match.winnerUsername}`}
              </h3>
              <p className="text-xs text-slate-300">
                {match.timeoutDraw
                  ? 'Both players did not start tapping within 5 minutes — entry coins refunded automatically.'
                  : `${p1 ? `@${p1.username}: ${p1.taps} Likes` : ''}${p1 && p2 ? '  vs  ' : ''}${
                      p2 ? `@${p2.username}: ${p2.taps} Likes` : ''
                    }`}
              </p>
            </div>
          </div>

          {iParticipated && iWon && (
            <button
              type="button"
              onClick={onGoToWithdraw}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Withdraw ₹{match.prizeCoins}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const myReadyEntry = myReadyMatch?.players.find((p) => p.userId === currentUser.id) || null;
  const myReadyFlag = Boolean(myReadyEntry?.ready);
  const bothReadyInMyMatch = Boolean(
    myReadyMatch && myReadyMatch.players.length === 2 && myReadyMatch.players.every((p) => p.ready)
  );

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[42px] px-4 rounded-xl bg-[#131629] border border-white/10 text-sm font-semibold text-white flex items-center gap-2 hover:border-white/25"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-[#131629] border border-emerald-400/35 text-xs font-bold text-emerald-200 flex items-center gap-1.5">
            <InfinityIcon className="w-3.5 h-3.5 text-emerald-300" />
            <span>Unlimited Plays</span>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#131629] border border-rose-400/35 text-xs font-bold text-rose-200 flex items-center gap-1.5 tabular-nums">
            <Timer className="w-3.5 h-3.5 text-rose-400" />
            <span>60s Battle</span>
          </span>
          <button
            type="button"
            onClick={onRefreshTapTap}
            className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 hover:border-white/25"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Hero Banner */}
      {!isInLiveMatch && (
        <div className="bg-gradient-to-br from-[#231036] via-[#171235] to-[#0D1025] border border-rose-500/40 rounded-3xl p-5 space-y-3 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center shadow-md shadow-rose-950/60 shrink-0">
                <Heart className="w-6 h-6 text-white fill-white" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-white">
                  Tap-Tap Like 1v1 Duel
                </h2>
                <p className="text-xs text-rose-200">
                  Both Players Ready → Admin Start → Both Tap Starts 60s Timer · Voice Mic Built-in
                </p>
              </div>
            </div>

            <span className="px-3 py-1.5 rounded-xl bg-black/35 border border-amber-400/35 text-xs font-bold text-amber-300 flex items-center gap-1.5 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              <span>Bal: ₹{totalBalance.toFixed(2)}</span>
            </span>
          </div>

          {/* 4 Entry Tiers Selector Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {tiers.map((t) => {
              const selected = activeTier.entryCoins === t.entryCoins;
              const joinedCount = t.openMatch?.players.length ?? 0;
              const isTierLive = Boolean(t.liveMatch);
              const isTierReady = Boolean(t.readyMatch);
              const bothTierReady = Boolean(
                t.readyMatch &&
                  t.readyMatch.players.length === 2 &&
                  t.readyMatch.players.every((p) => p.ready)
              );
              return (
                <button
                  key={t.entryCoins}
                  type="button"
                  onClick={() => setSelectedEntry(t.entryCoins)}
                  className={`rounded-2xl p-3 border text-left transition-all ${
                    selected
                      ? 'bg-gradient-to-br from-rose-600/35 to-orange-500/25 border-amber-400 shadow-md'
                      : 'bg-black/30 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-black text-white tabular-nums">
                      ₹{t.entryCoins}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                        isTierLive
                          ? 'bg-rose-500/35 text-rose-200'
                          : bothTierReady
                          ? 'bg-emerald-500/30 text-emerald-200'
                          : isTierReady
                          ? 'bg-amber-400/30 text-amber-200'
                          : joinedCount === 1
                          ? 'bg-amber-400/30 text-amber-200'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {isTierLive
                        ? 'LIVE'
                        : bothTierReady
                        ? 'BOTH READY'
                        : isTierReady
                        ? '2/2 JOINED'
                        : `${joinedCount}/2`}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-emerald-300 mt-1 tabular-nums">
                    Win ₹{t.prizeCoins}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PERSISTENT 1v1 VOICE CHAT MIC BAR (Stays active continuously from 2/2 Ready -> Gate -> 60s Battle) */}
      {(myLiveMatch || myReadyMatch) &&
        (myLiveMatch || myReadyMatch)!.status !== 'completed' && (
          <TapTapVoiceMicBar
            key={(myLiveMatch || myReadyMatch)!.id}
            match={(myLiveMatch || myReadyMatch)!}
            currentUserId={currentUser.id}
            onSendSignal={onSendTapTapRtcSignal}
            onSubscribeRtc={onSubscribeTapTapRtc}
            onSendVoiceChunk={onSendTapTapVoiceChunk}
            onSubscribeVoice={onSubscribeTapTapVoice}
          />
        )}

      {/* LIVE 1v1 BATTLE / AWAITING BOTH TAPS ARENA */}
      {displayLiveMatch &&
        (displayLiveMatch.status === 'awaiting_taps' ||
          displayLiveMatch.status === 'countdown' ||
          displayLiveMatch.status === 'playing') && (
          <LiveTapPad
            match={displayLiveMatch}
            currentUserId={currentUser.id}
            serverOffsetMs={serverOffsetMs}
            isParticipant={Boolean(
              displayLiveMatch.players.some((p) => p.userId === currentUser.id)
            )}
            onSendTapDelta={onSendTapDelta}
            onRefreshTapTap={onRefreshTapTap}
          />
        )}

      {/* MAIN ADMIN SEPARATE START PANEL BY TIER (30, 50, 70, 100) */}
      {currentUser.isMainAdmin && !isInLiveMatch && (
        <div className="bg-emerald-500/12 border border-emerald-400/45 rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-300">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                Main Admin Control — Separate Start (₹30 / ₹50 / ₹70 / ₹100)
              </h3>
              <p className="text-xs text-emerald-200">
                Start unlocks ONLY after BOTH joined players click Ready!
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {tiers.map((t) => {
              const readyForTier = readyMatches.filter((m) => m.entryCoins === t.entryCoins);
              const firstReady = readyForTier[0] || null;
              const bothPlayersReady = Boolean(
                firstReady &&
                  firstReady.players.length === 2 &&
                  firstReady.players.every((p) => Boolean(p.ready))
              );
              const liveForTier = liveMatches.find((m) => m.entryCoins === t.entryCoins);
              const waitingCount = t.openMatch?.players.length ?? 0;

              return (
                <div
                  key={t.entryCoins}
                  className={`bg-[#0D0F20] rounded-2xl p-3 border flex items-center justify-between gap-2 ${
                    bothPlayersReady
                      ? 'border-emerald-400/55'
                      : firstReady
                      ? 'border-amber-400/50'
                      : liveForTier
                      ? 'border-rose-400/45'
                      : 'border-white/10'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white">
                      ₹{t.entryCoins} Entry → Win ₹{t.prizeCoins}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {firstReady
                        ? `@${firstReady.players[0]?.username} (${
                            firstReady.players[0]?.ready ? 'Ready✓' : 'Wait'
                          }) VS @${firstReady.players[1]?.username} (${
                            firstReady.players[1]?.ready ? 'Ready✓' : 'Wait'
                          })`
                        : liveForTier
                        ? liveForTier.status === 'awaiting_taps'
                          ? `Gate 5m: @${liveForTier.players[0]?.username} vs @${liveForTier.players[1]?.username}`
                          : `Live: @${liveForTier.players[0]?.username} vs @${liveForTier.players[1]?.username}`
                        : `Waiting Lobby: ${waitingCount}/2 Joined`}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy || !bothPlayersReady}
                    onClick={() =>
                      firstReady &&
                      bothPlayersReady &&
                      void handleStartMatch(firstReady.id, t.entryCoins)
                    }
                    className={`min-h-[38px] px-3 rounded-xl font-extrabold text-xs flex items-center gap-1 shrink-0 transition-all ${
                      bothPlayersReady
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 shadow-md'
                        : 'bg-white/6 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {liveForTier
                        ? liveForTier.status === 'awaiting_taps'
                          ? '5m Gate'
                          : 'LIVE'
                        : bothPlayersReady
                        ? `Start ₹${t.entryCoins}`
                        : firstReady
                        ? 'Need Ready'
                        : `Wait (${waitingCount}/2)`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PLAYER 2/2 JOINED READY GATE + VOICE MIC BAR */}
      {myReadyMatch && !isInLiveMatch && (
        <div className="bg-[#131629] border border-amber-400/45 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Timer className="w-4 h-4 text-amber-300 animate-spin" />
              <span>
                {bothReadyInMyMatch
                  ? `Both Ready (₹${myReadyMatch.entryCoins} → ₹${myReadyMatch.prizeCoins}) — Waiting Main Admin Start`
                  : `2/2 Joined (₹${myReadyMatch.entryCoins} → ₹${myReadyMatch.prizeCoins}) — Click Ready!`}
              </span>
            </h3>
            <span
              className={`px-2.5 py-1 rounded-full border text-xs font-bold ${
                bothReadyInMyMatch
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
              }`}
            >
              {bothReadyInMyMatch ? '2/2 READY ✓' : 'Waiting Both Ready'}
            </span>
          </div>

          <div className="grid grid-cols-11 items-center gap-2 bg-[#0D0F20] border border-white/10 rounded-2xl p-3">
            <div className="col-span-5 text-center space-y-1">
              <p className="text-xs font-bold text-white truncate">
                @{myReadyMatch.players[0]?.username}{' '}
                {myReadyMatch.players[0]?.userId === currentUser.id ? '(YOU)' : ''}
              </p>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  myReadyMatch.players[0]?.ready
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                    : 'bg-amber-400/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {myReadyMatch.players[0]?.ready ? 'READY ✓' : 'NOT READY'}
              </span>
            </div>
            <div className="col-span-1 text-center">
              <span className="text-xs font-black text-amber-300">VS</span>
            </div>
            <div className="col-span-5 text-center space-y-1">
              <p className="text-xs font-bold text-white truncate">
                @{myReadyMatch.players[1]?.username}{' '}
                {myReadyMatch.players[1]?.userId === currentUser.id ? '(YOU)' : ''}
              </p>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  myReadyMatch.players[1]?.ready
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                    : 'bg-amber-400/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {myReadyMatch.players[1]?.ready ? 'READY ✓' : 'NOT READY'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleReady(myReadyMatch.id, !myReadyFlag)}
            className={`w-full min-h-[48px] rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
              myReadyFlag
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200'
                : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 shadow-lg'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {myReadyFlag
                ? 'YOU ARE READY ✓ (Tap to Unready)'
                : 'CLICK I AM READY TO UNLOCK ADMIN START'}
            </span>
          </button>

          <p className="text-xs text-slate-300 text-center">
            Admin can start ₹{myReadyMatch.entryCoins} Duel only when BOTH players click Ready.
            Battle runs 60s once both players start tapping!
          </p>
        </div>
      )}

      {/* Last Completed Result Card */}
      {lastCompleted && !isInLiveMatch && renderCompletedBanner(lastCompleted)}

      {/* Selected Tier Open 2-Player Lobby Card */}
      {openMatch && !isInLiveMatch && !myReadyMatch && (
        <div className="bg-[#131629] border border-white/12 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-rose-400" />
                <span>
                  ₹{activeTier.entryCoins} 1v1 Tap-Tap Lobby (Win ₹{activeTier.prizeCoins})
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                2 players join (₹{activeTier.entryCoins} each → Winner gets ₹{activeTier.prizeCoins}
                ) · Both Ready + Both Tap 60s · Voice Mic
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold tabular-nums">
              {openMatch.players.length} / 2 Joined
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[1, 2].map((slot) => {
              const p = openMatch.players.find((pl) => pl.slotNumber === slot);
              return (
                <div
                  key={slot}
                  className={`rounded-2xl p-3.5 border ${
                    p
                      ? 'bg-emerald-500/10 border-emerald-400/35'
                      : 'bg-[#0D0F20] border-dashed border-white/15'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase text-slate-400">Player #{slot}</p>
                  {p ? (
                    <p className="text-sm font-bold text-white truncate mt-0.5 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        @{p.username} {p.userId === currentUser.id ? '(You)' : ''}
                      </span>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 mt-1">Waiting for player...</p>
                  )}
                </div>
              );
            })}
          </div>

          {isWaitingInOpen ? (
            <div className="space-y-2.5">
              <div className="bg-amber-500/15 border border-amber-400/35 rounded-2xl px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
                <Timer className="w-4 h-4 text-amber-300 animate-spin shrink-0" />
                <span>
                  You joined ₹{activeTier.entryCoins} Slot #1. Once a 2nd player joins, both players
                  click Ready (Voice Mic unlocks!) and Main Admin starts your 60s Battle!
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleLeave}
                className="w-full min-h-[44px] rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                <span>
                  {busy
                    ? 'Refunding...'
                    : `Leave Lobby & Refund ₹${activeTier.entryCoins} Coins`}
                </span>
              </button>
            </div>
          ) : myOpenTier ? (
            <div className="bg-amber-500/15 border border-amber-400/35 rounded-2xl px-4 py-3 text-xs text-amber-200">
              You are already waiting in the ₹{myOpenTier.entryCoins} lobby. Leave it first or wait
              for your opponent!
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleJoin(activeTier.entryCoins)}
              className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-orange-500 hover:brightness-110 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-50"
            >
              <Heart className="w-4 h-4 fill-white" />
              <span>
                {busy
                  ? 'Joining Match...'
                  : openMatch.players.length === 1
                  ? `Challenge @${openMatch.players[0].username} · Pay ₹${activeTier.entryCoins} → Win ₹${activeTier.prizeCoins}`
                  : `Join ₹${activeTier.entryCoins} Tap-Tap Duel · Win ₹${activeTier.prizeCoins}`}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Recent Winners */}
      {!isInLiveMatch && recentMatches.length > 0 && (
        <div className="bg-[#131629] border border-white/10 rounded-3xl p-4 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Trophy className="w-4 h-4" />
            <span>Recent Tap-Tap Duel Results</span>
          </h4>
          <div className="space-y-1.5">
            {recentMatches.slice(0, 6).map((m) => (
              <div
                key={m.id}
                className="bg-[#0D0F20] border border-white/8 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-bold text-white">
                  {m.timeoutDraw
                    ? `₹${m.entryCoins} 5m Timeout Draw (Refunded)`
                    : m.isTie
                    ? `₹${m.entryCoins} Tie (Refunded)`
                    : `@${m.winnerUsername} won ₹${m.prizeCoins} (Entry ₹${m.entryCoins})`}
                </span>
                <span className="text-slate-400">
                  {m.players.map((p) => `@${p.username}: ${p.taps}`).join(' vs ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
