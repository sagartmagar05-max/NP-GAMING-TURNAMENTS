import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneIncoming, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import type { MessengerCallSession } from '../types';
import { ResilientImage } from './ResilientImage';

export interface CallRtcPacket {
  callId: string;
  fromUserId: string;
  signalType: 'offer' | 'answer' | 'ice';
  data: unknown;
}

export interface CallVoicePacket {
  callId: string;
  fromUserId: string;
  sampleRate: number;
  pcmB64: string;
}

interface VoiceCallModalProps {
  call: MessengerCallSession | null;
  currentUserId: string;
  onAccept: (call: MessengerCallSession) => void;
  onDecline: (call: MessengerCallSession) => void;
  onEnd: (call: MessengerCallSession) => void;
  onSendRtc: (
    callId: string,
    toUserId: string,
    signalType: 'offer' | 'answer' | 'ice',
    data: unknown
  ) => void;
  onSendVoiceChunk: (callId: string, toUserId: string, sampleRate: number, pcmB64: string) => void;
  onSubscribeCallRtc: (listener: (pkt: CallRtcPacket) => void) => () => void;
  onSubscribeCallVoice: (listener: (pkt: CallVoicePacket) => void) => () => void;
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

export const VoiceCallModal: React.FC<VoiceCallModalProps> = ({
  call,
  currentUserId,
  onAccept,
  onDecline,
  onEnd,
  onSendRtc,
  onSendVoiceChunk,
  onSubscribeCallRtc,
  onSubscribeCallVoice,
}) => {
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [peerSpeaking, setPeerSpeaking] = useState(false);
  const [micState, setMicState] = useState<'initializing' | 'ready' | 'listen_only'>('initializing');
  const [retryMicNonce, setRetryMicNonce] = useState(0);

  const micMutedRef = useRef(false);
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
  const pendingSamplesRef = useRef<number[]>([]);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingAnswerRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const peerSpeakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    micMutedRef.current = micMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !micMuted;
      });
    }
  }, [micMuted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerGainRef.current && playbackCtxRef.current) {
      speakerGainRef.current.gain.setValueAtTime(
        speakerMuted ? 0 : 1.25,
        playbackCtxRef.current.currentTime
      );
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = speakerMuted;
    }
  }, [speakerMuted]);

  const ensurePlaybackCtx = useCallback(() => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!playbackCtxRef.current) {
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = speakerMutedRef.current ? 0 : 1.25;
      gain.connect(ctx.destination);
      playbackCtxRef.current = ctx;
      speakerGainRef.current = gain;
    }
    if (playbackCtxRef.current.state === 'suspended') {
      void playbackCtxRef.current.resume().catch(() => {});
    }
    return playbackCtxRef.current;
  }, []);

  const cleanupCallAudio = useCallback(() => {
    rtcConnectedRef.current = false;
    if (peerSpeakTimerRef.current) clearTimeout(peerSpeakTimerRef.current);
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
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
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingSamplesRef.current = [];
    pendingOfferRef.current = null;
    pendingAnswerRef.current = null;
    pendingIceRef.current = [];
  }, []);

  // Gentle synthesized ringtone while call is ringing
  useEffect(() => {
    if (!call || call.state !== 'ringing') return;
    const playRingTone = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.16);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
        setTimeout(() => {
          void ctx.close().catch(() => {});
        }, 600);
      } catch {
        // Ignore autoplay block on ringtone
      }
    };
    playRingTone();
    const timer = setInterval(playRingTone, 1900);
    return () => clearInterval(timer);
  }, [call?.callId, call?.state]);

  // Call duration timer
  useEffect(() => {
    if (!call || call.state !== 'connected') {
      setElapsedSec(0);
      return;
    }
    const startMs = call.startedAtMs || Date.now();
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [call?.callId, call?.state, call?.startedAtMs]);

  const flushBufferedIce = useCallback(async (pc: RTCPeerConnection) => {
    for (const candidate of pendingIceRef.current.splice(0)) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    }
  }, []);

  // Start capturing microphone + WebRTC/PCM relay when call becomes connected
  useEffect(() => {
    if (!call || call.state !== 'connected') {
      cleanupCallAudio();
      setMicState('initializing');
      return;
    }

    let cancelled = false;
    setMicMuted(false);
    setSpeakerMuted(false);
    setMicState('initializing');

    const startAudio = async () => {
      ensurePlaybackCtx();

      let stream: MediaStream | null = null;
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } catch {
          try {
            // Relax audio constraints for older Android / iOS / WebView devices
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch {
            stream = null;
          }
        }
      }

      if (cancelled) {
        if (stream) stream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = stream;
      setMicState(stream ? 'ready' : 'listen_only');

      // WebRTC PeerConnection — always initialized even in listen-only fallback
      if (typeof RTCPeerConnection !== 'undefined') {
        try {
          const pc = new RTCPeerConnection({
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' },
            ],
          });

          if (stream) {
            stream.getTracks().forEach((track) => pc.addTrack(track, stream!));
          } else {
            try {
              pc.addTransceiver('audio', { direction: 'recvonly' });
            } catch {
              // ignore transceiver restriction
            }
          }

          pc.onicecandidate = (evt) => {
            if (evt.candidate) {
              onSendRtc(call.callId, call.peerUserId, 'ice', evt.candidate.toJSON());
            }
          };

          pc.ontrack = (evt) => {
            const [remoteStream] = evt.streams;
            if (remoteAudioRef.current) {
              remoteAudioRef.current.srcObject = remoteStream || new MediaStream([evt.track]);
              remoteAudioRef.current.muted = speakerMutedRef.current;
              void remoteAudioRef.current.play().catch(() => {});
            }
            rtcConnectedRef.current = true;
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
              rtcConnectedRef.current = true;
            } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
              rtcConnectedRef.current = false;
            }
          };

          pcRef.current = pc;

          // Flush any early offer/answer/ICE that arrived while getUserMedia was running
          if (pendingOfferRef.current) {
            const earlyOffer = pendingOfferRef.current;
            pendingOfferRef.current = null;
            await pc.setRemoteDescription(new RTCSessionDescription(earlyOffer));
            await flushBufferedIce(pc);
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            onSendRtc(call.callId, call.peerUserId, 'answer', pc.localDescription);
          } else if (call.direction === 'outgoing') {
            const offer = await pc.createOffer({ offerToReceiveAudio: true });
            await pc.setLocalDescription(offer);
            onSendRtc(call.callId, call.peerUserId, 'offer', pc.localDescription);
            if (pendingAnswerRef.current && pc.signalingState === 'have-local-offer') {
              const earlyAns = pendingAnswerRef.current;
              pendingAnswerRef.current = null;
              await pc.setRemoteDescription(new RTCSessionDescription(earlyAns));
              await flushBufferedIce(pc);
            }
          }
        } catch {
          // PCM relay fallback stays active
        }
      }

      // PCM WebSocket Fallback Capture (works seamlessly if STUN/TURN P2P is blocked)
      if (stream) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const capCtx = new AudioCtx();
            if (capCtx.state === 'suspended') {
              void capCtx.resume().catch(() => {});
            }
            captureCtxRef.current = capCtx;
            const src = capCtx.createMediaStreamSource(stream);
            const proc = capCtx.createScriptProcessor(2048, 1, 1);
            processorRef.current = proc;
            const sink = capCtx.createGain();
            sink.gain.value = 0;

            proc.onaudioprocess = (ev) => {
              if (cancelled || micMutedRef.current || rtcConnectedRef.current) return;
              const input = ev.inputBuffer.getChannelData(0);
              const pcm16 = downsampleToInt16(input, capCtx.sampleRate, TARGET_VOICE_RATE);
              for (let i = 0; i < pcm16.length; i += 1) {
                pendingSamplesRef.current.push(pcm16[i]);
              }
              if (pendingSamplesRef.current.length >= 1600) {
                const batch = new Int16Array(pendingSamplesRef.current.splice(0, 1600));
                onSendVoiceChunk(
                  call.callId,
                  call.peerUserId,
                  TARGET_VOICE_RATE,
                  encodeInt16ToBase64(batch)
                );
              }
            };
            src.connect(proc);
            proc.connect(sink);
            sink.connect(capCtx.destination);
          }
        } catch {
          // Ignore PCM capture failure when WebRTC track is present
        }
      }
    };

    void startAudio();

    return () => {
      cancelled = true;
      cleanupCallAudio();
    };
  }, [
    call?.callId,
    call?.state,
    call?.direction,
    call?.peerUserId,
    retryMicNonce,
    ensurePlaybackCtx,
    cleanupCallAudio,
    flushBufferedIce,
    onSendRtc,
    onSendVoiceChunk,
  ]);

  // WebRTC signaling listener (buffers packets arriving before pcRef initializes)
  useEffect(() => {
    if (!call || call.state !== 'connected') return;
    return onSubscribeCallRtc((pkt) => {
      if (pkt.callId !== call.callId || pkt.fromUserId === currentUserId) return;
      const pc = pcRef.current;

      if (!pc) {
        if (pkt.signalType === 'offer' && pkt.data) {
          pendingOfferRef.current = pkt.data as RTCSessionDescriptionInit;
        } else if (pkt.signalType === 'answer' && pkt.data) {
          pendingAnswerRef.current = pkt.data as RTCSessionDescriptionInit;
        } else if (pkt.signalType === 'ice' && pkt.data) {
          pendingIceRef.current.push(pkt.data as RTCIceCandidateInit);
        }
        return;
      }

      void (async () => {
        try {
          if (pkt.signalType === 'offer' && pkt.data) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(pkt.data as RTCSessionDescriptionInit)
            );
            await flushBufferedIce(pc);
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            onSendRtc(call.callId, call.peerUserId, 'answer', pc.localDescription);
          } else if (pkt.signalType === 'answer' && pkt.data) {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(
                new RTCSessionDescription(pkt.data as RTCSessionDescriptionInit)
              );
              await flushBufferedIce(pc);
            }
          } else if (pkt.signalType === 'ice' && pkt.data) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(pkt.data as RTCIceCandidateInit)).catch(() => {});
            } else {
              pendingIceRef.current.push(pkt.data as RTCIceCandidateInit);
            }
          }
        } catch {
          // ignore transient RTC state race
        }
      })();
    });
  }, [
    call?.callId,
    call?.state,
    call?.peerUserId,
    currentUserId,
    flushBufferedIce,
    onSendRtc,
    onSubscribeCallRtc,
  ]);

  // PCM audio playback listener
  useEffect(() => {
    if (!call || call.state !== 'connected') return;
    return onSubscribeCallVoice((pkt) => {
      if (pkt.callId !== call.callId || pkt.fromUserId === currentUserId) return;
      if (rtcConnectedRef.current) return;
      try {
        const samples = decodeBase64ToFloat32(pkt.pcmB64);
        if (samples.length === 0) return;

        let sumSq = 0;
        for (let i = 0; i < samples.length; i += 4) {
          sumSq += samples[i] * samples[i];
        }
        const rms = Math.sqrt(sumSq / Math.max(1, Math.ceil(samples.length / 4)));
        if (rms > 0.008) {
          setPeerSpeaking(true);
          if (peerSpeakTimerRef.current) clearTimeout(peerSpeakTimerRef.current);
          peerSpeakTimerRef.current = setTimeout(() => setPeerSpeaking(false), 450);
        }

        const ctx = ensurePlaybackCtx();
        if (!ctx || !speakerGainRef.current || ctx.state === 'suspended') return;
        const audioBuf = ctx.createBuffer(1, samples.length, pkt.sampleRate || TARGET_VOICE_RATE);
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
        // ignore audio decode error
      }
    });
  }, [call?.callId, call?.state, currentUserId, ensurePlaybackCtx, onSubscribeCallVoice]);

  if (!call) return null;

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const formattedTime = `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div className="w-full max-w-sm bg-[#12152A] border border-indigo-400/35 rounded-3xl p-6 text-center space-y-5 shadow-2xl">
        <div className="relative w-24 h-24 mx-auto">
          <div
            className={`w-24 h-24 rounded-full overflow-hidden border-2 ${
              peerSpeaking
                ? 'border-emerald-400 shadow-lg shadow-emerald-500/30'
                : call.state === 'ringing'
                ? 'border-amber-400 animate-pulse'
                : 'border-indigo-400/60'
            }`}
          >
            <ResilientImage
              src={call.peerAvatarUrl || APP_ASSETS.logo}
              alt={call.peerUsername}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            {call.state === 'ringing'
              ? call.direction === 'incoming'
                ? 'Incoming Voice Call'
                : 'Calling Player...'
              : peerSpeaking
              ? 'Connected · Speaking Live'
              : 'Connected · Two-Way Voice Call'}
          </p>
          <h3 className="text-xl font-extrabold text-white">{call.peerUsername}</h3>
          <p className="text-sm font-mono font-bold text-amber-300 tabular-nums">
            {call.state === 'connected' ? formattedTime : 'Ringing...'}
          </p>
          {call.state === 'connected' && micState === 'listen_only' && (
            <div className="pt-1.5 flex flex-col items-center gap-1.5">
              <p className="text-[11px] text-amber-200/90">
                Speaker connected (mic permission needed to talk back)
              </p>
              <button
                type="button"
                onClick={() => setRetryMicNonce((n) => n + 1)}
                className="px-3 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-bold text-amber-200"
              >
                Enable Microphone
              </button>
            </div>
          )}
        </div>

        {call.state === 'ringing' && call.direction === 'incoming' ? (
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => onDecline(call)}
              className="min-h-[50px] rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <PhoneOff className="w-4 h-4" />
              <span>Decline</span>
            </button>
            <button
              type="button"
              onClick={() => {
                ensurePlaybackCtx();
                onAccept(call);
              }}
              className="min-h-[50px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              <PhoneIncoming className="w-4 h-4" />
              <span>Answer</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3 pt-2">
            {call.state === 'connected' && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    ensurePlaybackCtx();
                    setMicMuted((m) => !m);
                  }}
                  className={`min-h-[46px] rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 ${
                    micMuted
                      ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                      : 'bg-white/8 border-white/15 text-white'
                  }`}
                >
                  {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                  <span>{micMuted ? 'Mic Muted' : 'Mic On'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    ensurePlaybackCtx();
                    setSpeakerMuted((s) => !s);
                  }}
                  className={`min-h-[46px] rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 ${
                    speakerMuted
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                      : 'bg-white/8 border-white/15 text-white'
                  }`}
                >
                  {speakerMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-sky-400" />
                  )}
                  <span>{speakerMuted ? 'Speaker Off' : 'Speaker On'}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => onEnd(call)}
              className="w-full min-h-[50px] rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <PhoneOff className="w-4 h-4" />
              <span>{call.state === 'ringing' ? 'Cancel Call' : 'End Call'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
