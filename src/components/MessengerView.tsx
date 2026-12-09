import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Coins,
  CornerUpLeft,
  Lock,
  MessageCircle,
  Mic,
  Pause,
  Phone,
  PhoneCall,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldBan,
  Trash2,
  X,
} from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import type { DirectMessageItem, MessengerContact, UserProfile } from '../types';
import { ResilientImage } from './ResilientImage';

interface MessengerViewProps {
  currentUser: UserProfile;
  contacts: MessengerContact[];
  selectedPeerId: string | null;
  messages: DirectMessageItem[];
  loadingMessages: boolean;
  typingUserIds: Record<string, boolean>;
  notifPermission?: 'default' | 'granted' | 'denied' | 'unsupported';
  onRequestNotifPermission?: () => void;
  onSelectPeer: (peerId: string | null) => void;
  onRefreshDirectory: () => void;
  onSendMessage: (
    toUserId: string,
    text: string,
    replyTo?: DirectMessageItem | null,
    voicePayload?: { audioDataUrl: string; audioDurationSec: number }
  ) => Promise<boolean>;
  onDeleteMessage: (messageId: string, scope: 'me' | 'everyone') => Promise<boolean>;
  onTyping: (toUserId: string) => void;
  onStartVoiceCall: (contact: MessengerContact) => void;
  onOpenTransferCoins: (contact: MessengerContact) => void;
}

const CHAT_BG_VIDEO_SRC = '/assets/aistudio/messenger_chat_bg_muted.mp4';
const PLAYERS_BG_VIDEO_SRC = '/assets/aistudio/messenger_players_bg_muted.mp4';

const formatDurationSec = (sec: number): string => {
  const clean = Math.max(0, Math.round(sec));
  const m = Math.floor(clean / 60);
  const s = clean % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

interface VoiceNotePlayerProps {
  src: string;
  durationSec?: number;
  isMine: boolean;
}

const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({ src, durationSec = 1, isMine }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(Math.max(1, durationSec));

  useEffect(() => {
    setTotalSec(Math.max(1, durationSec));
  }, [durationSec]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      void audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  const pct = totalSec > 0 ? Math.min(100, (currentSec / totalSec) * 100) : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[205px] sm:min-w-[240px] py-0.5">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setTotalSec(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentSec(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentSec(0);
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          isMine
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-[#6D5DF6]/30 hover:bg-[#6D5DF6]/45 text-indigo-100'
        }`}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 translate-x-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          className="relative h-2 rounded-full bg-black/30 overflow-hidden cursor-pointer"
          onClick={(e) => {
            const audio = audioRef.current;
            if (!audio || totalSec <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            audio.currentTime = ratio * totalSec;
            setCurrentSec(audio.currentTime);
          }}
        >
          <div
            style={{ width: `${pct}%` }}
            className={`h-full rounded-full transition-[width] duration-100 ${
              isMine ? 'bg-white' : 'bg-[#8375FF]'
            }`}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums opacity-85">
          <span>{playing ? formatDurationSec(currentSec) : 'Voice Message'}</span>
          <span>{formatDurationSec(totalSec)}</span>
        </div>
      </div>
    </div>
  );
};

export const MessengerView: React.FC<MessengerViewProps> = ({
  currentUser,
  contacts,
  selectedPeerId,
  messages,
  loadingMessages,
  typingUserIds,
  notifPermission = 'default',
  onRequestNotifPermission,
  onSelectPeer,
  onRefreshDirectory,
  onSendMessage,
  onDeleteMessage,
  onTyping,
  onStartVoiceCall,
  onOpenTransferCoins,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'online'>('all');
  const [draftText, setDraftText] = useState('');
  const [replyingTo, setReplyingTo] = useState<DirectMessageItem | null>(null);
  const [deleteMenuMsgId, setDeleteMenuMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);

  // Voice message recording state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartMsRef = useRef<number>(0);
  const recordingActionRef = useRef<'send' | 'cancel' | null>(null);
  const recordingTargetPeerRef = useRef<string | null>(null);
  const recordingReplyRef = useRef<DirectMessageItem | null>(null);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedPeerId) || null,
    [contacts, selectedPeerId]
  );

  const onlineCount = useMemo(() => contacts.filter((c) => c.isOnline).length, [contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filterMode === 'online' && !c.isOnline) return false;
      if (!q) return true;
      return (
        c.username.toLowerCase().includes(q) ||
        c.firstName.toLowerCase().includes(q) ||
        c.lastName.toLowerCase().includes(q) ||
        (c.fullName || '').toLowerCase().includes(q) ||
        c.ign.toLowerCase().includes(q)
      );
    });
  }, [contacts, filterMode, searchQuery]);

  const stopStreamTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    setReplyingTo(null);
    setDeleteMenuMsgId(null);
    setVoiceError(null);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      recordingActionRef.current = 'cancel';
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopStreamTracks();
      }
      setIsRecordingVoice(false);
    }
  }, [selectedPeerId]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        recordingActionRef.current = 'cancel';
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopStreamTracks();
    };
  }, []);

  useEffect(() => {
    if (!isRecordingVoice) {
      setRecordingSec(0);
      return;
    }
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordingStartMsRef.current) / 1000);
      setRecordingSec(elapsed);
      if (elapsed >= 60 && mediaRecorderRef.current?.state === 'recording') {
        recordingActionRef.current = 'send';
        mediaRecorderRef.current.stop();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [isRecordingVoice]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedPeerId]);

  // Strict Admin Exclusion: Admins never appear in Messenger and cannot message, call, or receive Messenger alerts
  if (currentUser.isAdmin) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <div className="bg-[#131629] border border-amber-400/30 rounded-3xl p-7 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center mx-auto">
            <ShieldBan className="w-8 h-8 text-amber-300" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Admins Excluded from NP Messenger</h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              एडमिन नामहरू NP Messenger मा देखा पर्दैनन्। एडमिन एकाउन्टबाट म्यासेज, रिप्लाई, कल वा मेसेन्जर नोटिफिकेसन पठाउन र पाउन मिल्दैन।
            </p>
            <p className="text-[11px] text-slate-400">
              Only regular (non-admin) players can appear in NP Messenger, message/reply to each other, send private voice messages, make live voice calls, and receive message notifications.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContact || !draftText.trim()) return;
    const textToSend = draftText.trim();
    const replySnapshot = replyingTo;
    setDraftText('');
    setReplyingTo(null);
    setDeleteMenuMsgId(null);
    inputRef.current?.focus();
    await onSendMessage(selectedContact.id, textToSend, replySnapshot);
  };

  const handleStartVoiceRecord = async () => {
    if (!selectedContact || isRecordingVoice || sendingVoice) return;
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Voice recording is not supported on this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordingStartMsRef.current = Date.now();
      recordingActionRef.current = null;
      recordingTargetPeerRef.current = selectedContact.id;
      recordingReplyRef.current = replyingTo;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const action = recordingActionRef.current;
        const targetPeerId = recordingTargetPeerRef.current;
        const replySnap = recordingReplyRef.current;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartMsRef.current) / 1000)
        );
        const chunks = [...audioChunksRef.current];
        const finalType = recorder.mimeType || 'audio/webm';
        stopStreamTracks();
        mediaRecorderRef.current = null;
        setIsRecordingVoice(false);

        if (action !== 'send' || !targetPeerId || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: finalType });
        if (blob.size < 256) {
          setVoiceError('Voice message was too short. Please try again.');
          return;
        }
        if (blob.size > 3_400_000) {
          setVoiceError('Voice message exceeds size limit (max 60s).');
          return;
        }

        setSendingVoice(true);
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (dataUrl) {
            setReplyingTo(null);
            void onSendMessage(targetPeerId, '', replySnap, {
              audioDataUrl: dataUrl,
              audioDurationSec: durationSec,
            }).finally(() => setSendingVoice(false));
          } else {
            setSendingVoice(false);
          }
        };
        reader.onerror = () => {
          setVoiceError('Could not process voice audio.');
          setSendingVoice(false);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      setIsRecordingVoice(true);
    } catch {
      stopStreamTracks();
      setVoiceError('Allow microphone permission to send voice messages.');
    }
  };

  const handleCancelVoiceRecord = () => {
    if (!mediaRecorderRef.current) {
      stopStreamTracks();
      setIsRecordingVoice(false);
      return;
    }
    recordingActionRef.current = 'cancel';
    try {
      mediaRecorderRef.current.stop();
    } catch {
      stopStreamTracks();
      setIsRecordingVoice(false);
    }
  };

  const handleSendVoiceRecord = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
    recordingActionRef.current = 'send';
    try {
      mediaRecorderRef.current.stop();
    } catch {
      stopStreamTracks();
      setIsRecordingVoice(false);
    }
  };

  const handleConfirmDelete = async (msgId: string, scope: 'me' | 'everyone') => {
    setDeletingMsgId(msgId);
    setDeleteMenuMsgId(null);
    await onDeleteMessage(msgId, scope);
    setDeletingMsgId(null);
  };

  const getSenderLabel = (fromUserId: string) => {
    if (fromUserId === currentUser.id) return 'You';
    if (selectedContact) {
      return (
        selectedContact.fullName ||
        `${selectedContact.firstName || ''} ${selectedContact.lastName || ''}`.trim() ||
        `@${selectedContact.username}`
      );
    }
    return 'Player';
  };

  const myDisplayName =
    `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.username;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-[#8375FF]" />
            <span>NP Messenger &amp; Live Call</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            २-जना निजी च्याट (Admins excluded · {contacts.length} players ·{' '}
            <span className="text-emerald-300 font-semibold">{onlineCount} online</span>)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs">
            <span className="text-slate-200 font-semibold">{myDisplayName}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-slate-300">@{currentUser.username}</span>
          </div>

          {onRequestNotifPermission && notifPermission === 'granted' && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-semibold flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sound &amp; Alerts On</span>
            </div>
          )}

          {onRequestNotifPermission && notifPermission === 'denied' && (
            <div className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5">
              <BellOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Browser Blocked</span>
            </div>
          )}

          <button
            type="button"
            onClick={onRefreshDirectory}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#131629] hover:bg-[#1B1F3B] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Non-Admin Message Notification Request Banner */}
      {onRequestNotifPermission && notifPermission === 'default' && (
        <div className="bg-[#131629] border border-indigo-400/35 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#6D5DF6]/20 border border-[#6D5DF6]/40 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-[#8375FF]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-white">
                Turn On Message Sound &amp; Notifications
              </p>
              <p className="text-[11px] text-slate-300">
                तपाईंलाई कसैले म्यासेज पठाउँदा मात्र नोटिफिकेसन र साउन्ड बज्ने बनाउन अनुमति दिनुहोस्।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestNotifPermission}
            className="min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Allow Notifications</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Contact List Sidebar (All Players & Online Now + Looping Muted Background Video) */}
        <section
          className={`relative lg:col-span-5 bg-[#090B17] border border-white/10 rounded-3xl overflow-hidden flex flex-col max-h-[640px] ${
            selectedContact ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Second Muted Video Loop Behind All Players / Online Now */}
          <video
            src={PLAYERS_BG_VIDEO_SRC}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090B18]/78 via-[#0B0D1D]/72 to-[#090B18]/88"
          />

          <div className="relative z-10 p-3.5 border-b border-white/10 bg-[#0A0C1B]/55 backdrop-blur-sm space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search player name, @username or IGN..."
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0D0F20]/85 border border-white/12 text-xs sm:text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`min-h-[38px] rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-[#6D5DF6]/35 border-[#6D5DF6] text-white'
                    : 'bg-[#0D0F20]/75 border-white/12 text-slate-300 hover:text-white'
                }`}
              >
                All Players ({contacts.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('online')}
                className={`min-h-[38px] rounded-xl text-xs font-bold border transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  filterMode === 'online'
                    ? 'bg-emerald-500/25 border-emerald-400/65 text-emerald-100'
                    : 'bg-[#0D0F20]/75 border-white/12 text-slate-300 hover:text-white'
                }`}
              >
                <span>Online Now ({onlineCount})</span>
              </button>
            </div>
          </div>

          <div className="relative z-10 flex-1 overflow-y-auto divide-y divide-white/8">
            {filteredContacts.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-200">
                  {contacts.length === 0
                    ? 'अहिले सम्म अरू कुनै खेलाडी लगइन/दर्ता भएका छैनन्।'
                    : filterMode === 'online'
                    ? 'No other players online right now.'
                    : 'No players matched your search.'}
                </p>
                {contacts.length === 0 && (
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    अरू खेलाडीहरूले एकाउन्ट बनाउने वा लगइन गर्ने बित्तिकै यहाँ नाम देखा पर्छ (एडमिन बाहेक)।
                  </p>
                )}
              </div>
            ) : (
              filteredContacts.map((c) => {
                const isSelected = c.id === selectedPeerId;
                const displayName =
                  c.fullName || `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.username;
                return (
                  <div
                    key={c.id}
                    className={`p-3.5 flex items-center justify-between gap-2.5 transition-colors ${
                      isSelected ? 'bg-[#1D2142]/75 backdrop-blur-sm' : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectPeer(c.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <div className="relative w-11 h-11 rounded-full overflow-hidden border border-white/20 shrink-0 bg-[#0D0F20]">
                        <ResilientImage
                          src={c.avatarUrl || APP_ASSETS.logo}
                          alt={displayName}
                          className="w-full h-full object-cover"
                        />
                        <span
                          aria-label={c.isOnline ? 'Online' : 'Offline'}
                          className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#0D0F20] ${
                            c.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-white truncate">{displayName}</p>
                          {c.unreadCount > 0 && (
                            <span className="ml-auto px-1.5 py-0.5 rounded-full bg-[#6D5DF6] text-white text-[10px] font-extrabold tabular-nums shrink-0">
                              {c.unreadCount}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-indigo-200/90 truncate">
                          @{c.username}
                          {c.ign ? ` · FF: ${c.ign}` : ''}
                          {' · '}
                          <span className={c.isOnline ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                            {c.isOnline ? 'Online' : 'Offline'}
                          </span>
                        </p>
                        {typingUserIds[c.id] ? (
                          <p className="text-[11px] text-emerald-300 font-semibold truncate mt-0.5">
                            Typing...
                          </p>
                        ) : c.lastMessage ? (
                          <p className="text-[11px] text-slate-300/90 truncate mt-0.5">
                            {c.lastMessage.fromUserId === currentUser.id ? 'You: ' : ''}
                            {c.lastMessage.text}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectPeer(c.id)}
                        title={`Message ${displayName}`}
                        aria-label={`Message ${displayName}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-[#6D5DF6]/30 hover:bg-[#6D5DF6]/45 border border-[#6D5DF6]/50 text-indigo-100 flex items-center justify-center transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartVoiceCall(c)}
                        title={`Call ${displayName}`}
                        aria-label={`Call ${displayName}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/40 text-emerald-200 flex items-center justify-center transition-colors"
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTransferCoins(c)}
                        title={`Send Coins to ${displayName}`}
                        aria-label={`Send Coins to ${displayName}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 flex items-center justify-center transition-colors"
                      >
                        <Coins className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Active Chat Thread (Continuous Muted Looping Background Video behind Messages) */}
        <section
          className={`relative lg:col-span-7 bg-[#090B17] border border-white/10 rounded-3xl overflow-hidden flex flex-col max-h-[640px] min-h-[500px] ${
            !selectedContact ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* First Muted Video Loop Inside Messaging Area */}
          <video
            src={CHAT_BG_VIDEO_SRC}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-60"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090B19]/70 via-[#0B0D1D]/52 to-[#090B19]/78"
          />

          {selectedContact ? (
            <>
              {/* Chat Header */}
              <div className="relative z-10 px-4 py-3 bg-[#0D0F20]/80 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectPeer(null)}
                    aria-label="Back to contacts"
                    className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="relative w-10 h-10 rounded-full overflow-hidden border border-white/20 shrink-0">
                    <ResilientImage
                      src={selectedContact.avatarUrl || APP_ASSETS.logo}
                      alt={selectedContact.username}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                      <span>
                        {selectedContact.fullName ||
                          `${selectedContact.firstName || ''} ${selectedContact.lastName || ''}`.trim() ||
                          selectedContact.username}
                      </span>
                      <span className="text-xs font-normal text-indigo-300">
                        (@{selectedContact.username})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-300 truncate flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-300 shrink-0" />
                      <span>
                        {typingUserIds[selectedContact.id]
                          ? 'Typing a message...'
                          : selectedContact.isOnline
                          ? 'Private 2-person chat · Online (✓✓)'
                          : 'Private 2-person chat · Offline (✓)'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenTransferCoins(selectedContact)}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Send Coins</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartVoiceCall(selectedContact)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow whitespace-nowrap"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </button>
                </div>
              </div>

              {/* Message List */}
              <div className="relative z-10 flex-1 overflow-y-auto p-4 space-y-2.5">
                {loadingMessages && messages.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-200">
                    Loading conversation...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-16 text-center space-y-2 max-w-sm mx-auto bg-[#0B0D1D]/70 backdrop-blur-md border border-white/10 rounded-2xl p-5">
                    <Lock className="w-7 h-7 text-emerald-300 mx-auto" />
                    <p className="text-sm font-semibold text-white">
                      Private Chat with @{selectedContact.username}
                    </p>
                    <p className="text-xs text-slate-200/90 leading-relaxed">
                      Only you and this player can view or listen to messages and voice notes sent here. Everything stays saved until you delete it.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.fromUserId === currentUser.id;
                    const isMenuOpen = deleteMenuMsgId === m.id;
                    const isDeleting = deletingMsgId === m.id;

                    if (m.kind === 'call' || m.kind === 'transfer') {
                      return (
                        <div key={m.id} className="flex justify-center my-1.5">
                          <div
                            className={`px-3.5 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-md ${
                              m.kind === 'transfer'
                                ? 'bg-amber-950/75 border-amber-400/40 text-amber-100'
                                : 'bg-[#0D0F20]/80 border-white/15 text-slate-200'
                            }`}
                          >
                            {m.kind === 'transfer' ? (
                              <Coins className="w-3.5 h-3.5 text-amber-300" />
                            ) : (
                              <Phone className="w-3.5 h-3.5 text-emerald-300" />
                            )}
                            <span>
                              {isMine ? 'You: ' : `@${selectedContact.username}: `}
                              {m.deletedForEveryone ? '🚫 This message was deleted' : m.text}
                            </span>
                            <span className="text-[10px] opacity-75">· {m.timestamp}</span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} gap-1`}
                      >
                        <div
                          className={`group max-w-[85%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm space-y-1.5 shadow-lg backdrop-blur-md transition-opacity ${
                            m.optimistic || isDeleting ? 'opacity-75' : 'opacity-100'
                          } ${
                            m.deletedForEveryone
                              ? 'bg-[#0D0F20]/85 border border-white/15 text-slate-300 italic'
                              : isMine
                              ? 'bg-[#6D5DF6]/90 border border-indigo-300/25 text-white rounded-br-sm'
                              : 'bg-[#12162D]/88 border border-white/15 text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          {/* Quoted Reply Block */}
                          {!m.deletedForEveryone && m.replyTo && (
                            <div
                              className={`rounded-xl px-2.5 py-1.5 border text-[11px] ${
                                isMine
                                  ? 'bg-black/25 border-white/20 text-indigo-100'
                                  : 'bg-white/[0.08] border-white/15 text-slate-200'
                              }`}
                            >
                              <p className="font-bold text-[10px] truncate">{m.replyTo.senderName}</p>
                              <p className="truncate opacity-90">{m.replyTo.text}</p>
                            </div>
                          )}

                          {/* Deleted Tombstone OR Voice Note Player OR Text Message */}
                          {m.deletedForEveryone ? (
                            <p className="text-xs italic text-slate-300">
                              🚫 This message was deleted
                            </p>
                          ) : m.kind === 'voice' && m.audioDataUrl ? (
                            <VoiceNotePlayer
                              src={m.audioDataUrl}
                              durationSec={m.audioDurationSec}
                              isMine={isMine}
                            />
                          ) : (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                          )}

                          {/* Bottom Row: Reply/Delete Actions + Timestamp + ✓ / ✓✓ */}
                          <div
                            className={`flex items-center justify-between gap-3 pt-0.5 text-[10px] ${
                              isMine && !m.deletedForEveryone
                                ? 'text-indigo-100/90'
                                : 'text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              {!m.optimistic && !m.deletedForEveryone && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo(m);
                                    setDeleteMenuMsgId(null);
                                    inputRef.current?.focus();
                                  }}
                                  title="Reply to this message"
                                  aria-label="Reply to this message"
                                  className="px-1.5 py-0.5 rounded-md hover:bg-black/25 flex items-center gap-1 opacity-90 hover:opacity-100"
                                >
                                  <CornerUpLeft className="w-3 h-3" />
                                  <span>Reply</span>
                                </button>
                              )}
                              {!m.optimistic && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteMenuMsgId((prev) => (prev === m.id ? null : m.id))
                                  }
                                  title="Delete options"
                                  aria-label="Delete options"
                                  className="px-1.5 py-0.5 rounded-md hover:bg-black/25 flex items-center gap-1 opacity-85 hover:opacity-100"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1 ml-auto tabular-nums">
                              <span>{m.timestamp}</span>
                              {isMine && !m.deletedForEveryone && (
                                <span
                                  title={
                                    m.readByRecipient
                                      ? 'Read (Double tick)'
                                      : m.deliveredToRecipient
                                      ? 'Delivered online (Double tick)'
                                      : 'Sent · Recipient offline (Single tick)'
                                  }
                                  className="inline-flex items-center"
                                >
                                  {m.readByRecipient ? (
                                    <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                                  ) : m.deliveredToRecipient ? (
                                    <CheckCheck className="w-3.5 h-3.5 text-white/95" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5 text-white/75" />
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Delete For Me / Delete For Everyone Menu */}
                        {isMenuOpen && !m.optimistic && (
                          <div className="flex flex-wrap items-center gap-1.5 bg-[#0D0F20]/95 border border-white/15 rounded-xl px-2.5 py-1.5 shadow-lg backdrop-blur-md">
                            <button
                              type="button"
                              onClick={() => void handleConfirmDelete(m.id, 'me')}
                              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-slate-200"
                            >
                              Delete for Me
                            </button>
                            {isMine && !m.deletedForEveryone && (
                              <button
                                type="button"
                                onClick={() => void handleConfirmDelete(m.id, 'everyone')}
                                className="px-2.5 py-1 rounded-lg bg-rose-600/30 hover:bg-rose-600/45 border border-rose-400/35 text-[11px] font-semibold text-rose-100"
                              >
                                Delete for Everyone
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteMenuMsgId(null)}
                              aria-label="Cancel delete"
                              className="p-1 rounded-lg text-slate-400 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {/* Voice Error Banner */}
              {voiceError && (
                <div className="relative z-10 mx-3 mb-2 px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-400/40 text-xs text-rose-100 flex items-center justify-between gap-2">
                  <span>{voiceError}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceError(null)}
                    aria-label="Dismiss voice warning"
                    className="p-1 text-rose-200 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Active Reply Quote Bar */}
              {replyingTo && (
                <div className="relative z-10 px-3.5 py-2 bg-[#141833]/92 backdrop-blur-md border-t border-indigo-400/30 flex items-center justify-between gap-2.5">
                  <div className="min-w-0 rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-1 flex-1">
                    <p className="text-[11px] font-bold text-[#9C90FF] flex items-center gap-1">
                      <CornerUpLeft className="w-3 h-3" />
                      <span>Replying to {getSenderLabel(replyingTo.fromUserId)}</span>
                    </p>
                    <p className="text-xs text-slate-200 truncate">
                      {replyingTo.kind === 'voice'
                        ? `🎤 Voice message (${formatDurationSec(replyingTo.audioDurationSec || 1)})`
                        : replyingTo.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    aria-label="Cancel reply"
                    className="p-2 rounded-lg bg-white/10 text-slate-200 hover:text-white shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Message & Voice Input Bar */}
              {isRecordingVoice ? (
                <div className="relative z-10 p-3 bg-[#0D0F20]/90 backdrop-blur-md border-t border-rose-400/35 flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={handleCancelVoiceRecord}
                    aria-label="Cancel voice recording"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4 text-rose-300" />
                  </button>
                  <div className="flex-1 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-rose-200 tabular-nums">
                    <Mic className="w-4 h-4 text-rose-400 animate-pulse shrink-0" />
                    <span>Recording Voice · {formatDurationSec(recordingSec)} / 1:00</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendVoiceRecord}
                    aria-label="Send voice message"
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send Voice</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="relative z-10 p-3 bg-[#0D0F20]/85 backdrop-blur-md border-t border-white/10 flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => void handleStartVoiceRecord()}
                    disabled={sendingVoice}
                    title="Record voice message"
                    aria-label="Record voice message"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#191D38] hover:bg-[#232950] border border-white/12 text-emerald-300 flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                  <input
                    ref={inputRef}
                    type="text"
                    value={draftText}
                    maxLength={1000}
                    onChange={(e) => {
                      setDraftText(e.target.value);
                      const now = Date.now();
                      if (now - lastTypingSentRef.current > 1500) {
                        lastTypingSentRef.current = now;
                        onTyping(selectedContact.id);
                      }
                    }}
                    placeholder={
                      sendingVoice
                        ? 'Sending voice message...'
                        : replyingTo
                        ? `Reply to ${getSenderLabel(replyingTo.fromUserId)}...`
                        : `Message @${selectedContact.username}...`
                    }
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#131629]/90 border border-white/12 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                  />
                  <button
                    type="submit"
                    disabled={!draftText.trim() || sendingVoice}
                    aria-label="Send message"
                    className="min-h-[44px] px-4 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="max-w-sm bg-[#0B0D1D]/72 backdrop-blur-md border border-white/12 rounded-3xl p-6 space-y-3 shadow-xl">
                <div className="w-14 h-14 rounded-2xl bg-[#6D5DF6]/25 border border-[#6D5DF6]/45 flex items-center justify-center mx-auto">
                  <Lock className="w-7 h-7 text-[#9C90FF]" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-white">2-Person Private Chat</h2>
                  <p className="text-xs text-slate-200/90 leading-relaxed">
                    Choose any player from the list to send private text &amp; voice messages, see ✓/✓✓ delivery ticks, or start a live two-way voice call.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
