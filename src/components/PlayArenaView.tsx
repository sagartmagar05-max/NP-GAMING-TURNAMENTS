import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Eye,
  Gamepad2,
  Heart,
  KeyRound,
  Lock,
  MessageCircle,
  MonitorPlay,
  PlayCircle,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Skull,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
  Youtube,
} from 'lucide-react';
import { APP_ASSETS, CHALLENGE_CATEGORIES, TOURNAMENT_CATEGORIES } from '../data/appData';
import {
  LuckyDrawState,
  MatchItem,
  MatchRoomInfo,
  MatchRosterEntry,
  ProofCategory,
  SupportConfig,
  TapTapRtcSignalMessage,
  TapTapState,
  TapTapVoiceChunkMessage,
  TournamentCategoryId,
  TournamentLiveEvent,
  TournamentScreenFeed,
  UserProfile,
} from '../types';
import {
  formatCountdown,
  getMatchJoinWindowStatus,
  getMatchResultWindowStatus,
  getMatchRoomWindowStatus,
  getNepalNow,
} from '../utils/nepalTime';
import { LuckyDrawArena } from './LuckyDrawArena';
import { TapTapArena } from './TapTapArena';
import { ResilientImage } from './ResilientImage';

export interface JoinMatchDetails {
  playerUid: string;
  playerIgn: string;
}

export interface FreeFireProfileSummary {
  uid: string;
  ign: string;
  level: number;
  likes: number;
  guildName?: string;
  region?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  avatarId?: string;
  bannerId?: string;
}

export interface FreeFireLookupResult {
  found: boolean;
  source?: string;
  region?: string;
  uid?: string;
  error?: string;
  profile?: FreeFireProfileSummary;
}

interface PlayArenaViewProps {
  matches: MatchItem[];
  currentUser: UserProfile;
  matchRosters: Record<string, MatchRosterEntry[]>;
  matchRooms: Record<string, MatchRoomInfo>;
  luckyDraw: LuckyDrawState | null;
  tapTap: TapTapState | null;
  tournamentScreens?: TournamentScreenFeed[];
  tournamentEvents?: TournamentLiveEvent[];
  isSharingMyScreen?: boolean;
  sharingMatchId?: string | null;
  onStartScreenShare?: (matchId: string) => void;
  onStopScreenShare?: () => void;
  onJoinMatch: (match: MatchItem, details: JoinMatchDetails) => Promise<boolean>;
  onMarkMatchLoss: (match: MatchItem) => Promise<boolean>;
  onLookupFreeFireUid: (uid: string, ign?: string) => Promise<FreeFireLookupResult | null>;
  onJoinLuckyDraw: () => Promise<boolean>;
  onRefreshLuckyDraw: () => void;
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
  onRefreshRosters?: () => void;
  onRefreshRooms?: () => void;
  onWatchAdCoin: () => void;
  adsWatchedCount: number;
  supportConfig?: SupportConfig;
  onOpenProofModal: (category: ProofCategory, defaultRef?: string, defaultAmount?: string) => void;
  onNotify: (msg: string) => void;
}

const PROMO_SLIDES = [
  {
    id: 'slide-1',
    kicker: 'DM IN FACEBOOK, WHATSAPP & TIKTOK',
    title: 'FREE FIRE ID · BUY / SELL / EXCHANGE',
    subtitle: '100% Safe & Trusted · Fast Support · Verified NP Gaming Partners',
    image: APP_ASSETS.welcomeBanner,
  },
  {
    id: 'slide-2',
    kicker: 'NP Gaming Tournament',
    title: 'Play Daily · Earn Daily',
    subtitle: 'Top rated gaming platform · Instant payout system · Zero fraud 100% fair',
    image: APP_ASSETS.duo,
  },
  {
    id: 'slide-3',
    kicker: 'FreeFire Official Rooms',
    title: 'Solo, Duo & Squad Tournaments',
    subtitle: 'Upload match screenshot proof after winning for fast prize verification',
    image: APP_ASSETS.survivalAimOff,
  },
];

export const PlayArenaView: React.FC<PlayArenaViewProps> = ({
  matches,
  currentUser,
  matchRosters,
  matchRooms,
  luckyDraw,
  tapTap,
  tournamentScreens = [],
  tournamentEvents = [],
  isSharingMyScreen = false,
  sharingMatchId = null,
  onStartScreenShare,
  onStopScreenShare,
  onJoinMatch,
  onMarkMatchLoss,
  onLookupFreeFireUid,
  onJoinLuckyDraw,
  onRefreshLuckyDraw,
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
  onRefreshRosters,
  onRefreshRooms,
  onWatchAdCoin,
  adsWatchedCount,
  supportConfig,
  onOpenProofModal,
  onNotify,
}) => {
  const joinedMatchIds = currentUser.joinedMatchIds;
  const currentUserId = currentUser.id;
  const currentBalance =
    currentUser.depositBalance + currentUser.winningBalance + currentUser.earnedCoins;
  const referralCode = currentUser.referralCode;
  const matchOutcomes = currentUser.matchOutcomes || {};

  // Live Nepal Time (UTC+5:45) clock ticking every second
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const nepalNow = useMemo(() => getNepalNow(nowDate), [nowDate]);

  useEffect(() => {
    const clock = setInterval(() => {
      setNowDate(new Date());
    }, 1000);
    return () => clearInterval(clock);
  }, []);

  const [promoIndex, setPromoIndex] = useState(0);
  const [liveTab, setLiveTab] = useState<'tournament' | 'challenges'>('tournament');
  const [showLuckyDraw, setShowLuckyDraw] = useState(false);
  const [showTapTap, setShowTapTap] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<TournamentCategoryId | null>(null);
  const [matchStatusTab, setMatchStatusTab] = useState<'ongoing' | 'upcoming' | 'results'>('upcoming');
  const [isCategoryLoading, setIsCategoryLoading] = useState(false);
  const [myMatchesFilter, setMyMatchesFilter] = useState<'all' | 'ongoing' | 'upcoming'>('all');
  const [showMyMatchesSheet, setShowMyMatchesSheet] = useState(false);
  const [rosterMatch, setRosterMatch] = useState<MatchItem | null>(null);

  // Joining Match (BD Server UID auto-check -> shows Banner & Avatar -> Auto-Joins at Level 40+)
  const [joiningMatch, setJoiningMatch] = useState<MatchItem | null>(null);
  const [playerUid, setPlayerUid] = useState('');
  const [verifiedProfile, setVerifiedProfile] = useState<FreeFireProfileSummary | null>(null);
  const [lookingUpUid, setLookingUpUid] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [autoJoining, setAutoJoining] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const lastLookedUpUidRef = useRef<string>('');
  const autoJoinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoJoinedKeyRef = useRef<string>('');
  const lastRoomSyncSecRef = useRef<number>(0);

  // Auto-sync Room IDs when a joined match hits the 15m pre-match unlock window
  useEffect(() => {
    if (!onRefreshRooms || joinedMatchIds.length === 0) return;
    const needsUnlockSync = joinedMatchIds.some((mId) => {
      const m = matches.find((item) => item.id === mId);
      const room = matchRooms[mId];
      if (!m) return false;
      const roomWin = getMatchRoomWindowStatus(m.time, nowDate);
      return roomWin.isUnlocked && room?.locked;
    });
    if (needsUnlockSync && Date.now() - lastRoomSyncSecRef.current > 3000) {
      lastRoomSyncSecRef.current = Date.now();
      onRefreshRooms();
    }
  }, [nowDate, joinedMatchIds, matches, matchRooms, onRefreshRooms]);

  useEffect(() => {
    const timer = setInterval(() => {
      setPromoIndex((prev) => (prev + 1) % PROMO_SLIDES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (autoJoinTimerRef.current) clearTimeout(autoJoinTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setBannerImgError(false);
    setAvatarImgError(false);
  }, [verifiedProfile?.uid, verifiedProfile?.avatarUrl, verifiedProfile?.bannerUrl]);

  const triggerAutoJoin = (match: MatchItem, profile: FreeFireProfileSummary) => {
    const joinKey = `${match.id}:${profile.uid}`;
    if (autoJoinedKeyRef.current === joinKey) return;

    const win = getMatchJoinWindowStatus(match.time, new Date());
    if (!win.canJoin) {
      setLookupError(win.detailMessage);
      return;
    }

    if (profile.level < 40) {
      setLookupError(
        `Level ${profile.level} is below 40! Level 40+ BD Server UID required.`
      );
      return;
    }

    autoJoinedKeyRef.current = joinKey;
    setAutoJoining(true);
    setLookupError(null);
    setLookupStatus(
      `BD Server Lv.${profile.level} verified (${profile.ign})! Auto-joining Match #${match.id}...`
    );

    if (autoJoinTimerRef.current) clearTimeout(autoJoinTimerRef.current);
    autoJoinTimerRef.current = setTimeout(async () => {
      const ok = await onJoinMatch(match, {
        playerUid: profile.uid,
        playerIgn: profile.ign,
      });
      setAutoJoining(false);
      if (ok) {
        setJoiningMatch(null);
      } else {
        autoJoinedKeyRef.current = '';
      }
    }, 850);
  };

  const runUidLookup = async (rawUid: string, shouldAutoJoin = true) => {
    const cleanUid = rawUid.replace(/\D/g, '');
    if (cleanUid.length < 5) {
      setVerifiedProfile(null);
      setLookupStatus(null);
      setLookupError('Enter a valid BD Server FreeFire UID (5+ digits).');
      return;
    }
    setLookingUpUid(true);
    setLookupStatus('Checking BD Server UID & loading Avatar / Banner...');
    setLookupError(null);
    lastLookedUpUidRef.current = cleanUid;

    const result = await onLookupFreeFireUid(cleanUid);
    setLookingUpUid(false);

    if (!result) {
      setVerifiedProfile(null);
      setLookupStatus(null);
      setLookupError('Could not reach BD Server UID verification service right now.');
      return;
    }

    if (result.source === 'non-bd-server' || (result.region && result.region.toUpperCase() !== 'BD')) {
      setVerifiedProfile(null);
      setLookupStatus(null);
      setLookupError(
        result.error ||
          `Only BD (Bangladesh) Server UIDs work! This UID belongs to ${result.region || 'another'} server.`
      );
      return;
    }

    if (result.found && result.profile) {
      const profileRegion = (result.profile.region || 'BD').toUpperCase();
      if (profileRegion !== 'BD' && profileRegion !== 'BANGLADESH') {
        setVerifiedProfile(null);
        setLookupStatus(null);
        setLookupError(
          `Only BD (Bangladesh) Server UIDs work! UID ${cleanUid} is on ${profileRegion} server.`
        );
        return;
      }

      const bdProfile: FreeFireProfileSummary = { ...result.profile, region: 'BD' };
      setVerifiedProfile(bdProfile);
      setLookupError(null);
      setLookupStatus(
        bdProfile.level >= 40
          ? `BD Server Profile Loaded (${bdProfile.ign} · Lv.${bdProfile.level})!`
          : `BD Server Profile Loaded (${bdProfile.ign} · Lv.${bdProfile.level} — Below Lv.40)`
      );

      if (shouldAutoJoin && joiningMatch && bdProfile.level >= 40) {
        triggerAutoJoin(joiningMatch, bdProfile);
      }
    } else {
      setVerifiedProfile(null);
      setLookupStatus(null);
      setLookupError(
        result.error ||
          `Could not verify UID ${cleanUid} on BD (Bangladesh) Server. Check your BD UID and try again.`
      );
    }
  };

  // Auto-lookup whenever UID reaches 7+ digits in Joining Match (BD Server only)
  useEffect(() => {
    if (!joiningMatch) return;
    const cleanUid = playerUid.replace(/\D/g, '');
    if (cleanUid.length < 7) {
      if (cleanUid.length < 5) {
        setVerifiedProfile(null);
        setLookupStatus(null);
        setLookupError(null);
        lastLookedUpUidRef.current = '';
      }
      return;
    }
    if (cleanUid === lastLookedUpUidRef.current) return;
    const timer = setTimeout(() => {
      void runUidLookup(cleanUid, true);
    }, 450);
    return () => clearTimeout(timer);
  }, [playerUid, joiningMatch]);

  const handleOpenCategory = (catId: TournamentCategoryId) => {
    setSelectedCategoryId(catId);
    setMatchStatusTab('upcoming');
    setIsCategoryLoading(true);
    setTimeout(() => {
      setIsCategoryLoading(false);
    }, 350);
  };

  const openJoiningMatch = (match: MatchItem) => {
    const win = getMatchJoinWindowStatus(match.time, new Date());
    if (!win.canJoin) {
      onNotify(win.detailMessage);
      return;
    }
    if (autoJoinTimerRef.current) clearTimeout(autoJoinTimerRef.current);
    autoJoinedKeyRef.current = '';
    setAutoJoining(false);

    const initUid = currentUser.uid || '';
    setPlayerUid(initUid);
    lastLookedUpUidRef.current = initUid;
    if (initUid && currentUser.ffLevel) {
      setVerifiedProfile({
        uid: initUid,
        ign: currentUser.ign || 'BD Player',
        level: currentUser.ffLevel,
        likes: currentUser.ffLikes ?? 0,
        guildName: currentUser.ffGuildName || undefined,
        region: currentUser.ffRegion || 'BD',
        avatarUrl: currentUser.ffAvatarUrl || undefined,
        bannerUrl: currentUser.ffBannerUrl || undefined,
      });
      setLookupStatus(null);
      setLookupError(null);
    } else {
      setVerifiedProfile(null);
      setLookupStatus(null);
      setLookupError(null);
    }
    setJoiningMatch(match);
  };

  const selectedCategory = useMemo(
    () => TOURNAMENT_CATEGORIES.find((c) => c.id === selectedCategoryId) ?? null,
    [selectedCategoryId]
  );

  const categoryMatches = useMemo(() => {
    if (!selectedCategoryId) return [];
    return matches.filter(
      (m) => m.categoryId === selectedCategoryId && m.status === matchStatusTab
    );
  }, [matches, selectedCategoryId, matchStatusTab]);

  const joinedMatches = useMemo(
    () => matches.filter((m) => joinedMatchIds.includes(m.id)),
    [matches, joinedMatchIds]
  );

  const handleShareReferral = async () => {
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`
        : '';
    const text = inviteUrl
      ? `Join NP Gaming Tournament using my referral code: ${referralCode}\n${inviteUrl}`
      : `Join NP Gaming Tournament using my referral code: ${referralCode}`;
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Referral code "${referralCode}" & invite link copied to clipboard.`);
    } catch {
      onNotify(`Share code: ${referralCode}`);
    }
  };

  const handleTriggerLoss = async (match: MatchItem) => {
    setBusyMatchId(match.id);
    await onMarkMatchLoss(match);
    setBusyMatchId(null);
  };

  // Joining Match Screen (BD Server UID Auto-Check -> Banner + Avatar + Profile -> Auto-Join Lv.40+)
  if (joiningMatch) {
    const currentRoster = matchRosters[joiningMatch.id] || [];
    const nextSlotNumber = currentRoster.length + 1;
    const maxSlots = Math.min(48, joiningMatch.totalPlayers || 48);
    const uidClean = playerUid.replace(/\D/g, '');
    const joinWindow = getMatchJoinWindowStatus(joiningMatch.time, nowDate);
    const displayLevel = verifiedProfile?.level ?? 0;
    const displayLikes = verifiedProfile?.likes ?? 0;
    const displayAvatar = verifiedProfile?.avatarUrl;
    const displayBanner = verifiedProfile?.bannerUrl;
    const isLevelEligible = Boolean(verifiedProfile && verifiedProfile.level >= 40);

    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (autoJoinTimerRef.current) clearTimeout(autoJoinTimerRef.current);
                setJoiningMatch(null);
              }}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#131629] border border-white/10 text-white flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-lg font-bold text-white">Joining Match</h2>
              <p className="text-xs text-slate-400 truncate">{joiningMatch.title}</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl bg-indigo-500/15 border border-indigo-400/35 text-xs font-bold text-indigo-200 tabular-nums shrink-0">
            Slot #{nextSlotNumber} / {maxSlots}
          </span>
        </div>

        {/* Nepal Time Join Window Strip */}
        <div
          className={`rounded-2xl px-4 py-2.5 border flex items-center justify-between gap-2 text-xs ${
            joinWindow.canJoin
              ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
          }`}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <Clock className="w-4 h-4 shrink-0" />
            <span>{joinWindow.detailMessage}</span>
          </span>
          <span className="font-mono font-bold tabular-nums shrink-0">
            NPT {nepalNow.formattedTime}
          </span>
        </div>

        <div className="bg-[#131629] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5">
          {/* Balance vs Entry Fee */}
          <div className="flex items-start justify-between gap-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
              <Wallet className="w-7 h-7" />
            </div>

            <div className="space-y-1.5 text-right text-xs sm:text-sm">
              <div className="flex items-center justify-end gap-2">
                <span className="text-slate-300">Your Balance :</span>
                <span className="font-bold text-white tabular-nums flex items-center gap-1">
                  <Coins className="w-4 h-4 text-amber-400" />
                  {currentBalance.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-end gap-2">
                <span className="text-slate-300">Match Entry Fee :</span>
                <span className="font-bold text-white tabular-nums flex items-center gap-1">
                  <Coins className="w-4 h-4 text-amber-400" />
                  {joiningMatch.entryCoins}
                </span>
              </div>
            </div>
          </div>

          {/* Auto-Loaded FreeFire Profile Banner + Avatar + Bordered IGN Card (BD Server Only) */}
          <div
            className={`relative rounded-2xl overflow-hidden border-2 transition-colors ${
              !verifiedProfile
                ? 'bg-[#0D0F20] border-white/15'
                : isLevelEligible
                ? 'bg-[#0D0F20] border-emerald-400/65'
                : 'bg-[#0D0F20] border-rose-500/65'
            }`}
          >
            {/* Equipped FreeFire Banner Backdrop */}
            <div className="relative h-28 w-full bg-gradient-to-r from-[#1A1D3D] via-[#271F55] to-[#0E313D] overflow-hidden">
              {displayBanner && !bannerImgError ? (
                <img
                  src={displayBanner}
                  alt="Equipped FreeFire Banner"
                  onError={() => setBannerImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-indigo-950/90 via-[#1E1B4B] to-emerald-950/70 flex items-center justify-end px-4">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">
                    {verifiedProfile?.bannerId
                      ? `Banner #${verifiedProfile.bannerId}`
                      : 'FreeFire Profile Banner'}
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F20] via-[#0D0F20]/45 to-transparent" />
              <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 backdrop-blur-md border border-emerald-400/40 text-emerald-200 text-[10px] font-extrabold tracking-wide uppercase">
                  Region: BD Only
                </span>
              </div>
              <div className="absolute top-2.5 right-3">
                {isLevelEligible ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/25 backdrop-blur-md border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Lv.{displayLevel} · Auto-Join</span>
                  </span>
                ) : verifiedProfile ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-rose-500/25 backdrop-blur-md border border-rose-400/50 text-rose-200 text-[11px] font-bold">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Lv.{displayLevel} (Need 40+)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/20 backdrop-blur-md border border-amber-400/40 text-amber-200 text-[11px] font-bold">
                    <Search className="w-3.5 h-3.5" />
                    <span>Auto-Check BD</span>
                  </span>
                )}
              </div>
            </div>

            {/* Avatar + Bordered IGN + Guild + Likes + Level Details */}
            <div className="px-4 pb-4 -mt-8 relative z-10 flex items-end gap-3.5">
              <div className="relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl overflow-hidden bg-[#1A1E36] border-2 border-indigo-400/70 shadow-lg shrink-0 flex items-center justify-center">
                {displayAvatar && !avatarImgError ? (
                  <img
                    src={displayAvatar}
                    alt={verifiedProfile?.ign || 'FreeFire Avatar'}
                    onError={() => setAvatarImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Gamepad2 className="w-7 h-7 text-indigo-300" />
                )}
                <span
                  className={`absolute bottom-0 inset-x-0 text-[10px] font-extrabold text-center py-0.5 tabular-nums ${
                    !verifiedProfile
                      ? 'bg-slate-800/95 text-slate-200'
                      : isLevelEligible
                      ? 'bg-emerald-600/95 text-white'
                      : 'bg-rose-600/95 text-white'
                  }`}
                >
                  {verifiedProfile ? `Lv.${displayLevel}` : 'Lv.--'}
                </span>
              </div>

              <div className="min-w-0 flex-1 pt-8 space-y-1.5">
                <div
                  className={`rounded-xl border px-3 py-1.5 ${
                    !verifiedProfile
                      ? 'bg-[#131629] border-white/15'
                      : isLevelEligible
                      ? 'bg-[#131629] border-emerald-400/50'
                      : 'bg-[#131629] border-rose-400/50'
                  }`}
                >
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    In-Game Name
                  </p>
                  <p className="text-sm sm:text-base font-extrabold text-white truncate">
                    {verifiedProfile?.ign || 'Enter BD FreeFire UID'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-slate-400 font-mono truncate">
                    UID: {uidClean || '---------'}
                  </span>
                  {verifiedProfile?.guildName && (
                    <span className="text-amber-300 font-semibold truncate">
                      Guild: {verifiedProfile.guildName}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-rose-300 font-semibold tabular-nums">
                    <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                    {verifiedProfile ? `${displayLikes.toLocaleString()} Likes` : '-- Likes'}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      !verifiedProfile
                        ? 'text-slate-400'
                        : isLevelEligible
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {verifiedProfile ? `Level ${displayLevel}` : 'Level --'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* BD Server UID Input (Auto-checks Avatar, Banner & auto-joins above Lv.39 / 40+) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-white">
                FreeFire UID (BD Server Only) *
              </label>
              <span className="text-[11px] text-emerald-300 font-semibold">
                Above Lv.39 (40+) Auto-Join
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={playerUid}
                onChange={(e) => setPlayerUid(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter BD Server UID (e.g. 9186205295)"
                className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-indigo-400/40 text-sm text-white font-mono placeholder:text-slate-500 focus:outline-none focus:border-[#6D5DF6]"
              />
              <button
                type="button"
                disabled={lookingUpUid || autoJoining}
                onClick={() => void runUidLookup(playerUid, true)}
                className="min-h-[46px] px-3.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold flex items-center gap-1.5 shrink-0"
              >
                <Search className="w-4 h-4" />
                <span>
                  {autoJoining ? 'Joining...' : lookingUpUid ? 'Checking...' : 'Check UID'}
                </span>
              </button>
            </div>

            {lookupStatus && (
              <div className="mt-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-xs font-semibold text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{lookupStatus}</span>
              </div>
            )}

            {lookupError && (
              <div className="mt-2 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{lookupError}</span>
              </div>
            )}
          </div>

          {/* Level < 40 Block Message */}
          {verifiedProfile && verifiedProfile.level < 40 && (
            <div className="bg-rose-500/15 border border-rose-500/40 rounded-2xl p-3.5 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <p className="text-xs text-rose-200 leading-relaxed">
                <strong>Blocked (Level 39 or Below):</strong> This BD FreeFire ID is Level{' '}
                {verifiedProfile.level}. Above Level 39 (Level 40+) is required to join matches.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Lucky Draw Dedicated Arena View
  if (showLuckyDraw) {
    return (
      <LuckyDrawArena
        luckyDraw={luckyDraw}
        currentUser={currentUser}
        onBack={() => setShowLuckyDraw(false)}
        onJoinLuckyDraw={onJoinLuckyDraw}
        onRefreshLuckyDraw={onRefreshLuckyDraw}
        onGoToWithdraw={onGoToWithdraw}
      />
    );
  }

  // Tap-Tap Like 1v1 Duel Dedicated Arena View
  if (showTapTap) {
    return (
      <TapTapArena
        tapTap={tapTap}
        currentUser={currentUser}
        onBack={() => setShowTapTap(false)}
        onJoinTapTap={onJoinTapTap}
        onLeaveTapTap={onLeaveTapTap}
        onReadyTapTap={onReadyTapTap}
        onSendTapDelta={onSendTapDelta}
        onRefreshTapTap={onRefreshTapTap}
        onSendTapTapRtcSignal={onSendTapTapRtcSignal}
        onSubscribeTapTapRtc={onSubscribeTapTapRtc}
        onSendTapTapVoiceChunk={onSendTapTapVoiceChunk}
        onSubscribeTapTapVoice={onSubscribeTapTapVoice}
        onAdminStartTapTap={onAdminStartTapTap}
        onGoToWithdraw={onGoToWithdraw}
      />
    );
  }

  // Category Match List View
  if (selectedCategory) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedCategoryId(null)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#131629] hover:bg-[#1A1E36] border border-white/8 text-slate-100 text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#131629] border border-indigo-400/30 text-xs">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-slate-300">Nepal Time:</span>
            <span className="font-mono font-bold text-white tabular-nums">
              {nepalNow.formattedTime}
            </span>
          </div>

          <h2 className="text-base sm:text-lg font-bold text-white truncate">
            {selectedCategory.title} Matches
          </h2>
        </div>

        {/* Nepal 15-Minute Pre-Match Join & Room Unlock Rule Banner */}
        <div className="bg-[#131629] border border-indigo-400/25 rounded-2xl px-4 py-2.5 text-xs text-indigo-200 flex items-center gap-2">
          <Clock className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>
            Joining &amp; Room ID/Password unlock automatically <strong>15 minutes before</strong> each match in Nepal Time (e.g. a <strong>1:10 PM</strong> match opens from <strong>12:55 PM</strong> to <strong>1:10 PM NPT</strong>).
          </span>
        </div>

        {/* ONGOING / UPCOMING / RESULTS tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#131629] border border-white/8 rounded-2xl">
          {(['ongoing', 'upcoming', 'results'] as const).map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setMatchStatusTab(tabKey)}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold uppercase tracking-wide transition-colors ${
                matchStatusTab === tabKey
                  ? 'bg-[#6D5DF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tabKey}
            </button>
          ))}
        </div>

        {isCategoryLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="bg-[#131629] border border-white/8 rounded-3xl p-4 space-y-3"
              >
                <div className="h-36 rounded-2xl skeleton-shimmer" />
                <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-12 rounded-xl skeleton-shimmer" />
                  <div className="h-12 rounded-xl skeleton-shimmer" />
                  <div className="h-12 rounded-xl skeleton-shimmer" />
                </div>
              </div>
            ))}
          </div>
        ) : categoryMatches.length === 0 ? (
          <div className="bg-[#131629] border border-white/8 rounded-3xl p-10 text-center space-y-2">
            <Gamepad2 className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-base font-semibold text-white">No {matchStatusTab} match found.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {categoryMatches.map((match) => {
              const isJoined = joinedMatchIds.includes(match.id);
              const roster = matchRosters[match.id] || [];
              const maxSlots = Math.min(48, match.totalPlayers || 48);
              const myEntry = roster.find((r) => r.userId === currentUserId);
              const firstEntry = roster[0] || null;
              const lastEntry = roster.length > 0 ? roster[roster.length - 1] : null;
              const isFull = roster.length >= maxSlots;
              const outcome = matchOutcomes[match.id] || 'active';
              const isBusy = busyMatchId === match.id;
              const joinWindow = getMatchJoinWindowStatus(match.time, nowDate);

              return (
                <motion.article
                  key={match.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="bg-[#131629] border border-white/8 rounded-3xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40 overflow-hidden">
                      <ResilientImage
                        src={match.image}
                        alt={match.title}
                        fallbackTitle={match.bannerTitle}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#131629] via-black/45 to-transparent" />
                      <div className="absolute top-3 left-3">
                        <span
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold tabular-nums border ${
                            joinWindow.status === 'open'
                              ? 'bg-emerald-600/90 border-emerald-300/50 text-white'
                              : joinWindow.status === 'early'
                              ? 'bg-amber-500/85 border-amber-300/40 text-slate-950'
                              : 'bg-slate-800/90 border-white/15 text-slate-300'
                          }`}
                        >
                          {joinWindow.shortBadge}
                        </span>
                      </div>
                      {myEntry && (
                        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-xl bg-emerald-600/90 border border-emerald-300/40 text-white text-[11px] font-bold tabular-nums">
                          Your Slot #{myEntry.slotNumber}
                        </div>
                      )}
                      <div className="absolute bottom-3 left-4 right-4">
                        <p className="text-[11px] font-bold text-sky-300 uppercase">
                          {match.bannerTitle}
                        </p>
                        <h3 className="text-base font-bold text-white mt-0.5 truncate">
                          {match.title}
                        </h3>
                      </div>
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>
                          {match.mode} · {match.map} · Lv.40+
                        </span>
                        <span className="tabular-nums">
                          {nepalNow.formattedDate} · {joinWindow.matchTimeNpt} NPT
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-2.5 text-center">
                          <p className="text-[11px] text-slate-400">PRIZE POOL</p>
                          <p className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                            ₹{match.prizePool}
                          </p>
                        </div>
                        <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-2.5 text-center">
                          <p className="text-[11px] text-slate-400">PER KILL</p>
                          <p className="text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                            ₹{match.perKill}
                          </p>
                        </div>
                        <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-2.5 text-center">
                          <p className="text-[11px] text-slate-400">JOINED</p>
                          <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                            {roster.length} / {maxSlots}
                          </p>
                        </div>
                      </div>

                      {/* First Joined / Last Joined Preview + 48-Slot Board Trigger */}
                      <button
                        type="button"
                        onClick={() => {
                          if (onRefreshRosters) onRefreshRosters();
                          setRosterMatch(match);
                        }}
                        className="w-full bg-[#0D0F20] hover:bg-[#161932] border border-indigo-400/25 rounded-2xl p-3 text-left transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-indigo-300 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            <span>Players Joined Order (1–{maxSlots})</span>
                          </span>
                          <span className="text-[11px] font-semibold text-white">
                            View {maxSlots} Slots &gt;
                          </span>
                        </div>
                        {roster.length === 0 ? (
                          <p className="text-[11px] text-slate-400">
                            0 joined yet · Join fast when 15m window opens!
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="truncate text-emerald-300">
                              1st: <span className="font-bold text-white">#{firstEntry?.slotNumber} {firstEntry?.playerIgn}</span>
                            </div>
                            <div className="truncate text-amber-300 text-right">
                              Last: <span className="font-bold text-white">#{lastEntry?.slotNumber} {lastEntry?.playerIgn}</span>
                            </div>
                          </div>
                        )}
                      </button>

                      {match.prizeNote && (
                        <p className="text-xs font-medium text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 rounded-xl px-3 py-2">
                          {match.prizeNote}
                        </p>
                      )}

                      <ul className="space-y-1 text-[11px] text-slate-400">
                        {match.rules.slice(0, 2).map((rule, i) => (
                          <li key={i} className="leading-relaxed">
                            · {rule}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Action Footer: 20m NPT Window-gated Join OR Joined Result (Win Success / Loss / Back) */}
                  <div className="px-4 pb-4 pt-1 space-y-2">
                    {!isJoined ? (
                      <div className="flex items-center gap-2">
                        {match.isWatchAndEarn && (
                          <button
                            type="button"
                            onClick={onWatchAdCoin}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <PlayCircle className="w-4 h-4" />
                            <span>Watch Ad ({adsWatchedCount}/6)</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openJoiningMatch(match)}
                          disabled={isFull || !joinWindow.canJoin}
                          className={`flex-1 min-h-[44px] px-4 py-2 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                            isFull || !joinWindow.canJoin
                              ? 'bg-white/5 text-slate-400 border border-white/10 cursor-not-allowed'
                              : 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
                          }`}
                        >
                          {isFull ? (
                            <span>Full ({maxSlots}/{maxSlots})</span>
                          ) : !joinWindow.canJoin ? (
                            <>
                              <Lock className="w-4 h-4 text-amber-400" />
                              <span className="truncate text-xs">
                                {joinWindow.status === 'early'
                                  ? `Opens ${joinWindow.openTimeLabel} NPT`
                                  : 'Join Closed'}
                              </span>
                            </>
                          ) : (
                            <>
                              <Coins className="w-4 h-4 text-amber-300" />
                              <span className="tabular-nums">{match.entryCoins} JOIN &gt;</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (onRefreshRosters) onRefreshRosters();
                            setRosterMatch(match);
                          }}
                          title={`View 1-${maxSlots} Joined Players`}
                          className="min-h-[44px] px-3 rounded-xl bg-[#1A1E36] hover:bg-[#232847] border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <Users className="w-4 h-4 text-indigo-300" />
                          <span className="tabular-nums">{roster.length}/{maxSlots}</span>
                        </button>
                      </div>
                    ) : (() => {
                      const roomInfo = matchRooms[match.id];
                      const resultWin = getMatchResultWindowStatus(match.time, nowDate);
                      const roomWin = getMatchRoomWindowStatus(match.time, nowDate);
                      const isRoomVisible =
                        roomWin.isUnlocked &&
                        Boolean(roomInfo && !roomInfo.locked && roomInfo.roomId && roomInfo.roomPassword);

                      return (
                        <div className="space-y-2.5 bg-[#0D0F20] border border-indigo-400/25 rounded-2xl p-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Joined · Slot #{myEntry?.slotNumber || '✓'}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (onRefreshRosters) onRefreshRosters();
                                setRosterMatch(match);
                              }}
                              className="text-[11px] font-semibold text-indigo-300 hover:text-white flex items-center gap-1"
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span>Players {roster.length}/{maxSlots}</span>
                            </button>
                          </div>

                          {/* Room ID & Password Box (Unlocks 15m before start · Joined Players Only) */}
                          <div className="rounded-xl bg-[#131629] border border-indigo-400/30 p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-indigo-300 flex items-center gap-1.5">
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>
                                  {roomInfo?.roomType
                                    ? `${roomInfo.roomType} Room ID & Password`
                                    : 'Room ID & Password (15m Before Start)'}
                                </span>
                              </span>
                              {onRefreshRooms && (
                                <button
                                  type="button"
                                  onClick={onRefreshRooms}
                                  className="text-[10px] font-semibold text-slate-400 hover:text-white flex items-center gap-1"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Sync</span>
                                </button>
                              )}
                            </div>

                            {!roomWin.isUnlocked ? (
                              <div className="rounded-lg bg-[#0D0F20] border border-amber-400/30 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-amber-200 flex items-center gap-1.5 font-medium">
                                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span>
                                    Unlocks 15m before match at{' '}
                                    <strong className="text-white">{roomWin.unlockTimeNpt} NPT</strong>
                                  </span>
                                </span>
                                <span className="font-mono font-bold text-amber-300 tabular-nums shrink-0">
                                  {formatCountdown(roomWin.secondsUntilUnlock)}
                                </span>
                              </div>
                            ) : isRoomVisible && roomInfo ? (
                              <div className="grid grid-cols-2 gap-2 text-xs pt-0.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!roomInfo.roomId) return;
                                    try {
                                      await navigator.clipboard.writeText(roomInfo.roomId);
                                      onNotify(`Room ID ${roomInfo.roomId} copied!`);
                                    } catch {
                                      onNotify(`Room ID: ${roomInfo.roomId}`);
                                    }
                                  }}
                                  className="bg-[#0D0F20] hover:bg-[#191D38] border border-white/10 rounded-lg px-2.5 py-1.5 text-left"
                                >
                                  <span className="block text-[10px] text-slate-400">ROOM ID (Tap Copy)</span>
                                  <span className="font-mono font-bold text-emerald-300 truncate block">
                                    {roomInfo.roomId}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!roomInfo.roomPassword) return;
                                    try {
                                      await navigator.clipboard.writeText(roomInfo.roomPassword);
                                      onNotify(`Room Password copied!`);
                                    } catch {
                                      onNotify(`Password: ${roomInfo.roomPassword}`);
                                    }
                                  }}
                                  className="bg-[#0D0F20] hover:bg-[#191D38] border border-white/10 rounded-lg px-2.5 py-1.5 text-left"
                                >
                                  <span className="block text-[10px] text-slate-400">PASSWORD (Tap Copy)</span>
                                  <span className="font-mono font-bold text-amber-300 truncate block">
                                    {roomInfo.roomPassword}
                                  </span>
                                </button>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-400">
                                {roomInfo?.locked
                                  ? 'Syncing unlocked Room ID & Password...'
                                  : `15m window active (${roomWin.unlockTimeNpt}–${roomWin.matchTimeNpt} NPT) · Waiting for Admin to publish Room ID & Password.`}
                              </p>
                            )}
                          </div>

                          {/* 90-Minute Play & Result Submission Timer */}
                          <div
                            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-between gap-2 border ${
                              resultWin.canSubmitResult
                                ? 'bg-indigo-500/10 border-indigo-400/25 text-indigo-200'
                                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{resultWin.shortBadge}</span>
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                              Ends {resultWin.resultDeadlineNpt} NPT
                            </span>
                          </div>

                          {outcome === 'win_submitted' ? (
                            <div className="bg-emerald-500/15 border border-emerald-400/35 rounded-xl px-3 py-2 text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                              <Trophy className="w-4 h-4 shrink-0" />
                              <span>Win Success Screenshot Submitted (1x Single-Use)</span>
                            </div>
                          ) : outcome === 'loss' ? (
                            <div className="bg-rose-500/15 border border-rose-400/35 rounded-xl px-3 py-2 text-xs font-bold text-rose-300 flex items-center gap-1.5">
                              <XCircle className="w-4 h-4 shrink-0" />
                              <span>Loss Recorded · Join any other open/upcoming match!</span>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  disabled={isBusy || !resultWin.canSubmitResult}
                                  onClick={() =>
                                    onOpenProofModal(
                                      'Match Winning',
                                      `Match #${match.id}`,
                                      String(match.perKill > 0 ? match.perKill : match.prizePool)
                                    )
                                  }
                                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                                    resultWin.canSubmitResult
                                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  <Camera className="w-3.5 h-3.5 shrink-0" />
                                  <span>Win Success</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleTriggerLoss(match)}
                                  className="min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>Loss (0 Kills)</span>
                                </button>
                              </div>
                              <p className="text-[10px] text-slate-400 text-center leading-relaxed">
                                Got kills? Tap <strong className="text-emerald-300">Win Success</strong> &amp; upload screenshot for Admin coins · 0 kills? Tap <strong className="text-rose-300">Loss</strong> (entry coins stay deducted, no refund).
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {/* 48-Slot Bordered Player Join Order Modal */}
        {rosterMatch && (() => {
          const maxSlots = Math.min(48, rosterMatch.totalPlayers || 48);
          const roster = matchRosters[rosterMatch.id] || [];
          const firstPlayer = roster[0] || null;
          const lastPlayer = roster.length > 0 ? roster[roster.length - 1] : null;
          const mySlot = roster.find((r) => r.userId === currentUserId) || null;
          const isAlreadyJoined = joinedMatchIds.includes(rosterMatch.id);
          const myOutcome = matchOutcomes[rosterMatch.id] || 'active';
          const rosterWindow = getMatchJoinWindowStatus(rosterMatch.time, nowDate);

          return (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="w-full sm:max-w-3xl bg-[#131629] border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[88vh] flex flex-col">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      {rosterMatch.title} · Players Joined ({roster.length}/{maxSlots})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Level 40+ verified players · Slot #1 First to #{maxSlots} Last
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {onRefreshRosters && (
                      <button
                        type="button"
                        onClick={onRefreshRosters}
                        className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRosterMatch(null)}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/15 text-white flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* First Joined / Last Joined / Your Slot Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-[#0D0F20] border border-emerald-500/35 rounded-2xl p-3">
                    <p className="text-[11px] font-semibold uppercase text-emerald-300">
                      First Joined (#1)
                    </p>
                    {firstPlayer ? (
                      <p className="text-sm font-bold text-white mt-0.5 truncate">
                        #1 · {firstPlayer.playerIgn}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          (Lv.{firstPlayer.playerLevel})
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 mt-0.5">Open — Be #1!</p>
                    )}
                  </div>

                  <div className="bg-[#0D0F20] border border-amber-500/35 rounded-2xl p-3">
                    <p className="text-[11px] font-semibold uppercase text-amber-300">
                      Last Joined
                    </p>
                    {lastPlayer ? (
                      <p className="text-sm font-bold text-white mt-0.5 truncate">
                        #{lastPlayer.slotNumber} · {lastPlayer.playerIgn}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          (Lv.{lastPlayer.playerLevel})
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 mt-0.5">No players joined yet</p>
                    )}
                  </div>

                  <div className="bg-[#0D0F20] border border-indigo-400/35 rounded-2xl p-3">
                    <p className="text-[11px] font-semibold uppercase text-indigo-300">
                      Your Join Number
                    </p>
                    {mySlot ? (
                      <p className="text-sm font-bold text-white mt-0.5 tabular-nums">
                        Slot #{mySlot.slotNumber} / {maxSlots} ({mySlot.playerIgn})
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 mt-0.5">
                        Not joined (Next: #{roster.length + 1})
                      </p>
                    )}
                  </div>
                </div>

                {/* 48-Slot Numbered Border Grid */}
                <div className="flex-1 overflow-y-auto pr-1">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {Array.from({ length: maxSlots }, (_, i) => i + 1).map((slotNum) => {
                      const entry = roster.find((r) => r.slotNumber === slotNum);
                      const isFirst = Boolean(entry && slotNum === 1);
                      const isLast = Boolean(entry && lastPlayer && slotNum === lastPlayer.slotNumber);
                      const isMine = Boolean(entry && entry.userId === currentUserId);

                      return (
                        <div
                          key={slotNum}
                          className={`rounded-2xl p-2.5 border transition-colors ${
                            isMine
                              ? 'bg-[#6D5DF6]/20 border-[#8375FF]'
                              : isFirst
                              ? 'bg-emerald-500/12 border-emerald-400/55'
                              : isLast
                              ? 'bg-amber-500/12 border-amber-400/55'
                              : entry
                              ? 'bg-[#0D0F20] border-indigo-400/35'
                              : 'bg-[#0D0F20]/60 border-dashed border-white/15'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold font-mono tabular-nums ${
                                isMine
                                  ? 'bg-[#6D5DF6] text-white'
                                  : isFirst
                                  ? 'bg-emerald-500 text-slate-950'
                                  : isLast
                                  ? 'bg-amber-400 text-slate-950'
                                  : entry
                                  ? 'bg-indigo-500/25 text-indigo-200'
                                  : 'bg-white/5 text-slate-400'
                              }`}
                            >
                              #{slotNum}
                            </span>

                            {isMine ? (
                              <span className="text-[10px] font-bold text-indigo-200">YOU</span>
                            ) : isFirst ? (
                              <span className="text-[10px] font-bold text-emerald-300">1ST</span>
                            ) : isLast ? (
                              <span className="text-[10px] font-bold text-amber-300">LAST</span>
                            ) : (
                              <span className="text-[10px] text-slate-500">
                                {entry ? entry.joinedAt : 'Open'}
                              </span>
                            )}
                          </div>

                          {entry ? (
                            <div className="mt-2 flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 rounded-lg overflow-hidden bg-white/5 border border-white/10 shrink-0 flex items-center justify-center">
                                {entry.playerAvatarUrl ? (
                                  <img
                                    src={entry.playerAvatarUrl}
                                    alt={entry.playerIgn}
                                    onError={(ev) => {
                                      ev.currentTarget.style.display = 'none';
                                    }}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <UserCheck className="w-4 h-4 text-indigo-300" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-white truncate px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                                  {entry.playerIgn}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate font-mono mt-0.5">
                                  UID {entry.playerUid}
                                </p>
                                <p className="text-[10px] text-emerald-300 font-semibold tabular-nums">
                                  Lv.{entry.playerLevel} · ❤️{entry.playerLikes}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-2.5 text-[11px] text-slate-500">Empty Slot #{slotNum}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {!isAlreadyJoined && roster.length < maxSlots && (
                  <button
                    type="button"
                    disabled={!rosterWindow.canJoin}
                    onClick={() => {
                      const target = rosterMatch;
                      setRosterMatch(null);
                      openJoiningMatch(target);
                    }}
                    className={`w-full min-h-[46px] rounded-xl text-sm font-bold ${
                      rosterWindow.canJoin
                        ? 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
                        : 'bg-white/5 text-slate-400 border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    {rosterWindow.canJoin
                      ? `Join Now & Claim Slot #${roster.length + 1} (${rosterMatch.entryCoins} Coins)`
                      : rosterWindow.detailMessage}
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // Main Play Hub View
  const currentSlide = PROMO_SLIDES[promoIndex];

  return (
    <div className="space-y-6">
      {/* Live Nepal Time Header + Important Notice Ticker */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="bg-[#131629] border border-emerald-500/30 rounded-2xl px-3.5 py-2.5 flex items-center justify-between sm:justify-start gap-2.5 shrink-0">
          <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="text-xs">
            <span className="text-slate-400 mr-1.5">Nepal Time (NPT):</span>
            <span className="font-mono font-bold text-emerald-300 tabular-nums">
              {nepalNow.formattedTime}
            </span>
          </div>
        </div>

        <div className="bg-[#1A1530] border border-amber-500/25 rounded-2xl px-3.5 py-2.5 flex items-center gap-3 overflow-hidden flex-1">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="overflow-hidden flex-1">
            <div className="animate-marquee text-xs font-medium text-amber-200/95">
              <span className="mr-12">
                Important Notice: Match Join &amp; Room ID/Password Open 15 Minutes Before Scheduled Nepal Time · Level 40+ Required · Multiple Accounts Prohibited · Do NOT pay via NMB Bank on QR deposits.
              </span>
              <span className="mr-12">
                Important Notice: Match Join &amp; Room ID/Password Open 15 Minutes Before Scheduled Nepal Time · Level 40+ Required · Multiple Accounts Prohibited · Do NOT pay via NMB Bank on QR deposits.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Animated Hero Banner Carousel */}
      <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#131629] min-h-[190px] sm:min-h-[220px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="relative h-52 sm:h-60 w-full"
          >
            <ResilientImage
              src={currentSlide.image}
              alt={currentSlide.title}
              fallbackTitle={currentSlide.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#090A16]/95 via-[#090A16]/75 to-transparent" />
            <div className="absolute inset-0 p-5 sm:p-7 flex flex-col justify-end max-w-xl">
              <span className="text-xs font-semibold text-indigo-300">{currentSlide.kicker}</span>
              <h2 className="text-xl sm:text-2xl font-bold text-white mt-1 text-balance">
                {currentSlide.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                {currentSlide.subtitle}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
          {PROMO_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setPromoIndex(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === promoIndex ? 'w-6 bg-[#6D5DF6]' : 'w-2 bg-white/30 hover:bg-white/60'
              }`}
            />
          ))}
        </div>
      </div>

      {/* MY MATCHES */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">MY MATCHES</h2>
            <p className="text-xs text-slate-400">Your Tournaments Journey</p>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">{joinedMatches.length} Joined</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setMyMatchesFilter('ongoing');
              setShowMyMatchesSheet(true);
            }}
            className="min-h-[82px] bg-[#131629] hover:bg-[#1A1E36] border border-white/8 rounded-2xl p-3 flex flex-col items-center justify-center gap-2 transition-colors"
          >
            <Gamepad2 className="w-5 h-5 text-rose-500" />
            <span className="text-xs font-semibold text-white">Ongoing</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMyMatchesFilter('upcoming');
              setShowMyMatchesSheet(true);
            }}
            className="min-h-[82px] bg-[#131629] hover:bg-[#1A1E36] border border-white/8 rounded-2xl p-3 flex flex-col items-center justify-center gap-2 transition-colors"
          >
            <CalendarClock className="w-5 h-5 text-rose-500" />
            <span className="text-xs font-semibold text-white">Upcoming</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenProofModal('Match Winning', 'Match #9486', '1343.52')}
            className="min-h-[82px] bg-[#131629] hover:bg-[#1A1E36] border border-white/8 rounded-2xl p-3 flex flex-col items-center justify-center gap-2 transition-colors"
          >
            <Trophy className="w-5 h-5 text-rose-500" />
            <span className="text-xs font-semibold text-white">Claim Winning</span>
          </button>
        </div>
      </section>

      {/* FEATURED LUCKY DRAW & TAP-TAP LIKE 1v1 DUEL */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {(() => {
          const activeDraw = luckyDraw?.activeRound;
          const isSpinning = activeDraw?.status === 'spinning';
          const joinedCount = activeDraw?.participants.length ?? 0;
          const maxMembers = activeDraw?.maxPlayers ?? 48;
          return (
            <button
              type="button"
              onClick={() => setShowLuckyDraw(true)}
              className="w-full text-left bg-[#131629] border border-amber-400/45 hover:border-amber-300 rounded-3xl overflow-hidden shadow-lg transition-all group flex flex-col justify-between"
            >
              <div className="bg-[#0B0D1C]">
                <img
                  src={APP_ASSETS.luckyDrawLogo}
                  alt="Lucky Draw — Try Your Luck"
                  className="w-full h-auto block object-contain"
                />
              </div>
              <div className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>{activeDraw ? activeDraw.title : 'Daily Lucky Draw (20 / 10 / 5)'}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        isSpinning
                          ? 'bg-amber-400/25 text-amber-200 animate-pulse'
                          : 'bg-emerald-500/20 text-emerald-200'
                      }`}
                    >
                      {isSpinning
                        ? 'LIVE SPINNING NOW'
                        : activeDraw?.status === 'open'
                        ? `ENTRY ₹${activeDraw.entryCoins} → WIN ₹${activeDraw.prizeCoins}`
                        : '3 DAILY DRAWS'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Joined: <strong className="text-white tabular-nums">{joinedCount}/{maxMembers}</strong> · Daily Joins: <strong className="text-amber-300 tabular-nums">{luckyDraw?.userJoinedTodayCount ?? 0}/3</strong> · Auto Withdrawable Winning Coins
                  </p>
                </div>
                <span className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shrink-0">
                  <span>{isSpinning ? 'Watch Live Spin' : 'Enter Lucky Draw'}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          );
        })()}

        {(() => {
          const tiers = tapTap?.tiers || [
            { tierIndex: 1 as const, entryCoins: 30, prizeCoins: 50, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
            { tierIndex: 2 as const, entryCoins: 50, prizeCoins: 90, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
            { tierIndex: 3 as const, entryCoins: 70, prizeCoins: 130, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
            { tierIndex: 4 as const, entryCoins: 100, prizeCoins: 190, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
          ];
          const liveCount = tapTap?.liveMatches?.length ?? (tapTap?.liveMatch ? 1 : 0);
          const readyCount = tapTap?.readyMatches?.length ?? (tapTap?.readyMatch ? 1 : 0);
          const waitingPlayersTotal = tiers.reduce(
            (sum, t) => sum + (t.openMatch?.players.length ?? 0),
            0
          );
          const isBattling = liveCount > 0;
          const isReadyForStart = readyCount > 0;
          return (
            <button
              type="button"
              onClick={() => setShowTapTap(true)}
              className="w-full text-left bg-gradient-to-br from-[#231036] via-[#171235] to-[#131629] border border-rose-400/45 hover:border-rose-300 rounded-3xl overflow-hidden shadow-lg transition-all flex flex-col justify-between p-4 sm:p-5 gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center shadow-lg shadow-rose-950/60 shrink-0">
                      <Heart className="w-6 h-6 text-white fill-white" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-extrabold text-white">
                          Tap-Tap Like 1v1 Duel
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                            isBattling
                              ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                              : isReadyForStart
                              ? 'bg-emerald-500/25 text-emerald-200 animate-pulse'
                              : waitingPlayersTotal > 0
                              ? 'bg-amber-400/25 text-amber-200 animate-pulse'
                              : 'bg-emerald-500/20 text-emerald-200'
                          }`}
                        >
                          {isBattling
                            ? 'LIVE 60s BATTLE'
                            : isReadyForStart
                            ? `${readyCount} READY · ADMIN START`
                            : waitingPlayersTotal > 0
                            ? `${waitingPlayersTotal} WAITING IN LOBBY`
                            : '60 SEC · VOICE MIC'}
                        </span>
                      </div>
                      <p className="text-xs text-rose-200 mt-0.5">
                        2/2 Ready Gate · Both-Tap 60s Timer · 5m Draw Refund · Voice Chat Mic
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  {tiers.map((t) => {
                    const joined = t.openMatch?.players.length ?? 0;
                    return (
                      <div
                        key={t.entryCoins}
                        className="bg-black/30 border border-white/10 rounded-xl py-2 px-2"
                      >
                        <p className="text-[10px] text-slate-400 font-bold">
                          Entry ₹{t.entryCoins}
                        </p>
                        <p className="text-sm font-extrabold text-emerald-300 tabular-nums">
                          Win ₹{t.prizeCoins}
                        </p>
                        <p className="text-[9px] text-amber-200/90 font-semibold mt-0.5">
                          {t.liveMatch
                            ? 'LIVE'
                            : t.readyMatch
                            ? '2/2 READY'
                            : `${joined}/2 Joined`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
                <p className="text-xs text-slate-300">
                  Mode: <strong className="text-emerald-300">Unlimited 1v1 + Voice Mic</strong> · Duration:{' '}
                  <strong className="text-amber-300">60 Sec</strong>
                </p>
                <span className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0">
                  <span>
                    {isBattling
                      ? 'Open Live Duel'
                      : isReadyForStart && currentUser.isMainAdmin
                      ? 'Start Tap-Tap'
                      : 'Play Tap-Tap'}
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          );
        })()}
      </section>

      {/* LIVE WATCH-ONLY TOURNAMENT SCREEN SHARE & ELIMINATION FEED */}
      {(joinedMatches.length > 0 || tournamentScreens.length > 0 || tournamentEvents.length > 0) && (
        <section className="bg-[#131629] border border-sky-400/35 rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Eye className="w-5 h-5 text-sky-300" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold text-white">
                    Live Tournament Screen Feed (Watch Only)
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-bold">
                    हेर्न मात्र मिल्ने · Read Only
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Joined players auto-stream gameplay screens here. Spectators can only watch live without controls.
                </p>
              </div>
            </div>

            {joinedMatches.length > 0 && onStartScreenShare && onStopScreenShare && (
              <button
                type="button"
                onClick={() =>
                  isSharingMyScreen
                    ? onStopScreenShare()
                    : onStartScreenShare(joinedMatches[0].id)
                }
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 ${
                  isSharingMyScreen
                    ? 'bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/50 text-rose-200'
                    : 'bg-sky-600 hover:bg-sky-500 text-white'
                }`}
              >
                <MonitorPlay className="w-4 h-4" />
                <span>
                  {isSharingMyScreen
                    ? `Stop Sharing (#${sharingMatchId || joinedMatches[0].id})`
                    : `Share Screen (#${joinedMatches[0].id})`}
                </span>
              </button>
            )}
          </div>

          {tournamentScreens.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {tournamentScreens.map((feed) => (
                <div
                  key={`${feed.matchId}-${feed.userId}`}
                  className="bg-[#0B0D1D] border border-white/10 rounded-2xl overflow-hidden"
                >
                  <div className="px-3 py-2 flex items-center justify-between gap-2 bg-black/40 border-b border-white/8 text-[11px]">
                    <span className="font-bold text-white truncate">
                      {feed.playerIgn || feed.username} (@{feed.username})
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold text-[9px] shrink-0">
                      LIVE · WATCH ONLY
                    </span>
                  </div>
                  <div className="relative aspect-video bg-black">
                    <img
                      src={feed.frameDataUrl}
                      alt={`${feed.playerIgn} live screen`}
                      className="w-full h-full object-contain pointer-events-none select-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {tournamentEvents.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                <Skull className="w-3.5 h-3.5" />
                <span>Live Eliminations &amp; Auto Per-Kill Rewards</span>
              </p>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {tournamentEvents.slice(0, 8).map((ev) => (
                  <div
                    key={ev.id}
                    className="bg-[#0D0F20] border border-rose-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="text-rose-200 font-semibold truncate">
                        <strong>{ev.eliminatedName}</strong> eliminated &amp; removed from{' '}
                        <span className="text-white">{ev.matchTitle}</span>
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {ev.killerName && ev.creditedCoins > 0
                          ? `Killer: ${ev.killerName} · +₹${ev.creditedCoins.toFixed(2)} (${ev.killsDelta} Kill) auto-credited`
                          : `Out of Tournament Border · ${ev.timestamp}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* EXCLUSIVE LIVE: TOURNAMENT | CHALLENGES */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">EXCLUSIVE LIVE</h2>
            <p className="text-xs text-slate-400">
              Level 40+ Required · Join &amp; Room ID Open 15m Before Match (NPT)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#131629] border border-white/8 rounded-xl sm:w-72">
            <button
              type="button"
              onClick={() => setLiveTab('tournament')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                liveTab === 'tournament'
                  ? 'bg-[#6D5DF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              TOURNAMENT
            </button>
            <button
              type="button"
              onClick={() => setLiveTab('challenges')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                liveTab === 'challenges'
                  ? 'bg-[#6D5DF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              CHALLENGES
            </button>
          </div>
        </div>

        {liveTab === 'tournament' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {TOURNAMENT_CATEGORIES.map((cat) => (
              <motion.button
                key={cat.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => handleOpenCategory(cat.id)}
                className="group relative bg-[#131629] border border-white/8 hover:border-indigo-400/50 rounded-2xl overflow-hidden text-left transition-colors"
              >
                <div className="aspect-square w-full overflow-hidden bg-[#0D0F20]">
                  <ResilientImage
                    src={cat.image}
                    alt={cat.title}
                    fallbackTitle={cat.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-1">
                    <h3 className="text-sm font-bold text-white truncate">{cat.title}</h3>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{cat.subtitle}</p>
                </div>
              </motion.button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {CHALLENGE_CATEGORIES.map((ch) => (
              <button
                key={ch.id}
                type="button"
                aria-disabled={Boolean(ch.comingSoon)}
                onClick={() => {
                  if (ch.comingSoon) {
                    onNotify(`${ch.title} is Coming Soon — currently locked!`);
                    return;
                  }
                  handleOpenCategory('per-kill');
                }}
                className={`group relative bg-[#131629] border rounded-2xl overflow-hidden text-left transition-colors ${
                  ch.comingSoon
                    ? 'border-white/8 opacity-85 cursor-not-allowed'
                    : 'border-white/8 hover:border-indigo-400/50'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden">
                  <ResilientImage
                    src={ch.image}
                    alt={ch.title}
                    fallbackTitle={ch.title}
                    className={`w-full h-full object-cover ${
                      ch.comingSoon
                        ? 'grayscale-[35%] brightness-75'
                        : 'group-hover:scale-105 transition-transform duration-300'
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#131629] via-black/35 to-transparent" />
                  {ch.comingSoon && (
                    <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-1.5 p-2">
                      <Lock className="w-5 h-5 text-amber-300" />
                      <span className="text-xs sm:text-sm font-extrabold text-white tracking-wider uppercase text-center">
                        COMING SOON
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-1.5">
                    <h3 className="text-sm font-bold text-amber-300 truncate">{ch.title}</h3>
                    {ch.comingSoon && (
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">
                    {ch.comingSoon ? 'Coming Soon · Locked' : ch.bannerTag || ch.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Share, WhatsApp Customer Support & Social Icons */}
      <section className="space-y-3.5">
        {supportConfig?.whatsappUrl ? (
          <a
            href={supportConfig.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[50px] px-4 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/45 text-white text-sm font-bold flex items-center justify-between gap-3 transition-colors"
          >
            <span className="flex items-center gap-3 min-w-0">
              <img
                src={APP_ASSETS.whatsappLogo}
                alt="WhatsApp Support"
                className="w-8 h-8 rounded-xl object-cover border border-emerald-400/50 shrink-0"
              />
              <span className="truncate">WhatsApp Customer Support</span>
            </span>
            <span className="text-xs font-semibold text-emerald-300 shrink-0">Chat Now &gt;</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() =>
              onNotify('WhatsApp Customer Support link can be set by Admin inside Admin Review.')
            }
            className="w-full min-h-[50px] px-4 rounded-2xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-400/35 text-white text-sm font-bold flex items-center justify-between gap-3 transition-colors"
          >
            <span className="flex items-center gap-3 min-w-0">
              <img
                src={APP_ASSETS.whatsappLogo}
                alt="WhatsApp Support"
                className="w-8 h-8 rounded-xl object-cover border border-emerald-400/50 shrink-0"
              />
              <span className="truncate">WhatsApp Customer Support</span>
            </span>
            <span className="text-xs font-semibold text-emerald-300 shrink-0">24/7 Help</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleShareReferral}
          className="w-full min-h-[46px] rounded-xl bg-slate-500/35 hover:bg-slate-500/45 border border-white/10 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
          <Copy className="w-3.5 h-3.5 text-slate-300" />
        </button>

        <div className="flex items-center justify-center gap-5">
          {supportConfig?.whatsappUrl ? (
            <a
              href={supportConfig.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp Customer Support"
              className="w-11 h-11 rounded-2xl overflow-hidden border border-emerald-400/50 flex items-center justify-center hover:scale-105 transition-transform"
            >
              <img
                src={APP_ASSETS.whatsappLogo}
                alt="WhatsApp"
                className="w-full h-full object-cover"
              />
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => onNotify('Follow @npgaming on Instagram')}
            className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white flex items-center justify-center"
            aria-label="Instagram"
          >
            <Camera className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onNotify('Message NP Gaming Tournament on Messenger')}
            className="w-11 h-11 rounded-2xl bg-indigo-500 text-white flex items-center justify-center"
            aria-label="Messenger"
          >
            <MessageCircle className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onNotify('Watch NP Gaming Tournament highlights on YouTube')}
            className="w-11 h-11 rounded-2xl bg-red-600 text-white flex items-center justify-center"
            aria-label="YouTube"
          >
            <Youtube className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* My Matches Modal Sheet (Win Success -> screenshot & auto-leave, Loss -> auto-leave) */}
      {showMyMatchesSheet && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-[#131629] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white capitalize">
                My {myMatchesFilter} Matches
              </h3>
              <button
                type="button"
                onClick={() => setShowMyMatchesSheet(false)}
                className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300"
              >
                Close
              </button>
            </div>

            {joinedMatches.filter((m) =>
              myMatchesFilter === 'all' ? true : m.status === myMatchesFilter
            ).length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No {myMatchesFilter} matches joined yet.
              </div>
            ) : (
              <div className="space-y-3">
                {joinedMatches
                  .filter((m) => (myMatchesFilter === 'all' ? true : m.status === myMatchesFilter))
                  .map((m) => {
                    const mRoster = matchRosters[m.id] || [];
                    const mySlot = mRoster.find((r) => r.userId === currentUserId);
                    const outcome = matchOutcomes[m.id] || 'active';
                    const isBusy = busyMatchId === m.id;
                    const mRoom = matchRooms[m.id];
                    const mResultWin = getMatchResultWindowStatus(m.time, nowDate);
                    const mRoomWin = getMatchRoomWindowStatus(m.time, nowDate);
                    const mRoomUnlocked =
                      mRoomWin.isUnlocked &&
                      Boolean(mRoom && !mRoom.locked && mRoom.roomId && mRoom.roomPassword);

                    return (
                      <div
                        key={m.id}
                        className="bg-[#0D0F20] border border-white/8 rounded-2xl p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {m.title}{' '}
                              {mySlot && (
                                <span className="text-xs font-bold text-emerald-300">
                                  (Slot #{mySlot.slotNumber})
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                              {m.mode} · {m.map} · {m.time.toUpperCase()} NPT · {mRoster.length}/{Math.min(48, m.totalPlayers || 48)} joined
                            </p>
                          </div>
                        </div>

                        {/* Room ID & Password (Unlocks 15m before start · Joined Players Only) */}
                        <div className="rounded-xl bg-[#131629] border border-indigo-400/25 p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-indigo-300 flex items-center gap-1.5">
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>{mRoom?.roomType || 'Match'} Room ID &amp; Password</span>
                            </span>
                            <span className="text-[10px] text-slate-400">{mResultWin.shortBadge}</span>
                          </div>
                          {!mRoomWin.isUnlocked ? (
                            <div className="rounded-lg bg-[#0D0F20] border border-amber-400/30 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-amber-200 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>
                                  Unlocks 15m before match at <strong className="text-white">{mRoomWin.unlockTimeNpt} NPT</strong>
                                </span>
                              </span>
                              <span className="font-mono font-bold text-amber-300 tabular-nums shrink-0">
                                {formatCountdown(mRoomWin.secondsUntilUnlock)}
                              </span>
                            </div>
                          ) : mRoomUnlocked && mRoom ? (
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-[#0D0F20] border border-white/10 rounded-lg px-2.5 py-1.5">
                                <span className="block text-[10px] text-slate-400">ROOM ID</span>
                                <span className="font-mono font-bold text-emerald-300">{mRoom.roomId}</span>
                              </div>
                              <div className="bg-[#0D0F20] border border-white/10 rounded-lg px-2.5 py-1.5">
                                <span className="block text-[10px] text-slate-400">PASSWORD</span>
                                <span className="font-mono font-bold text-amber-300">{mRoom.roomPassword}</span>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400">
                              Room ID &amp; Password will appear here once Admin publishes it ({mRoomWin.unlockTimeNpt}–{mRoomWin.matchTimeNpt} NPT).
                            </p>
                          )}
                        </div>

                        {outcome === 'win_submitted' ? (
                          <div className="bg-emerald-500/15 border border-emerald-400/35 rounded-xl px-3 py-2 text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                            <Trophy className="w-4 h-4" />
                            <span>Win Success Screenshot Submitted (1x Single-Use)</span>
                          </div>
                        ) : outcome === 'loss' ? (
                          <div className="bg-rose-500/15 border border-rose-400/35 rounded-xl px-3 py-2 text-xs font-bold text-rose-300 flex items-center gap-1.5">
                            <XCircle className="w-4 h-4" />
                            <span>Loss Recorded · You can join other open/upcoming matches!</span>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                disabled={isBusy || !mResultWin.canSubmitResult}
                                onClick={() => {
                                  setShowMyMatchesSheet(false);
                                  onOpenProofModal(
                                    'Match Winning',
                                    `Match #${m.id}`,
                                    String(m.perKill > 0 ? m.perKill : m.prizePool)
                                  );
                                }}
                                className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                                  mResultWin.canSubmitResult
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                <Camera className="w-3.5 h-3.5 shrink-0" />
                                <span>Win Success</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTriggerLoss(m)}
                                className="min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Loss (0 Kills)</span>
                              </button>
                            </div>
                            <p className="text-[10px] text-slate-400 text-center">
                              Win Success: Upload kills screenshot (Admin adds coins) · Loss: 0 kills (no coin refund).
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
