import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Camera,
  Coins,
  Gamepad2,
  Globe,
  MessageCircle,
  Plus,
  ShoppingCart,
  User,
} from 'lucide-react';
import {
  APP_ASSETS,
  DEFAULT_WHATSAPP_SUPPORT_URL,
  INITIAL_MATCHES,
} from './data/appData';
import {
  AdminNotificationItem,
  AdminOverviewData,
  AdminRole,
  AppLanguage,
  AppTab,
  DiamondOrder,
  DiamondPackage,
  DirectMessageItem,
  LuckyDrawState,
  MatchItem,
  MatchRoomInfo,
  MatchRosterEntry,
  MessengerCallSession,
  MessengerContact,
  PendingIncomingCall,
  ProofCategory,
  RequiredPermissionsSnapshot,
  ScreenshotProof,
  SupportConfig,
  TapTapRtcSignalMessage,
  TapTapState,
  TapTapVoiceChunkMessage,
  TournamentLiveEvent,
  TournamentScreenFeed,
  UserProfile,
  WalletTransaction,
} from './types';
import { ResilientImage } from './components/ResilientImage';
import { AuthGateView } from './components/AuthGateView';
import {
  FreeFireLookupResult,
  JoinMatchDetails,
  PlayArenaView,
} from './components/PlayArenaView';
import { TopUpStoreView } from './components/TopUpStoreView';
import { WalletProofView } from './components/WalletProofView';
import { AccountAuthView } from './components/AccountAuthView';
import { ProofModal, ProofSubmissionPayload } from './components/ProofModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  evaluateDevicePermissions,
  MobilePermissionsModal,
} from './components/MobilePermissionsModal';
import { FoldableOverlayHUD } from './components/FoldableOverlayHUD';
import { AdminNotificationsModal } from './components/AdminNotificationsModal';
import { MessengerView } from './components/MessengerView';
import { CallRtcPacket, CallVoicePacket, VoiceCallModal } from './components/VoiceCallModal';
import {
  clearSessionTokenOnly,
  getAllSealedVaults,
  getCachedUserSnapshot,
  getSavedSessionToken,
  getSavedSessionTokenAsync,
  saveCachedUserSnapshot,
  saveSealedVault,
  saveSessionCredentials,
} from './utils/vaultStorage';
import {
  playEliminationSoundEffect,
  unlockAudioContext,
} from './utils/voiceAlerts';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [adminUnlockToken, setAdminUnlockToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [orders, setOrders] = useState<DiamondOrder[]>([]);
  const [proofs, setProofs] = useState<ScreenshotProof[]>([]);
  const [adminProofs, setAdminProofs] = useState<ScreenshotProof[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverviewData | null>(null);
  const [supportConfig, setSupportConfig] = useState<SupportConfig>({
    whatsappUrl: DEFAULT_WHATSAPP_SUPPORT_URL,
    whatsappDisplay: DEFAULT_WHATSAPP_SUPPORT_URL,
  });
  const [matchRosters, setMatchRosters] = useState<Record<string, MatchRosterEntry[]>>({});
  const [matchRooms, setMatchRooms] = useState<Record<string, MatchRoomInfo>>({});
  const [luckyDraw, setLuckyDraw] = useState<LuckyDrawState | null>(null);
  const [tapTap, setTapTap] = useState<TapTapState | null>(null);
  const tapTapWsRef = useRef<WebSocket | null>(null);
  const tapTapRtcListenersRef = useRef<Set<(msg: TapTapRtcSignalMessage) => void>>(new Set());
  const tapTapVoiceListenersRef = useRef<Set<(msg: TapTapVoiceChunkMessage) => void>>(new Set());

  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const [walletInitialSubView, setWalletInitialSubView] = useState<
    'overview' | 'add' | 'withdraw' | 'transfer' | 'proofs' | 'admin'
  >('overview');
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [matches] = useState<MatchItem[]>(INITIAL_MATCHES);

  // Real-Time 1v1 Messenger & Voice Call state
  const [messengerContacts, setMessengerContacts] = useState<MessengerContact[]>([]);
  const [selectedMessengerPeerId, setSelectedMessengerPeerId] = useState<string | null>(null);
  const [messengerThreads, setMessengerThreads] = useState<Record<string, DirectMessageItem[]>>({});
  const [messengerUnreadCount, setMessengerUnreadCount] = useState(0);
  const [loadingMessengerThread, setLoadingMessengerThread] = useState(false);
  const [typingUserIds, setTypingUserIds] = useState<Record<string, boolean>>({});
  const [activeVoiceCall, setActiveVoiceCall] = useState<MessengerCallSession | null>(null);
  const messengerWsRef = useRef<WebSocket | null>(null);
  const selectedPeerRef = useRef<string | null>(null);
  const activeTabRef = useRef<AppTab>('play');
  const callRtcListenersRef = useRef<Set<(pkt: CallRtcPacket) => void>>(new Set());
  const callVoiceListenersRef = useRef<Set<(pkt: CallVoicePacket) => void>>(new Set());
  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const [proofModalConfig, setProofModalConfig] = useState<{
    open: boolean;
    category: ProofCategory;
    ref: string;
    amount: string;
  }>({
    open: false,
    category: 'Payment Deposit',
    ref: '',
    amount: '',
  });

  const [toast, setToast] = useState<string | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() => {
    return Boolean(getSavedSessionToken());
  });
  const [authInitialMode, setAuthInitialMode] = useState<'register' | 'login'>(() => {
    try {
      return localStorage.getItem('np_gaming_last_identifier') ? 'login' : 'register';
    } catch {
      return 'register';
    }
  });
  const [lastIdentifier, setLastIdentifier] = useState<string>(() => {
    try {
      return localStorage.getItem('np_gaming_last_identifier') || '';
    } catch {
      return '';
    }
  });
  const [logoutPreservedMsg, setLogoutPreservedMsg] = useState<string | null>(null);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [permissionsSnapshot, setPermissionsSnapshot] = useState<RequiredPermissionsSnapshot>({
    notifications: 'prompt',
    microphone: 'prompt',
    camera: 'prompt',
    overlayScreen: 'prompt',
    storage: 'prompt',
    allGranted: false,
  });
  const [permissionsChecked, setPermissionsChecked] = useState(false);

  // Live Tournament Watch-Only Screen Share & Real-Time Eliminations
  const [tournamentScreens, setTournamentScreens] = useState<TournamentScreenFeed[]>([]);
  const [tournamentEvents, setTournamentEvents] = useState<TournamentLiveEvent[]>([]);
  const [latestEliminationEvent, setLatestEliminationEvent] =
    useState<TournamentLiveEvent | null>(null);
  const [isSharingMyScreen, setIsSharingMyScreen] = useState(false);
  const [sharingMatchId, setSharingMatchId] = useState<string | null>(null);
  const tournamentWsRef = useRef<WebSocket | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const seenTournEventIdsRef = useRef<Set<string>>(new Set());
  const openWelcomePlayedRef = useRef(false);

  // Strictly Main Admin (sagartmagar05@gmail.com) live notifications
  const [adminNotifications, setAdminNotifications] = useState<AdminNotificationItem[]>([]);
  const [adminUnreadCount, setAdminUnreadCount] = useState(0);
  const [showAdminNotifsModal, setShowAdminNotifsModal] = useState(false);
  const [liveOwnerAlert, setLiveOwnerAlert] = useState<AdminNotificationItem | null>(null);
  const adminNotifWsRef = useRef<WebSocket | null>(null);
  const seenAdminNotifIdsRef = useRef<Set<string>>(new Set());
  const [deviceNotifPermission, setDeviceNotifPermission] = useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  useEffect(() => {
    let mounted = true;
    const syncPerms = async () => {
      const snap = await evaluateDevicePermissions();
      if (mounted) {
        setPermissionsSnapshot(snap);
        setPermissionsChecked(true);
      }
    };
    void syncPerms();

    const handleGestureUnlock = () => {
      unlockAudioContext();
    };
    window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { passive: true });
    return () => {
      mounted = false;
      window.removeEventListener('pointerdown', handleGestureUnlock);
      window.removeEventListener('keydown', handleGestureUnlock);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchAdminData = useCallback(
    async (authToken: string, unlockToken?: string | null) => {
      const effectiveUnlock = unlockToken ?? adminUnlockToken;
      if (!effectiveUnlock) return;
      try {
        const [proofsRes, overviewRes] = await Promise.all([
          fetch('/api/admin/proofs', {
            headers: {
              Authorization: `Bearer ${authToken}`,
              'X-Admin-Unlock': effectiveUnlock,
            },
          }),
          fetch('/api/admin/overview', {
            headers: {
              Authorization: `Bearer ${authToken}`,
              'X-Admin-Unlock': effectiveUnlock,
            },
          }),
        ]);
        if (proofsRes.status === 403 || overviewRes.status === 403) {
          setAdminUnlockToken(null);
          setAdminProofs([]);
          setAdminOverview(null);
          try {
            const meRes = await fetch('/api/me', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${authToken}` },
            });
            if (meRes.ok) {
              const meData = await meRes.json();
              if (meData.user) {
                const meUser = meData.user as UserProfile;
                setUser((prev) => {
                  if (prev?.isAdmin && !meUser.isAdmin) {
                    setWalletInitialSubView('overview');
                    showToast('Your Third Admin access was removed by Main Admin.');
                  }
                  return meUser;
                });
              }
            }
          } catch {
            // Ignore transient refresh errors
          }
          return;
        }
        if (proofsRes.ok) {
          const data = (await proofsRes.json()) as { proofs?: ScreenshotProof[] };
          if (Array.isArray(data.proofs)) {
            setAdminProofs(data.proofs);
          }
        }
        if (overviewRes.ok) {
          const ov = (await overviewRes.json()) as AdminOverviewData;
          setAdminOverview(ov);
          if (ov.supportConfig) {
            setSupportConfig(ov.supportConfig);
          }
        }
      } catch {
        // Ignore transient network errors
      }
    },
    [adminUnlockToken]
  );

  const fetchMatchRosters = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/matches/rosters', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        matchRosters?: Record<string, MatchRosterEntry[]>;
      };
      if (data.matchRosters) {
        setMatchRosters(data.matchRosters);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchMatchRooms = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/matches/rooms', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        matchRooms?: Record<string, MatchRoomInfo>;
      };
      if (data.matchRooms) {
        setMatchRooms(data.matchRooms);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchLuckyDraw = useCallback(
    async (authToken: string) => {
      try {
        const res = await fetch('/api/lucky-draw', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as LuckyDrawState;
        setLuckyDraw((prev) => {
          const prevSpinningId = prev?.rounds?.find((r) => r.status === 'spinning')?.id;
          const nowCompleted =
            prevSpinningId &&
            data.rounds?.some((r) => r.id === prevSpinningId && r.status === 'completed');
          if (nowCompleted) {
            void fetch('/api/me', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${authToken}` },
            })
              .then(async (meRes) => {
                if (!meRes.ok) return;
                const meData = await meRes.json();
                if (meData.user) {
                  setUser(meData.user as UserProfile);
                  if (Array.isArray(meData.transactions)) {
                    setTransactions(meData.transactions as WalletTransaction[]);
                  }
                }
              })
              .catch(() => {});
          }
          return data;
        });
      } catch {
        // Ignore transient network errors
      }
    },
    []
  );

  const syncAfterTapTapCompletion = useCallback(
    (authToken: string, prevState: TapTapState | null, nextState: TapTapState): TapTapState => {
      const prevLiveId = prevState?.liveMatch?.id;
      const justFinishedLive =
        Boolean(prevLiveId) &&
        nextState.lastCompletedMatch?.id === prevLiveId &&
        nextState.lastCompletedMatch?.status === 'completed';

      if (justFinishedLive) {
        void fetch('/api/me', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${authToken}` },
        })
          .then(async (meRes) => {
            if (!meRes.ok) return;
            const meData = await meRes.json();
            if (meData.user) {
              setUser(meData.user as UserProfile);
              if (Array.isArray(meData.transactions)) {
                setTransactions(meData.transactions as WalletTransaction[]);
              }
            }
          })
          .catch(() => {});
      }
      return nextState;
    },
    []
  );

  const fetchTapTap = useCallback(
    async (authToken: string) => {
      try {
        const res = await fetch('/api/taptap', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as TapTapState;
        setTapTap((prev) => syncAfterTapTapCompletion(authToken, prev, data));
      } catch {
        // Ignore transient network errors
      }
    },
    [syncAfterTapTapCompletion]
  );

  const persistUserVault = useCallback(
    (sealedVault: string | undefined, u: UserProfile | null | undefined) => {
      if (u) {
        saveCachedUserSnapshot(JSON.stringify(u));
      }
      if (!sealedVault) return;
      saveSealedVault(sealedVault, [u?.email, u?.username, u?.mobile]);
    },
    []
  );

  const attemptVaultRecovery = useCallback(
    async (authToken: string): Promise<boolean> => {
      try {
        const vaults = await getAllSealedVaults();
        if (vaults.length === 0) return false;
        const res = await fetch('/api/auth/restore-vault', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: authToken, vaults }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (!data.user) return false;
        const recoveredUser = data.user as UserProfile;
        saveSessionCredentials(
          authToken,
          recoveredUser.email || recoveredUser.username
        );
        persistUserVault(data.sealedVault as string | undefined, recoveredUser);
        setToken(authToken);
        setUser(recoveredUser);
        setTransactions((data.transactions as WalletTransaction[]) || []);
        setOrders((data.orders as DiamondOrder[]) || []);
        setProofs((data.proofs as ScreenshotProof[]) || []);
        setMatchRosters(
          (data.matchRosters as Record<string, MatchRosterEntry[]>) || {}
        );
        setMatchRooms((data.matchRooms as Record<string, MatchRoomInfo>) || {});
        if (data.supportConfig) {
          setSupportConfig(data.supportConfig as SupportConfig);
        }
        return true;
      } catch {
        return false;
      }
    },
    [persistUserVault]
  );

  const handleAuthSuccess = (payload: {
    token: string;
    adminUnlockToken?: string;
    user: UserProfile;
    transactions: WalletTransaction[];
    orders: DiamondOrder[];
    proofs: ScreenshotProof[];
    matchRosters?: Record<string, MatchRosterEntry[]>;
    matchRooms?: Record<string, MatchRoomInfo>;
    supportConfig?: SupportConfig;
    sealedVault?: string;
  }) => {
    saveSessionCredentials(
      payload.token,
      payload.user.email || payload.user.username
    );
    persistUserVault(payload.sealedVault, payload.user);
    setLastIdentifier(payload.user.email || payload.user.username);
    setLogoutPreservedMsg(null);
    setToken(payload.token);
    setAdminUnlockToken(payload.adminUnlockToken || null);
    setUser(payload.user);
    setTransactions(payload.transactions || []);
    setOrders(payload.orders || []);
    setProofs(payload.proofs || []);
    setMatchRosters(payload.matchRosters || {});
    setMatchRooms(payload.matchRooms || {});
    if (payload.supportConfig) {
      setSupportConfig(payload.supportConfig);
    }
    setActiveTab('play');
    setWalletInitialSubView('overview');
    if (payload.user.isAdmin && payload.adminUnlockToken) {
      void fetchAdminData(payload.token, payload.adminUnlockToken);
    } else {
      setAdminProofs([]);
      setAdminOverview(null);
    }
    showToast(
      `तपाईंलाई स्वागत छ, ${payload.user.username}! Balance: ${(
        payload.user.depositBalance +
        payload.user.winningBalance +
        payload.user.earnedCoins
      ).toFixed(2)} Coins`
    );
  };

  // Fetch public WhatsApp customer support link on mount
  useEffect(() => {
    let cancelled = false;
    fetch('/api/support/config', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as SupportConfig;
      })
      .then((cfg) => {
        if (!cancelled && cfg && typeof cfg.whatsappUrl === 'string') {
          setSupportConfig(cfg);
        }
      })
      .catch(() => {
        // Ignore network errors on initial public config fetch
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Restore saved session permanently on reload / PWA reopen (NEVER auto-logout unless explicitly revoked on Logout)
  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      const savedToken = getSavedSessionToken() || (await getSavedSessionTokenAsync());
      if (!savedToken) {
        if (!cancelled) setRestoringSession(false);
        return;
      }

      const cachedRaw = await getCachedUserSnapshot();
      let cachedSnap: UserProfile | null = null;
      if (cachedRaw) {
        try {
          cachedSnap = JSON.parse(cachedRaw) as UserProfile;
        } catch {
          cachedSnap = null;
        }
      }
      try {
        const res = await fetch('/api/me', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          const loadedUser = data.user as UserProfile;
          setToken(savedToken);
          setUser(loadedUser);
          setTransactions((data.transactions as WalletTransaction[]) || []);
          setOrders((data.orders as DiamondOrder[]) || []);
          setProofs((data.proofs as ScreenshotProof[]) || []);
          setMatchRosters(
            (data.matchRosters as Record<string, MatchRosterEntry[]>) || {}
          );
          setMatchRooms((data.matchRooms as Record<string, MatchRoomInfo>) || {});
          if (data.supportConfig) {
            setSupportConfig(data.supportConfig as SupportConfig);
          }
          persistUserVault(data.sealedVault as string | undefined, loadedUser);
          if (!openWelcomePlayedRef.current) {
            openWelcomePlayedRef.current = true;
          }
          return;
        }

        if (res.status === 401) {
          const errData = (await res.json().catch(() => ({}))) as { revoked?: boolean };
          if (errData.revoked) {
            clearSessionTokenOnly();
            return;
          }
          const recovered = await attemptVaultRecovery(savedToken);
          if (recovered && !cancelled) {
            if (!openWelcomePlayedRef.current) {
              openWelcomePlayedRef.current = true;
            }
            return;
          }
        }

        // Preserve login across temporary server restart / offline wakeup if cached snapshot exists
        if (cachedSnap && !cancelled) {
          setToken(savedToken);
          setUser(cachedSnap);
        }
      } catch {
        // Offline/network wakeup: keep session alive seamlessly via cached snapshot
        if (cachedSnap && !cancelled) {
          setToken(savedToken);
          setUser(cachedSnap);
        }
      } finally {
        if (!cancelled) setRestoringSession(false);
      }
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [attemptVaultRecovery, persistUserVault]);

  // Presence heartbeat every 25s (and auto-recover if server restarted while app was idle)
  useEffect(() => {
    if (!token || !user) return;
    const ping = async () => {
      try {
        const res = await fetch('/api/presence/ping', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ tab: activeTab }),
        });
        if (res.status === 401) {
          await attemptVaultRecovery(token);
        } else if (res.ok) {
          const pingData = (await res.json()) as {
            isAdmin?: boolean;
            isMainAdmin?: boolean;
            adminRole?: AdminRole;
          };
          if (typeof pingData.isAdmin === 'boolean') {
            setUser((prev) => {
              if (!prev) return prev;
              const nextIsAdmin = Boolean(pingData.isAdmin);
              const nextIsMain = Boolean(pingData.isMainAdmin);
              const nextRole: AdminRole =
                pingData.adminRole || (nextIsMain ? 'main' : nextIsAdmin ? 'sub' : 'none');
              if (
                prev.isAdmin === nextIsAdmin &&
                Boolean(prev.isMainAdmin) === nextIsMain &&
                prev.adminRole === nextRole
              ) {
                return prev;
              }
              if (prev.isAdmin && !nextIsAdmin) {
                setAdminUnlockToken(null);
                setAdminProofs([]);
                setAdminOverview(null);
                setWalletInitialSubView('overview');
                showToast('Your Third Admin access was removed by Main Admin.');
              }
              return {
                ...prev,
                isAdmin: nextIsAdmin,
                isMainAdmin: nextIsMain,
                adminRole: nextRole,
              };
            });
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };
    void ping();
    const timer = setInterval(() => {
      void ping();
    }, 25000);
    return () => clearInterval(timer);
  }, [token, user?.id, activeTab, attemptVaultRecovery, showToast]);

  // Periodically refresh Admin Overview & Proofs while unlocked
  useEffect(() => {
    if (!token || !user?.isAdmin || !adminUnlockToken) return;
    const timer = setInterval(() => {
      void fetchAdminData(token, adminUnlockToken);
    }, 15000);
    return () => clearInterval(timer);
  }, [token, user?.isAdmin, adminUnlockToken, fetchAdminData]);

  // Periodically sync Room IDs & Passwords for matches the logged-in user joined
  useEffect(() => {
    if (!token || !user || user.joinedMatchIds.length === 0) return;
    void fetchMatchRooms(token);
    const timer = setInterval(() => {
      void fetchMatchRooms(token);
    }, 15000);
    return () => clearInterval(timer);
  }, [token, user?.id, user?.joinedMatchIds.length, fetchMatchRooms]);

  // Fetch & poll Today's Sequential Lucky Draw (fast poll during Live 14s Spin)
  const isLuckyDrawSpinning = luckyDraw?.activeRound?.status === 'spinning';
  useEffect(() => {
    if (!token || !user) return;
    void fetchLuckyDraw(token);
    const intervalMs = isLuckyDrawSpinning ? 2000 : activeTab === 'play' ? 5000 : 12000;
    const timer = setInterval(() => {
      void fetchLuckyDraw(token);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [token, user?.id, activeTab, isLuckyDrawSpinning, fetchLuckyDraw]);

  // Live WebSocket + Fallback Polling for 1v1 Tap-Tap Like Duel
  useEffect(() => {
    if (!token || !user) {
      if (tapTapWsRef.current) {
        tapTapWsRef.current.close();
        tapTapWsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    void fetchTapTap(token);

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const connectWs = () => {
      if (cancelled) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/taptap?token=${encodeURIComponent(token)}`;
        const socket = new WebSocket(wsUrl);
        tapTapWsRef.current = socket;

        socket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data || '{}')) as {
              type?: string;
              payload?: TapTapState;
              matchId?: string;
              fromUserId?: string;
              signalType?: TapTapRtcSignalMessage['signalType'];
              data?: unknown;
              sampleRate?: number;
              pcmB64?: string;
            };
            if (msg.type === 'taptap:state' && msg.payload) {
              const nextState = msg.payload;
              setTapTap((prev) => syncAfterTapTapCompletion(token, prev, nextState));
            } else if (
              msg.type === 'taptap:rtc' &&
              msg.matchId &&
              msg.fromUserId &&
              msg.signalType
            ) {
              const rtcMsg: TapTapRtcSignalMessage = {
                type: 'taptap:rtc',
                matchId: msg.matchId,
                fromUserId: msg.fromUserId,
                signalType: msg.signalType,
                data: msg.data,
              };
              tapTapRtcListenersRef.current.forEach((cb) => {
                try {
                  cb(rtcMsg);
                } catch {
                  // ignore listener errors
                }
              });
            } else if (
              msg.type === 'taptap:voice' &&
              msg.matchId &&
              msg.fromUserId &&
              typeof msg.pcmB64 === 'string'
            ) {
              const voiceMsg: TapTapVoiceChunkMessage = {
                type: 'taptap:voice',
                matchId: msg.matchId,
                fromUserId: msg.fromUserId,
                sampleRate: Number(msg.sampleRate) || 16000,
                pcmB64: msg.pcmB64,
              };
              tapTapVoiceListenersRef.current.forEach((cb) => {
                try {
                  cb(voiceMsg);
                } catch {
                  // ignore listener errors
                }
              });
            }
          } catch {
            // ignore parse errors
          }
        };

        socket.onclose = () => {
          if (tapTapWsRef.current === socket) {
            tapTapWsRef.current = null;
          }
          if (!cancelled) {
            reconnectTimer = setTimeout(connectWs, 3500);
          }
        };
      } catch {
        // Fallback polling continues cleanly if WS unavailable
      }
    };

    connectWs();
    const fallbackPoll = setInterval(() => {
      if (tapTapWsRef.current?.readyState !== WebSocket.OPEN) {
        void fetchTapTap(token);
      }
    }, 2500);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(fallbackPoll);
      if (tapTapWsRef.current) {
        tapTapWsRef.current.close();
        tapTapWsRef.current = null;
      }
    };
  }, [token, user?.id, fetchTapTap, syncAfterTapTapCompletion]);

  const messengerContactsRef = useRef<MessengerContact[]>([]);
  const msgSoundCtxRef = useRef<AudioContext | null>(null);
  const announcedMsgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    messengerContactsRef.current = messengerContacts;
  }, [messengerContacts]);

  useEffect(() => {
    selectedPeerRef.current = selectedMessengerPeerId;
  }, [selectedMessengerPeerId]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Unlock AudioContext on first user gesture so incoming message sound plays reliably on mobile & desktop
  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!msgSoundCtxRef.current || msgSoundCtxRef.current.state === 'closed') {
          msgSoundCtxRef.current = new AudioCtx();
        }
        if (msgSoundCtxRef.current.state === 'suspended') {
          void msgSoundCtxRef.current.resume().catch(() => {});
        }
      } catch {
        // Ignore browser audio restrictions
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const playMessageNotificationChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!msgSoundCtxRef.current || msgSoundCtxRef.current.state === 'closed') {
        msgSoundCtxRef.current = new AudioCtx();
      }
      const ctx = msgSoundCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now);
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.15);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1174.66, now + 0.11);
      gain2.gain.setValueAtTime(0.001, now + 0.11);
      gain2.gain.exponentialRampToValueAtTime(0.24, now + 0.125);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.11);
      osc2.stop(now + 0.36);
    } catch {
      // Ignore audio playback errors
    }
  }, []);

  const triggerNonAdminMessageAlert = useCallback(
    (senderName: string, previewText: string, showVisualBanner = true) => {
      if (!user || user.isAdmin) return;
      playMessageNotificationChime();

      if (!showVisualBanner) return;
      const cleanPreview = String(previewText || '').slice(0, 64);
      showToast(`💬 ${senderName}: ${cleanPreview}`);

      try {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          setDeviceNotifPermission(Notification.permission);
          if (Notification.permission === 'granted') {
            const title = `New message from ${senderName}`;
            const options: NotificationOptions = {
              body: cleanPreview,
              icon: APP_ASSETS.logo,
              badge: APP_ASSETS.logo,
              tag: `np-msg-${Date.now()}`,
            };
            if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
              void navigator.serviceWorker.ready
                .then((reg) => reg.showNotification(title, options))
                .catch(() => {
                  new Notification(title, options);
                });
            } else {
              new Notification(title, options);
            }
          }
        }
      } catch {
        // Ignore Notification API restrictions
      }
    },
    [user?.id, user?.isAdmin, playMessageNotificationChime, showToast]
  );

  const directoryHydratedRef = useRef(false);

  const fetchMessengerDirectory = useCallback(
    async (authToken: string) => {
      try {
        const res = await fetch('/api/messenger/directory', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          contacts?: MessengerContact[];
          unreadCount?: number;
          totalUnread?: number;
          incomingCall?: PendingIncomingCall | null;
          adminExcluded?: boolean;
        };
        if (data.adminExcluded) {
          setMessengerContacts([]);
          setMessengerUnreadCount(0);
          setActiveVoiceCall(null);
          return;
        }
        if (Array.isArray(data.contacts)) {
          if (!directoryHydratedRef.current) {
            directoryHydratedRef.current = true;
            for (const c of data.contacts) {
              if (c.lastMessage?.id) {
                announcedMsgIdsRef.current.add(c.lastMessage.id);
              }
            }
          } else if (user && !user.isAdmin) {
            for (const c of data.contacts) {
              const lm = c.lastMessage;
              if (
                lm &&
                c.unreadCount > 0 &&
                lm.fromUserId !== user.id &&
                !announcedMsgIdsRef.current.has(lm.id)
              ) {
                announcedMsgIdsRef.current.add(lm.id);
                const isViewing =
                  activeTabRef.current === 'messenger' && selectedPeerRef.current === c.id;
                const senderName = c.fullName || `@${c.username}`;
                triggerNonAdminMessageAlert(senderName, lm.text, !isViewing);
              }
            }
          }
          setMessengerContacts(data.contacts);
        }
        if (typeof data.unreadCount === 'number') {
          setMessengerUnreadCount(data.unreadCount);
        } else if (typeof data.totalUnread === 'number') {
          setMessengerUnreadCount(data.totalUnread);
        }
        if (data.incomingCall && data.incomingCall.callId) {
          const inc = data.incomingCall;
          setActiveVoiceCall((prev) => {
            if (prev && prev.callId === inc.callId) return prev;
            if (prev) return prev;
            return {
              callId: inc.callId,
              peerUserId: inc.fromUserId,
              peerUsername: inc.fromUsername || 'Player',
              peerAvatarUrl: inc.fromAvatarUrl || undefined,
              direction: 'incoming',
              state: 'ringing',
            };
          });
        }
      } catch {
        // Ignore transient messenger fetch errors
      }
    },
    [user?.id, user?.isAdmin, triggerNonAdminMessageAlert]
  );

  const fetchMessengerMessages = useCallback(
    async (authToken: string, peerId: string) => {
      if (user?.isAdmin) return;
      setLoadingMessengerThread(true);
      try {
        const res = await fetch(`/api/messenger/messages/${encodeURIComponent(peerId)}`, {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages?: DirectMessageItem[];
        };
        if (Array.isArray(data.messages)) {
          setMessengerThreads((prev) => ({
            ...prev,
            [peerId]: data.messages!,
          }));
        }
        await fetchMessengerDirectory(authToken);
      } catch {
        // Ignore transient thread fetch errors
      } finally {
        setLoadingMessengerThread(false);
      }
    },
    [user?.isAdmin, fetchMessengerDirectory]
  );

  // Live WebSocket + Polling for 1v1 Messenger & Real-Time Voice Calling
  useEffect(() => {
    if (!token || !user) {
      directoryHydratedRef.current = false;
      announcedMsgIdsRef.current.clear();
      if (messengerWsRef.current) {
        messengerWsRef.current.close();
        messengerWsRef.current = null;
      }
      setMessengerContacts([]);
      setMessengerThreads({});
      setMessengerUnreadCount(0);
      setSelectedMessengerPeerId(null);
      setActiveVoiceCall(null);
      setTypingUserIds({});
      return;
    }

    let cancelled = false;
    void fetchMessengerDirectory(token);

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const connectMessengerWs = () => {
      if (cancelled) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/messenger?token=${encodeURIComponent(token)}`;
        const socket = new WebSocket(wsUrl);
        messengerWsRef.current = socket;

        socket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data || '{}')) as {
              type?: string;
              payload?: Record<string, unknown>;
              fromUserId?: string;
              callId?: string;
              signalType?: string;
              data?: unknown;
              sampleRate?: number;
              pcmB64?: string;
            };
            const payload = msg.payload || {};

            if (msg.type === 'messenger:init') {
              if (payload.adminExcluded) {
                setMessengerContacts([]);
                setMessengerUnreadCount(0);
                setActiveVoiceCall(null);
                return;
              }
              if (Array.isArray(payload.contacts)) {
                setMessengerContacts(payload.contacts as MessengerContact[]);
              }
              if (typeof payload.unreadCount === 'number') {
                setMessengerUnreadCount(payload.unreadCount);
              }
            } else if (msg.type === 'messenger:directory:dirty') {
              void fetchMessengerDirectory(token);
            } else if (msg.type === 'messenger:message' && typeof payload.id === 'string') {
              const dm = payload as unknown as DirectMessageItem;
              // Strict 2-person guard: accept only messages where current user is sender or recipient
              if (dm.fromUserId !== user.id && dm.toUserId !== user.id) return;
              const peerId = dm.fromUserId === user.id ? dm.toUserId : dm.fromUserId;
              setMessengerThreads((prev) => {
                const existing = prev[peerId] || [];
                const nonceMatchIdx =
                  dm.clientNonce
                    ? existing.findIndex((m) => m.clientNonce && m.clientNonce === dm.clientNonce)
                    : -1;
                if (nonceMatchIdx >= 0) {
                  const nextList = [...existing];
                  nextList[nonceMatchIdx] = { ...dm, optimistic: false };
                  return { ...prev, [peerId]: nextList };
                }
                if (existing.some((m) => m.id === dm.id)) return prev;
                return {
                  ...prev,
                  [peerId]: [...existing, dm],
                };
              });
              // Notification sound + alert ONLY triggers for the actual recipient (never sender, never admins, never others)
              if (
                dm.toUserId === user.id &&
                dm.fromUserId !== user.id &&
                !user.isAdmin &&
                !announcedMsgIdsRef.current.has(dm.id)
              ) {
                announcedMsgIdsRef.current.add(dm.id);
                const isViewingThisThread =
                  activeTabRef.current === 'messenger' &&
                  selectedPeerRef.current === dm.fromUserId;
                if (isViewingThisThread && socket.readyState === WebSocket.OPEN) {
                  socket.send(
                    JSON.stringify({ type: 'messenger:read', peerId: dm.fromUserId })
                  );
                }
                const senderContact = messengerContactsRef.current.find(
                  (c) => c.id === dm.fromUserId
                );
                const senderName =
                  senderContact?.fullName ||
                  (senderContact ? `@${senderContact.username}` : 'Player');
                const alertPreview =
                  dm.kind === 'voice'
                    ? `🎤 Voice message${dm.audioDurationSec ? ` (${dm.audioDurationSec}s)` : ''}`
                    : dm.text;
                triggerNonAdminMessageAlert(senderName, alertPreview, !isViewingThisThread);
              }
              void fetchMessengerDirectory(token);
            } else if (msg.type === 'messenger:status') {
              const peerId = typeof payload.peerId === 'string' ? payload.peerId : '';
              const status = payload.status === 'read' ? 'read' : 'delivered';
              const ids = Array.isArray(payload.messageIds)
                ? (payload.messageIds as string[])
                : [];
              if (peerId && ids.length > 0) {
                const idSet = new Set(ids);
                setMessengerThreads((prev) => {
                  const existing = prev[peerId];
                  if (!existing || existing.length === 0) return prev;
                  return {
                    ...prev,
                    [peerId]: existing.map((m) =>
                      idSet.has(m.id)
                        ? {
                            ...m,
                            deliveredToRecipient: true,
                            readByRecipient: status === 'read' ? true : m.readByRecipient,
                          }
                        : m
                    ),
                  };
                });
              }
            } else if (msg.type === 'messenger:deleted') {
              const messageId = typeof payload.messageId === 'string' ? payload.messageId : '';
              const scope = payload.scope === 'everyone' ? 'everyone' : 'me';
              const rawPeer = typeof payload.peerId === 'string' ? payload.peerId : '';
              const fromId = typeof payload.fromUserId === 'string' ? payload.fromUserId : '';
              const toId = typeof payload.toUserId === 'string' ? payload.toUserId : '';
              const resolvedPeer =
                rawPeer || (fromId === user.id ? toId : toId === user.id ? fromId : '');
              if (messageId) {
                setMessengerThreads((prev) => {
                  const targetKeys = resolvedPeer ? [resolvedPeer] : Object.keys(prev);
                  const next = { ...prev };
                  for (const k of targetKeys) {
                    const list = next[k];
                    if (!list) continue;
                    next[k] =
                      scope === 'everyone'
                        ? list.map((m) =>
                            m.id === messageId
                              ? { ...m, text: '', deletedForEveryone: true }
                              : m
                          )
                        : list.filter((m) => m.id !== messageId);
                  }
                  return next;
                });
              }
              void fetchMessengerDirectory(token);
            } else if (msg.type === 'messenger:typing') {
              const fromId =
                typeof msg.fromUserId === 'string'
                  ? msg.fromUserId
                  : typeof payload.fromUserId === 'string'
                  ? payload.fromUserId
                  : '';
              if (!fromId) return;
              setTypingUserIds((prev) => ({ ...prev, [fromId]: true }));
              if (typingTimersRef.current[fromId]) {
                clearTimeout(typingTimersRef.current[fromId]);
              }
              typingTimersRef.current[fromId] = setTimeout(() => {
                setTypingUserIds((prev) => ({ ...prev, [fromId]: false }));
              }, 2600);
            } else if (msg.type === 'wallet:updated') {
              if (payload.user) {
                const updated = payload.user as UserProfile;
                setUser(updated);
                persistUserVault(undefined, updated);
              }
              if (Array.isArray(payload.transactions)) {
                setTransactions(payload.transactions as WalletTransaction[]);
              } else {
                void fetch('/api/me', {
                  cache: 'no-store',
                  headers: { Authorization: `Bearer ${token}` },
                })
                  .then(async (meRes) => {
                    if (!meRes.ok) return;
                    const meData = await meRes.json();
                    if (meData.user) {
                      const updated = meData.user as UserProfile;
                      setUser(updated);
                      persistUserVault(meData.sealedVault as string | undefined, updated);
                    }
                    if (Array.isArray(meData.transactions)) {
                      setTransactions(meData.transactions as WalletTransaction[]);
                    }
                  })
                  .catch(() => {});
              }
              if (typeof payload.notice === 'string') {
                showToast(payload.notice);
              }
            } else if (msg.type === 'call:incoming' && !user.isAdmin) {
              const incomingAvatar =
                typeof payload.fromAvatarUrl === 'string' && payload.fromAvatarUrl
                  ? payload.fromAvatarUrl
                  : undefined;
              setActiveVoiceCall({
                callId: String(payload.callId || ''),
                peerUserId: String(payload.fromUserId || ''),
                peerUsername: String(payload.fromUsername || 'Player'),
                peerAvatarUrl: incomingAvatar,
                direction: 'incoming',
                state: 'ringing',
              });
            } else if (msg.type === 'call:ringing') {
              setActiveVoiceCall((prev) => {
                if (!prev || prev.callId !== String(payload.callId || '')) return prev;
                return { ...prev, state: 'ringing' };
              });
            } else if (msg.type === 'call:accepted') {
              setActiveVoiceCall((prev) => {
                if (!prev || prev.callId !== String(payload.callId || '')) return prev;
                return { ...prev, state: 'connected', startedAtMs: Date.now() };
              });
            } else if (msg.type === 'call:ended') {
              const endedId = String(payload.callId || '');
              const reason = typeof payload.reason === 'string' ? payload.reason : 'Call ended';
              setActiveVoiceCall((prev) => {
                if (!prev || (endedId && prev.callId !== endedId)) return prev;
                return null;
              });
              showToast(reason);
            } else if (msg.type === 'call:unavailable') {
              const reason =
                typeof payload.reason === 'string'
                  ? payload.reason
                  : 'User is currently offline.';
              setActiveVoiceCall((prev) =>
                prev && prev.callId === String(payload.callId || '') ? null : prev
              );
              showToast(reason);
            } else if (
              msg.type === 'call:rtc' &&
              typeof msg.callId === 'string' &&
              typeof msg.fromUserId === 'string' &&
              typeof msg.signalType === 'string'
            ) {
              const pkt: CallRtcPacket = {
                callId: msg.callId,
                fromUserId: msg.fromUserId,
                signalType: msg.signalType as CallRtcPacket['signalType'],
                data: msg.data,
              };
              callRtcListenersRef.current.forEach((cb) => {
                try {
                  cb(pkt);
                } catch {
                  // ignore
                }
              });
            } else if (
              msg.type === 'call:voice' &&
              typeof msg.callId === 'string' &&
              typeof msg.fromUserId === 'string' &&
              typeof msg.pcmB64 === 'string'
            ) {
              const pkt: CallVoicePacket = {
                callId: msg.callId,
                fromUserId: msg.fromUserId,
                sampleRate: Number(msg.sampleRate) || 16000,
                pcmB64: msg.pcmB64,
              };
              callVoiceListenersRef.current.forEach((cb) => {
                try {
                  cb(pkt);
                } catch {
                  // ignore
                }
              });
            }
          } catch {
            // ignore malformed messenger frames
          }
        };

        socket.onclose = () => {
          if (messengerWsRef.current === socket) {
            messengerWsRef.current = null;
          }
          if (!cancelled) {
            reconnectTimer = setTimeout(connectMessengerWs, 3500);
          }
        };
      } catch {
        // Fallback poll continues
      }
    };

    connectMessengerWs();
    const dirPoll = setInterval(() => {
      void fetchMessengerDirectory(token);
    }, 4500);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(dirPoll);
      if (messengerWsRef.current) {
        messengerWsRef.current.close();
        messengerWsRef.current = null;
      }
    };
  }, [
    token,
    user?.id,
    user?.isAdmin,
    fetchMessengerDirectory,
    persistUserVault,
    showToast,
    triggerNonAdminMessageAlert,
  ]);

  useEffect(() => {
    if (!token || !user || user.isAdmin || activeTab !== 'messenger' || !selectedMessengerPeerId) {
      return;
    }
    void fetchMessengerMessages(token, selectedMessengerPeerId);
  }, [token, user?.id, user?.isAdmin, activeTab, selectedMessengerPeerId, fetchMessengerMessages]);

  const handleSendDirectMessage = async (
    toUserId: string,
    text: string,
    replyTo?: DirectMessageItem | null,
    voicePayload?: { audioDataUrl: string; audioDurationSec: number }
  ): Promise<boolean> => {
    if (!token || !user || user.isAdmin) return false;
    const isVoice = Boolean(voicePayload?.audioDataUrl);
    if (!isVoice && !text.trim()) return false;

    const clientNonce = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const targetContact = messengerContactsRef.current.find((c) => c.id === toUserId);
    const replyQuote = replyTo
      ? {
          id: replyTo.id,
          fromUserId: replyTo.fromUserId,
          senderName:
            replyTo.fromUserId === user.id
              ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || `@${user.username}`
              : targetContact?.fullName ||
                (targetContact ? `@${targetContact.username}` : 'Player'),
          text:
            replyTo.kind === 'voice'
              ? `🎤 Voice message${replyTo.audioDurationSec ? ` (${replyTo.audioDurationSec}s)` : ''}`
              : String(replyTo.text || '').slice(0, 140),
        }
      : undefined;

    const cleanText = isVoice
      ? text.trim() || `Voice message (${voicePayload?.audioDurationSec || 1}s)`
      : text;

    const optimisticItem: DirectMessageItem = {
      id: `tmp_${clientNonce}`,
      fromUserId: user.id,
      toUserId,
      text: cleanText,
      kind: isVoice ? 'voice' : 'text',
      audioDataUrl: voicePayload?.audioDataUrl,
      audioDurationSec: voicePayload?.audioDurationSec,
      replyTo: replyQuote,
      deliveredToRecipient: Boolean(targetContact?.isOnline),
      readByRecipient: false,
      clientNonce,
      optimistic: true,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: Date.now(),
    };

    setMessengerThreads((prev) => ({
      ...prev,
      [toUserId]: [...(prev[toUserId] || []), optimisticItem],
    }));

    const ws = messengerWsRef.current;
    const payloadLength = voicePayload?.audioDataUrl?.length || 0;
    if (ws && ws.readyState === WebSocket.OPEN && payloadLength < 350_000) {
      try {
        ws.send(
          JSON.stringify({
            type: 'messenger:send',
            toUserId,
            text: cleanText,
            kind: isVoice ? 'voice' : 'text',
            audioDataUrl: voicePayload?.audioDataUrl,
            audioDurationSec: voicePayload?.audioDurationSec,
            replyToId: replyTo?.id,
            clientNonce,
          })
        );
        return true;
      } catch {
        // Fallback to REST below
      }
    }

    try {
      const res = await fetch('/api/messenger/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          toUserId,
          text: cleanText,
          kind: isVoice ? 'voice' : 'text',
          audioDataUrl: voicePayload?.audioDataUrl,
          audioDurationSec: voicePayload?.audioDurationSec,
          replyToId: replyTo?.id,
          clientNonce,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessengerThreads((prev) => ({
          ...prev,
          [toUserId]: (prev[toUserId] || []).filter((m) => m.clientNonce !== clientNonce),
        }));
        showToast(data.error || 'Could not send message.');
        return false;
      }
      if (data.message) {
        const dm = data.message as DirectMessageItem;
        setMessengerThreads((prev) => {
          const existing = prev[toUserId] || [];
          const idx = existing.findIndex(
            (m) => (m.clientNonce && m.clientNonce === clientNonce) || m.id === dm.id
          );
          if (idx >= 0) {
            const nextList = [...existing];
            nextList[idx] = { ...dm, optimistic: false };
            return { ...prev, [toUserId]: nextList };
          }
          return { ...prev, [toUserId]: [...existing, dm] };
        });
      }
      void fetchMessengerDirectory(token);
      return true;
    } catch {
      setMessengerThreads((prev) => ({
        ...prev,
        [toUserId]: (prev[toUserId] || []).filter((m) => m.clientNonce !== clientNonce),
      }));
      showToast('Network error while sending message.');
      return false;
    }
  };

  const handleDeleteDirectMessage = async (
    messageId: string,
    scope: 'me' | 'everyone'
  ): Promise<boolean> => {
    if (!token || !user || user.isAdmin) return false;

    // Immediate smooth optimistic update
    setMessengerThreads((prev) => {
      const next = { ...prev };
      for (const peerKey of Object.keys(next)) {
        const list = next[peerKey];
        if (!list.some((m) => m.id === messageId)) continue;
        next[peerKey] =
          scope === 'everyone'
            ? list.map((m) =>
                m.id === messageId ? { ...m, text: '', deletedForEveryone: true } : m
              )
            : list.filter((m) => m.id !== messageId);
      }
      return next;
    });

    const ws = messengerWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'messenger:delete', messageId, scope }));
        return true;
      } catch {
        // Fallback to REST
      }
    }

    try {
      const res = await fetch(`/api/messenger/messages/${encodeURIComponent(messageId)}/delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ scope }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast((data as { error?: string }).error || 'Could not delete message.');
        if (selectedMessengerPeerId) {
          void fetchMessengerMessages(token, selectedMessengerPeerId);
        }
        return false;
      }
      void fetchMessengerDirectory(token);
      return true;
    } catch {
      showToast('Network error while deleting message.');
      return false;
    }
  };

  const handleSendMessengerTyping = (toUserId: string) => {
    if (!user || user.isAdmin) return;
    if (messengerWsRef.current?.readyState === WebSocket.OPEN) {
      messengerWsRef.current.send(
        JSON.stringify({ type: 'messenger:typing', toUserId })
      );
    }
  };

  const handleStartVoiceCall = (contact: MessengerContact) => {
    if (!user || !token || user.isAdmin) return;
    if (activeVoiceCall) {
      showToast('Another call is already active.');
      return;
    }
    const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setActiveVoiceCall({
      callId,
      peerUserId: contact.id,
      peerUsername: contact.fullName || contact.username,
      peerAvatarUrl: contact.avatarUrl,
      direction: 'outgoing',
      state: 'ringing',
    });

    const ws = messengerWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'call:invite',
          callId,
          toUserId: contact.id,
        })
      );
      return;
    }

    void fetch('/api/messenger/call/invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ callId, toUserId: contact.id }),
    })
      .then(async (res) => {
        if (res.ok) return;
        const data = await res.json().catch(() => ({}));
        setActiveVoiceCall((prev) => (prev && prev.callId === callId ? null : prev));
        showToast((data as { error?: string }).error || 'Could not reach user.');
      })
      .catch(() => {
        setActiveVoiceCall((prev) => (prev && prev.callId === callId ? null : prev));
        showToast('Network error while starting call.');
      });
  };

  const handleAcceptVoiceCall = (call: MessengerCallSession) => {
    const ws = messengerWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'call:accept',
          callId: call.callId,
          toUserId: call.peerUserId,
        })
      );
    } else if (token) {
      void fetch('/api/messenger/call/respond', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          callId: call.callId,
          toUserId: call.peerUserId,
          action: 'accept',
        }),
      }).catch(() => {});
    }
    setActiveVoiceCall((prev) =>
      prev && prev.callId === call.callId
        ? { ...prev, state: 'connected', startedAtMs: Date.now() }
        : prev
    );
  };

  const handleDeclineVoiceCall = (call: MessengerCallSession) => {
    const actionType = call.direction === 'incoming' ? 'reject' : 'cancel';
    const ws = messengerWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: `call:${actionType}`,
          callId: call.callId,
          toUserId: call.peerUserId,
        })
      );
    } else if (token) {
      void fetch('/api/messenger/call/respond', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          callId: call.callId,
          toUserId: call.peerUserId,
          action: actionType,
        }),
      }).catch(() => {});
    }
    setActiveVoiceCall(null);
  };

  const handleEndVoiceCall = (call: MessengerCallSession) => {
    const ws = messengerWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'call:end',
          callId: call.callId,
          toUserId: call.peerUserId,
        })
      );
    } else if (token) {
      void fetch('/api/messenger/call/respond', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          callId: call.callId,
          toUserId: call.peerUserId,
          action: 'end',
        }),
      }).catch(() => {});
    }
    setActiveVoiceCall(null);
  };

  const handleSendCallRtc = useCallback(
    (
      callId: string,
      toUserId: string,
      signalType: 'offer' | 'answer' | 'ice',
      data: unknown
    ) => {
      if (messengerWsRef.current?.readyState === WebSocket.OPEN) {
        messengerWsRef.current.send(
          JSON.stringify({
            type: 'call:rtc',
            callId,
            toUserId,
            signalType,
            data,
          })
        );
      }
    },
    []
  );

  const handleSendCallVoiceChunk = useCallback(
    (callId: string, toUserId: string, sampleRate: number, pcmB64: string) => {
      if (messengerWsRef.current?.readyState === WebSocket.OPEN) {
        messengerWsRef.current.send(
          JSON.stringify({
            type: 'call:voice',
            callId,
            toUserId,
            sampleRate,
            pcmB64,
          })
        );
      }
    },
    []
  );

  const handleSubscribeCallRtc = useCallback((listener: (pkt: CallRtcPacket) => void) => {
    callRtcListenersRef.current.add(listener);
    return () => {
      callRtcListenersRef.current.delete(listener);
    };
  }, []);

  const handleSubscribeCallVoice = useCallback((listener: (pkt: CallVoicePacket) => void) => {
    callVoiceListenersRef.current.add(listener);
    return () => {
      callVoiceListenersRef.current.delete(listener);
    };
  }, []);

  // Stop & Clean Up Tournament Live Screen Share
  const stopTournamentScreenShare = useCallback(() => {
    if (screenTimerRef.current) {
      clearInterval(screenTimerRef.current);
      screenTimerRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      try {
        screenVideoRef.current.srcObject = null;
      } catch {
        // ignore
      }
      screenVideoRef.current = null;
    }
    const ws = tournamentWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'screen:stop', matchId: sharingMatchId || undefined }));
      } catch {
        // ignore
      }
    }
    setIsSharingMyScreen(false);
    setSharingMatchId(null);
  }, [sharingMatchId]);

  // Start Live Watch-Only Screen Share (Auto-triggered on Tournament Join or via Overlay)
  const startTournamentScreenShare = useCallback(
    async (matchId: string, silentAuto = false) => {
      if (!token || !user) return;
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getDisplayMedia !== 'function'
      ) {
        if (!silentAuto) {
          showToast('Screen Share unavailable on this device browser — Watch-Only mode still active.');
        }
        return;
      }

      if (screenStreamRef.current && sharingMatchId === matchId) {
        return;
      }
      stopTournamentScreenShare();

      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 6, width: { ideal: 640 } },
          audio: false,
        });
        screenStreamRef.current = stream;
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        screenVideoRef.current = video;
        await video.play().catch(() => {});

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        setIsSharingMyScreen(true);
        setSharingMatchId(matchId);
        showToast(`Live Watch-Only Screen Share started for Match #${matchId}!`);

        const captureAndSend = () => {
          const ws = tournamentWsRef.current;
          if (!ws || ws.readyState !== WebSocket.OPEN) return;
          if (!video.videoWidth || !video.videoHeight || !ctx) return;
          const targetW = 420;
          const targetH = Math.max(200, Math.round((video.videoHeight / video.videoWidth) * targetW));
          canvas.width = targetW;
          canvas.height = targetH;
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const frameDataUrl = canvas.toDataURL('image/jpeg', 0.44);
          if (frameDataUrl.length <= 210_000 && ws.bufferedAmount < 256 * 1024) {
            ws.send(JSON.stringify({ type: 'screen:frame', matchId, frameDataUrl }));
          }
        };

        captureAndSend();
        screenTimerRef.current = setInterval(captureAndSend, 1300);

        const [track] = stream.getVideoTracks();
        if (track) {
          track.onended = () => {
            stopTournamentScreenShare();
          };
        }
      } catch {
        if (!silentAuto) {
          showToast('Screen Share cancelled — tap "Share Screen" anytime when ready.');
        }
      }
    },
    [token, user, sharingMatchId, stopTournamentScreenShare, showToast]
  );

  // Live WebSocket + Fallback Polling for Tournament Screen Share & Real-Time Eliminations
  const fetchTournamentLiveState = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/matches/live-state', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        screens?: TournamentScreenFeed[];
        events?: TournamentLiveEvent[];
      };
      if (Array.isArray(data.screens)) {
        setTournamentScreens(data.screens);
      }
      if (Array.isArray(data.events)) {
        data.events.forEach((ev) => seenTournEventIdsRef.current.add(ev.id));
        setTournamentEvents(data.events);
        if (data.events[0]) {
          setLatestEliminationEvent(data.events[0]);
        }
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    if (!token || !user) {
      if (tournamentWsRef.current) {
        tournamentWsRef.current.close();
        tournamentWsRef.current = null;
      }
      setTournamentScreens([]);
      setTournamentEvents([]);
      setLatestEliminationEvent(null);
      return;
    }

    let cancelled = false;
    void fetchTournamentLiveState(token);

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const connectTournamentWs = () => {
      if (cancelled) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/tournament?token=${encodeURIComponent(token)}`;
        const socket = new WebSocket(wsUrl);
        tournamentWsRef.current = socket;

        socket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data || '{}')) as {
              type?: string;
              payload?: {
                screens?: TournamentScreenFeed[];
                events?: TournamentLiveEvent[];
                event?: TournamentLiveEvent;
                matchRosters?: Record<string, MatchRosterEntry[]>;
                eliminatedUserId?: string;
                killerUserId?: string;
              };
            };

            if (msg.type === 'tournament:init' && msg.payload) {
              if (Array.isArray(msg.payload.screens)) {
                setTournamentScreens(msg.payload.screens);
              }
              if (Array.isArray(msg.payload.events)) {
                msg.payload.events.forEach((ev) => seenTournEventIdsRef.current.add(ev.id));
                setTournamentEvents(msg.payload.events);
                if (msg.payload.events[0]) {
                  setLatestEliminationEvent(msg.payload.events[0]);
                }
              }
            } else if (msg.type === 'tournament:screens' && msg.payload?.screens) {
              setTournamentScreens(msg.payload.screens);
            } else if (msg.type === 'tournament:event' && msg.payload?.event) {
              const ev = msg.payload.event;
              if (msg.payload.matchRosters) {
                setMatchRosters(msg.payload.matchRosters);
              }
              if (Array.isArray(msg.payload.screens)) {
                setTournamentScreens(msg.payload.screens);
              }
              setTournamentEvents((prev) => {
                if (prev.some((p) => p.id === ev.id)) return prev;
                return [ev, ...prev].slice(0, 30);
              });
              setLatestEliminationEvent(ev);

              const isNew = !seenTournEventIdsRef.current.has(ev.id);
              seenTournEventIdsRef.current.add(ev.id);
              if (isNew) {
                playEliminationSoundEffect();
                showToast(
                  ev.killerName && ev.creditedCoins > 0
                    ? `${ev.eliminatedName} eliminated! ${ev.killerName} +₹${ev.creditedCoins} added!`
                    : `${ev.eliminatedName} eliminated from ${ev.matchTitle}!`
                );
                if (user.id === msg.payload.eliminatedUserId) {
                  stopTournamentScreenShare();
                }
                if (
                  user.id === msg.payload.eliminatedUserId ||
                  user.id === msg.payload.killerUserId
                ) {
                  void fetch('/api/me', {
                    cache: 'no-store',
                    headers: { Authorization: `Bearer ${token}` },
                  })
                    .then(async (meRes) => {
                      if (!meRes.ok) return;
                      const meData = await meRes.json();
                      if (meData.user) {
                        const meUser = meData.user as UserProfile;
                        setUser(meUser);
                        persistUserVault(meData.sealedVault as string | undefined, meUser);
                      }
                      if (Array.isArray(meData.transactions)) {
                        setTransactions(meData.transactions as WalletTransaction[]);
                      }
                      if (meData.matchRooms) {
                        setMatchRooms(meData.matchRooms as Record<string, MatchRoomInfo>);
                      }
                    })
                    .catch(() => {});
                }
              }
            }
          } catch {
            // ignore parse errors
          }
        };

        socket.onclose = () => {
          if (tournamentWsRef.current === socket) {
            tournamentWsRef.current = null;
          }
          if (!cancelled) {
            reconnectTimer = setTimeout(connectTournamentWs, 4000);
          }
        };
      } catch {
        // Fallback polling continues cleanly
      }
    };

    connectTournamentWs();
    const poll = setInterval(() => {
      if (tournamentWsRef.current?.readyState !== WebSocket.OPEN) {
        void fetchTournamentLiveState(token);
      }
    }, 6000);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(poll);
      if (tournamentWsRef.current) {
        tournamentWsRef.current.close();
        tournamentWsRef.current = null;
      }
    };
  }, [
    token,
    user?.id,
    fetchTournamentLiveState,
    persistUserVault,
    showToast,
    stopTournamentScreenShare,
  ]);

  // Play crisp Web Audio alert chime & dispatch mobile/browser notification for Main Admin ONLY
  const triggerOwnerAlertFeedback = useCallback((notif: AdminNotificationItem) => {
    setLiveOwnerAlert(notif);

    // Subtle double-tone chime (safe if AudioContext unavailable or blocked)
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        [784, 1046.5].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.11);
          gain.gain.setValueAtTime(0.08, now + idx * 0.11);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.11);
          osc.stop(now + idx * 0.11 + 0.24);
        });
        setTimeout(() => {
          void ctx.close().catch(() => {});
        }, 600);
      }
    } catch {
      // Ignore audio blocks
    }

    // Native Browser / Installed PWA Notification
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setDeviceNotifPermission(Notification.permission);
        if (Notification.permission === 'granted') {
          const title = notif.title;
          const options: NotificationOptions = {
            body: notif.message,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag: notif.id,
          };
          if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
            void navigator.serviceWorker.ready
              .then((reg) => reg.showNotification(title, options))
              .catch(() => {
                new Notification(title, options);
              });
          } else {
            new Notification(title, options);
          }
        }
      }
    } catch {
      // Ignore Notification API restrictions
    }
  }, []);

  useEffect(() => {
    if (!liveOwnerAlert) return;
    const timer = setTimeout(() => setLiveOwnerAlert(null), 6500);
    return () => clearTimeout(timer);
  }, [liveOwnerAlert]);

  const fetchAdminNotifications = useCallback(
    async (authToken: string, notifyNew = false) => {
      try {
        const res = await fetch('/api/admin/notifications', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          notifications?: AdminNotificationItem[];
          unreadCount?: number;
        };
        const list = Array.isArray(data.notifications) ? data.notifications : [];
        if (notifyNew && seenAdminNotifIdsRef.current.size > 0) {
          const newlyArrived = list.filter(
            (n) => !n.read && !seenAdminNotifIdsRef.current.has(n.id)
          );
          if (newlyArrived.length > 0) {
            triggerOwnerAlertFeedback(newlyArrived[0]);
          }
        }
        list.forEach((n) => seenAdminNotifIdsRef.current.add(n.id));
        setAdminNotifications(list);
        setAdminUnreadCount(Number(data.unreadCount || 0));
      } catch {
        // Ignore transient network errors
      }
    },
    [triggerOwnerAlertFeedback]
  );

  // Strictly Main Admin (sagartmagar05@gmail.com): Real-time /ws/admin-notifications + fallback poll
  useEffect(() => {
    if (!token || !user?.isMainAdmin) {
      if (adminNotifWsRef.current) {
        adminNotifWsRef.current.close();
        adminNotifWsRef.current = null;
      }
      setAdminNotifications([]);
      setAdminUnreadCount(0);
      setLiveOwnerAlert(null);
      seenAdminNotifIdsRef.current.clear();
      return;
    }

    let cancelled = false;
    void fetchAdminNotifications(token, false);

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const connectOwnerWs = () => {
      if (cancelled) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/admin-notifications?token=${encodeURIComponent(token)}`;
        const socket = new WebSocket(wsUrl);
        adminNotifWsRef.current = socket;

        socket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data || '{}')) as {
              type?: string;
              payload?: {
                notifications?: AdminNotificationItem[];
                notification?: AdminNotificationItem;
                unreadCount?: number;
              };
            };
            if (msg.type === 'admin:notifications:init' && msg.payload) {
              const list = Array.isArray(msg.payload.notifications)
                ? msg.payload.notifications
                : [];
              list.forEach((n) => seenAdminNotifIdsRef.current.add(n.id));
              setAdminNotifications(list);
              setAdminUnreadCount(Number(msg.payload.unreadCount || 0));
            } else if (msg.type === 'admin:notification' && msg.payload?.notification) {
              const notif = msg.payload.notification;
              const isNew = !seenAdminNotifIdsRef.current.has(notif.id);
              seenAdminNotifIdsRef.current.add(notif.id);
              setAdminNotifications((prev) => {
                if (prev.some((p) => p.id === notif.id)) return prev;
                return [notif, ...prev].slice(0, 150);
              });
              if (typeof msg.payload.unreadCount === 'number') {
                setAdminUnreadCount(msg.payload.unreadCount);
              } else if (isNew) {
                setAdminUnreadCount((c) => c + 1);
              }
              if (isNew) {
                triggerOwnerAlertFeedback(notif);
              }
            }
          } catch {
            // ignore malformed frames
          }
        };

        socket.onclose = () => {
          if (adminNotifWsRef.current === socket) {
            adminNotifWsRef.current = null;
          }
          if (!cancelled) {
            reconnectTimer = setTimeout(connectOwnerWs, 3500);
          }
        };
      } catch {
        // Fallback poll handles updates
      }
    };

    connectOwnerWs();
    const fallbackTimer = setInterval(() => {
      if (adminNotifWsRef.current?.readyState !== WebSocket.OPEN) {
        void fetchAdminNotifications(token, true);
      }
    }, 6000);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(fallbackTimer);
      if (adminNotifWsRef.current) {
        adminNotifWsRef.current.close();
        adminNotifWsRef.current = null;
      }
    };
  }, [token, user?.id, user?.isMainAdmin, fetchAdminNotifications, triggerOwnerAlertFeedback]);

  const handleMarkAdminNotifRead = async (notificationId?: string, all = false) => {
    if (!token || !user?.isMainAdmin) return;
    try {
      const res = await fetch('/api/admin/notifications/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ notificationId, all }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications?: AdminNotificationItem[];
          unreadCount?: number;
        };
        if (Array.isArray(data.notifications)) {
          setAdminNotifications(data.notifications);
        }
        if (typeof data.unreadCount === 'number') {
          setAdminUnreadCount(data.unreadCount);
        }
      }
    } catch {
      // ignore network error
    }
  };

  const handleNavigateFromAdminNotif = (item: AdminNotificationItem) => {
    setShowAdminNotifsModal(false);
    setLiveOwnerAlert(null);
    if (!item.read) {
      void handleMarkAdminNotifRead(item.id, false);
    }
    if (item.targetSubView === 'lucky-draw' || item.targetSubView === 'taptap') {
      setActiveTab('play');
    } else {
      setWalletInitialSubView('admin');
      setActiveTab('earn');
    }
  };

  const handleRequestDeviceNotifPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setDeviceNotifPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setDeviceNotifPermission(perm);
      if (perm === 'granted') {
        void handleUpdateProfile({ pushNotifications: true });
        showToast('Owner push alerts enabled on this device!');
      }
    } catch {
      // ignore
    }
  };

  const handleRequestNonAdminMessageNotif = async () => {
    if (!user || user.isAdmin) return;
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setDeviceNotifPermission('unsupported');
      showToast('In-app message sound alerts are active.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setDeviceNotifPermission(perm);
      if (perm === 'granted') {
        void handleUpdateProfile({ pushNotifications: true });
        showToast('Message notifications enabled! You will be alerted whenever a player messages you.');
      } else if (perm === 'denied') {
        showToast('Browser notifications blocked. In-app message banners remain active.');
      }
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    stopTournamentScreenShare();
    const loggedOutUserSnapshot = user;
    const savedBal = user
      ? (user.depositBalance + user.winningBalance + user.earnedCoins).toFixed(2)
      : '0.00';
    const nextId = user?.email || user?.username || lastIdentifier;
    clearSessionTokenOnly();
    try {
      if (nextId) {
        localStorage.setItem('np_gaming_last_identifier', nextId);
      }
    } catch {
      // Ignore storage errors
    }
    if (token) {
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { sealedVault?: string };
          persistUserVault(data.sealedVault, loggedOutUserSnapshot);
        })
        .catch(() => {});
    }
    if (nextId) setLastIdentifier(nextId);
    setAuthInitialMode('login');
    setLogoutPreservedMsg(
      `Logged out safely. Your ${savedBal} Coins balance remains saved in your account — log back in anytime!`
    );
    setToken(null);
    setAdminUnlockToken(null);
    setUser(null);
    setTransactions([]);
    setOrders([]);
    setProofs([]);
    setAdminProofs([]);
    setAdminOverview(null);
    setMatchRosters({});
    setMatchRooms({});
    setLuckyDraw(null);
    setMessengerContacts([]);
    setMessengerThreads({});
    setMessengerUnreadCount(0);
    setSelectedMessengerPeerId(null);
    setActiveVoiceCall(null);
    setActiveTab('play');
    showToast(`Logged out! Your ${savedBal} Coins balance stays saved.`);
  };

  const handleLookupFreeFireUid = async (
    uid: string,
    ign?: string
  ): Promise<FreeFireLookupResult | null> => {
    if (!token) return null;
    try {
      const res = await fetch('/api/freefire/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ uid, ign }),
      });
      const data = (await res.json()) as FreeFireLookupResult & { error?: string };
      if (!res.ok) {
        return {
          found: false,
          source: data.source || 'error',
          region: data.region,
          error: data.error || 'Could not verify BD FreeFire UID.',
        };
      }
      return data;
    } catch {
      return null;
    }
  };

  const handleJoinMatch = async (
    match: MatchItem,
    details: JoinMatchDetails
  ): Promise<boolean> => {
    if (!token) return false;
    try {
      const doJoin = () =>
        fetch('/api/matches/join', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            matchId: match.id,
            matchTitle: match.title,
            entryCoins: match.entryCoins,
            playerUid: details.playerUid,
            playerIgn: details.playerIgn,
            mode: match.mode,
            map: match.map,
            totalPlayers: match.totalPlayers,
          }),
        });
      let res = await doJoin();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doJoin();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not join match.');
        return false;
      }
      const updatedUser = data.user as UserProfile;
      setUser(updatedUser);
      persistUserVault(data.sealedVault as string | undefined, updatedUser);
      setTransactions((data.transactions as WalletTransaction[]) || []);
      if (data.matchRosters) {
        setMatchRosters(data.matchRosters as Record<string, MatchRosterEntry[]>);
      }
      if (data.matchRooms) {
        setMatchRooms(data.matchRooms as Record<string, MatchRoomInfo>);
      }
      const slotMsg = data.slotNumber
        ? ` · Joined at Slot #${data.slotNumber}/${match.totalPlayers}`
        : '';
      showToast(`Joined ${match.title} as ${details.playerIgn}${slotMsg}!`);
      void startTournamentScreenShare(match.id, true);
      return true;
    } catch {
      showToast('Network error while joining match.');
      return false;
    }
  };

  const handleMarkMatchLoss = async (match: MatchItem): Promise<boolean> => {
    if (!token) return false;
    try {
      const doLoss = () =>
        fetch('/api/matches/loss', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ matchId: match.id }),
        });
      let res = await doLoss();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doLoss();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not record loss.');
        return false;
      }
      const updatedUser = data.user as UserProfile;
      setUser(updatedUser);
      persistUserVault(data.sealedVault as string | undefined, updatedUser);
      if (data.matchRosters) {
        setMatchRosters(data.matchRosters as Record<string, MatchRosterEntry[]>);
      }
      if (data.matchRooms) {
        setMatchRooms(data.matchRooms as Record<string, MatchRoomInfo>);
      }
      showToast(
        `0 Kills Loss recorded — left ${match.title}. Entry coins remain deducted (no refund).`
      );
      return true;
    } catch {
      showToast('Network error while updating match result.');
      return false;
    }
  };

  const handleBuyPackage = async (
    pkg: DiamondPackage,
    uid: string,
    ign: string
  ): Promise<boolean> => {
    if (!token) return false;
    try {
      const doOrder = () =>
        fetch('/api/topup/order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            packageTitle: pkg.title,
            coins: pkg.coins,
            uid,
            ign,
          }),
        });
      let res = await doOrder();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doOrder();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not place order.');
        return false;
      }
      const updatedUser = data.user as UserProfile;
      setUser(updatedUser);
      persistUserVault(data.sealedVault as string | undefined, updatedUser);
      setOrders((data.orders as DiamondOrder[]) || []);
      setTransactions((data.transactions as WalletTransaction[]) || []);
      showToast(`Order placed: ${pkg.title} for ${ign} (${uid})`);
      return true;
    } catch {
      showToast('Network error while placing top-up order.');
      return false;
    }
  };

  const handleWithdraw = async (
    mobile: string,
    amount: number,
    method: 'Esewa' | 'Khalti'
  ): Promise<boolean> => {
    if (!token) return false;
    try {
      const doWithdraw = () =>
        fetch('/api/wallet/withdraw', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ mobile, amount, method }),
        });
      let res = await doWithdraw();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doWithdraw();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Withdrawal failed.');
        return false;
      }
      const updatedUser = data.user as UserProfile;
      setUser(updatedUser);
      persistUserVault(data.sealedVault as string | undefined, updatedUser);
      setTransactions((data.transactions as WalletTransaction[]) || []);
      showToast(`Withdrawal of ₹${amount.toFixed(2)} to ${method} submitted.`);
      return true;
    } catch {
      showToast('Network error while submitting withdrawal.');
      return false;
    }
  };

  const handleTransferBalance = async (payload: {
    toUserId?: string;
    toIdentifier?: string;
    amount: number;
    walletSource: 'deposit' | 'winning';
    note?: string;
  }): Promise<boolean> => {
    if (!token) return false;
    try {
      const doTransfer = () =>
        fetch('/api/wallet/transfer', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
      let res = await doTransfer();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doTransfer();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not transfer coins.');
        return false;
      }
      if (data.user) {
        const updatedUser = data.user as UserProfile;
        setUser(updatedUser);
        persistUserVault(data.sealedVault as string | undefined, updatedUser);
      }
      if (Array.isArray(data.transactions)) {
        setTransactions(data.transactions as WalletTransaction[]);
      }
      showToast(
        `Transferred ₹${Number(payload.amount).toFixed(2)} Coins to @${data.recipient?.username || 'player'}!`
      );
      return true;
    } catch {
      showToast('Network error while transferring coins.');
      return false;
    }
  };

  const handleSubmitProof = async (proofInput: ProofSubmissionPayload): Promise<boolean> => {
    if (!token) return false;
    try {
      const doSubmit = () =>
        fetch('/api/proofs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(proofInput),
        });
      let res = await doSubmit();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doSubmit();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not submit screenshot proof.');
        return false;
      }
      setProofs((data.proofs as ScreenshotProof[]) || []);
      if (data.user) {
        const updatedUser = data.user as UserProfile;
        setUser(updatedUser);
        persistUserVault(data.sealedVault as string | undefined, updatedUser);
      } else {
        persistUserVault(data.sealedVault as string | undefined, user);
      }
      if (data.matchRosters) {
        setMatchRosters(data.matchRosters as Record<string, MatchRosterEntry[]>);
      }
      if (data.matchRooms) {
        setMatchRooms(data.matchRooms as Record<string, MatchRoomInfo>);
      }
      if (user?.isAdmin && adminUnlockToken) {
        void fetchAdminData(token, adminUnlockToken);
      }
      showToast(
        proofInput.category === 'Match Winning'
          ? 'Win Success screenshot submitted! You have left the tournament — waiting for admin review.'
          : 'Screenshot submitted! Waiting for admin review.'
      );
      return true;
    } catch {
      showToast('Network error while uploading screenshot proof.');
      return false;
    }
  };

  const handleUnlockAdmin = async (password: string): Promise<boolean> => {
    if (!token || !user?.isAdmin) return false;
    try {
      const res = await fetch('/api/admin/unlock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok || !data.adminUnlockToken) {
        showToast(data.error || 'Incorrect password.');
        return false;
      }
      const nextUnlock = data.adminUnlockToken as string;
      setAdminUnlockToken(nextUnlock);
      await fetchAdminData(token, nextUnlock);
      showToast(
        data.adminRole === 'sub'
          ? 'Third Admin panel unlocked (Top-Up & Room ID/PW only).'
          : 'Main Admin Review panel unlocked.'
      );
      return true;
    } catch {
      showToast('Network error while verifying admin password.');
      return false;
    }
  };

  const handleLockAdmin = () => {
    setAdminUnlockToken(null);
    setAdminProofs([]);
    setAdminOverview(null);
    showToast('Admin Review panel locked.');
  };

  const handleVerifyPlayerUid = async (payload: {
    uid: string;
    ign: string;
    level: number;
    likes: number;
    avatarUrl?: string;
    bannerUrl?: string;
  }): Promise<boolean> => {
    if (!token || !user?.isMainAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/freefire/verify-uid', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ ...payload, region: 'BD' }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not save verified UID.');
        return false;
      }
      await fetchAdminData(token, adminUnlockToken);
      showToast(`Saved UID ${payload.uid} (${payload.ign}) at Lv.${payload.level}.`);
      return true;
    } catch {
      showToast('Network error while verifying UID.');
      return false;
    }
  };

  const handleSaveMatchRoom = async (payload: {
    matchId: string;
    roomId: string;
    roomPassword: string;
    roomType: string;
    note?: string;
  }): Promise<boolean> => {
    if (!token || !user?.isAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/matches/room', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not publish Room ID & Password.');
        return false;
      }
      await Promise.all([fetchAdminData(token, adminUnlockToken), fetchMatchRooms(token)]);
      showToast(`Room ID & Password published for Match #${payload.matchId}!`);
      return true;
    } catch {
      showToast('Network error while publishing room details.');
      return false;
    }
  };

  const handleDeleteMatchRoom = async (matchId: string): Promise<boolean> => {
    if (!token || !user?.isAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch(`/api/admin/matches/room/${encodeURIComponent(matchId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
      });
      if (!res.ok) {
        showToast('Could not remove room.');
        return false;
      }
      await Promise.all([fetchAdminData(token, adminUnlockToken), fetchMatchRooms(token)]);
      showToast(`Removed Room ID & Password for Match #${matchId}.`);
      return true;
    } catch {
      showToast('Network error while removing room.');
      return false;
    }
  };

  const handleAdminEliminatePlayer = async (payload: {
    matchId: string;
    eliminatedUserId: string;
    killerUserId?: string;
    killsDelta?: number;
  }): Promise<boolean> => {
    if (!token || !user?.isMainAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/matches/eliminate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not process elimination.');
        return false;
      }
      if (data.matchRosters) {
        setMatchRosters(data.matchRosters as Record<string, MatchRosterEntry[]>);
      }
      if (Array.isArray(data.screens)) {
        setTournamentScreens(data.screens as TournamentScreenFeed[]);
      }
      if (Array.isArray(data.events)) {
        setTournamentEvents(data.events as TournamentLiveEvent[]);
      }
      if (data.event) {
        const ev = data.event as TournamentLiveEvent;
        seenTournEventIdsRef.current.add(ev.id);
        setLatestEliminationEvent(ev);
        playEliminationSoundEffect();
      }
      await fetchAdminData(token, adminUnlockToken);
      showToast(
        data.event?.killerName && data.event?.creditedCoins > 0
          ? `${data.event.eliminatedName} eliminated! ${data.event.killerName} +₹${data.event.creditedCoins} added!`
          : `${data.event?.eliminatedName || 'Player'} removed from match border & voice broadcast sent!`
      );
      return true;
    } catch {
      showToast('Network error while recording elimination.');
      return false;
    }
  };

  const handleSaveSupportWhatsapp = async (whatsappInput: string): Promise<boolean> => {
    if (!token || !user?.isMainAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/support', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ whatsapp: whatsappInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not update WhatsApp support link.');
        return false;
      }
      if (data.supportConfig) {
        setSupportConfig(data.supportConfig as SupportConfig);
      }
      persistUserVault(data.sealedVault as string | undefined, user);
      await fetchAdminData(token, adminUnlockToken);
      showToast(
        data.supportConfig?.whatsappDisplay
          ? `WhatsApp Support updated: ${data.supportConfig.whatsappDisplay}`
          : 'WhatsApp Support link updated!'
      );
      return true;
    } catch {
      showToast('Network error while saving WhatsApp support link.');
      return false;
    }
  };

  const handleAddSubAdmin = async (email: string, note?: string): Promise<boolean> => {
    if (!token || !user?.isMainAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/sub-admins', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ email, note }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not add Third Admin.');
        return false;
      }
      persistUserVault(data.sealedVault as string | undefined, user);
      await fetchAdminData(token, adminUnlockToken);
      showToast(`Third Admin added: ${email} (Top-Up & Room ID/PW only).`);
      return true;
    } catch {
      showToast('Network error while adding Third Admin.');
      return false;
    }
  };

  const handleRemoveSubAdmin = async (email: string, reason?: string): Promise<boolean> => {
    if (!token || !user?.isMainAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/sub-admins/remove', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ email, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not remove Third Admin.');
        return false;
      }
      persistUserVault(data.sealedVault as string | undefined, user);
      await fetchAdminData(token, adminUnlockToken);
      showToast(`Removed Admin access for ${data.removedEmail || email}.`);
      return true;
    } catch {
      showToast('Network error while removing Third Admin.');
      return false;
    }
  };

  const handleAdminTopUpUser = async (payload: {
    identifier: string;
    amount: number;
    note?: string;
  }): Promise<boolean> => {
    if (!token || !user?.isAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/topup/credit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not credit Top-Up coins.');
        return false;
      }
      persistUserVault(data.sealedVault as string | undefined, user);
      await fetchAdminData(token, adminUnlockToken);
      if (data.targetUser?.id === user.id) {
        const meRes = await fetch('/api/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData.user) {
            const meUser = meData.user as UserProfile;
            setUser(meUser);
            persistUserVault(meData.sealedVault as string | undefined, meUser);
          }
          if (Array.isArray(meData.transactions)) {
            setTransactions(meData.transactions as WalletTransaction[]);
          }
        }
      }
      showToast(
        `Credited +${Number(payload.amount).toFixed(2)} Top-Up Coins to @${data.targetUser?.username || payload.identifier}!`
      );
      return true;
    } catch {
      showToast('Network error while crediting Top-Up coins.');
      return false;
    }
  };

  const handleFulfillTopupOrder = async (orderId: string): Promise<boolean> => {
    if (!token || !user?.isAdmin || !adminUnlockToken) return false;
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/fulfill`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not mark Top-Up order Delivered.');
        return false;
      }
      await fetchAdminData(token, adminUnlockToken);
      showToast('Diamond Top-Up order marked Delivered!');
      return true;
    } catch {
      showToast('Network error while updating Top-Up order.');
      return false;
    }
  };

  const handleAdminDecision = async (
    proofId: string,
    decision: 'Success' | 'Rejected',
    adminNote?: string,
    overrideAmount?: number,
    killsCount?: number
  ): Promise<void> => {
    if (!token || !user?.isAdmin || !adminUnlockToken) {
      showToast('Admin password verification required.');
      return;
    }
    try {
      const res = await fetch(`/api/admin/proofs/${encodeURIComponent(proofId)}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ decision, adminNote, overrideAmount, killsCount }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.requiresUnlock) {
          setAdminUnlockToken(null);
        }
        showToast(data.error || 'Could not save decision.');
        return;
      }
      if (Array.isArray(data.proofs)) {
        setAdminProofs(data.proofs as ScreenshotProof[]);
        setProofs(
          (data.proofs as ScreenshotProof[]).filter((p) => p.userId === user.id)
        );
      }
      if (data.updatedAdminUser) {
        const updatedAdmin = data.updatedAdminUser as UserProfile;
        setUser(updatedAdmin);
        persistUserVault(data.sealedVault as string | undefined, updatedAdmin);
      }
      if (Array.isArray(data.adminTransactions)) {
        setTransactions(data.adminTransactions as WalletTransaction[]);
      }
      // Refresh admin's own state cleanly in case admin approved their own submission
      const meRes = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (meRes.ok) {
        const meData = await meRes.json();
        if (meData.user) {
          const meUser = meData.user as UserProfile;
          setUser(meUser);
          persistUserVault(meData.sealedVault as string | undefined, meUser);
        }
        if (Array.isArray(meData.transactions)) {
          setTransactions(meData.transactions as WalletTransaction[]);
        }
        if (Array.isArray(meData.proofs)) {
          setProofs(meData.proofs as ScreenshotProof[]);
        }
      }
      showToast(
        decision === 'Success'
          ? 'Proof marked Success and balance credited!'
          : 'Proof marked Rejected.'
      );
    } catch {
      showToast('Network error while processing review decision.');
    }
  };

  const handleUpdateProfile = async (payload: Partial<UserProfile>): Promise<boolean> => {
    if (!token) return false;
    try {
      const doPatch = () =>
        fetch('/api/me/profile', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
      let res = await doPatch();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doPatch();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not update profile.');
        return false;
      }
      const updatedUser = data.user as UserProfile;
      setUser(updatedUser);
      persistUserVault(data.sealedVault as string | undefined, updatedUser);
      return true;
    } catch {
      showToast('Network error while updating profile.');
      return false;
    }
  };

  const handleResetPassword = async (
    oldPassword: string,
    newPassword: string
  ): Promise<boolean> => {
    if (!token) return false;
    try {
      const doReset = () =>
        fetch('/api/me/password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ oldPassword, newPassword }),
        });
      let res = await doReset();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doReset();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not update password.');
        return false;
      }
      persistUserVault(data.sealedVault as string | undefined, user);
      showToast('Password updated successfully.');
      return true;
    } catch {
      showToast('Network error while updating password.');
      return false;
    }
  };

  const handleJoinLuckyDraw = async (): Promise<boolean> => {
    if (!token) return false;
    try {
      const doJoin = () =>
        fetch('/api/lucky-draw/join', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        });
      let res = await doJoin();
      if (res.status === 401 && (await attemptVaultRecovery(token))) {
        res = await doJoin();
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not join Lucky Draw.');
        return false;
      }
      if (data.user) setUser(data.user as UserProfile);
      if (Array.isArray(data.transactions)) setTransactions(data.transactions as WalletTransaction[]);
      if (data.luckyDraw) setLuckyDraw(data.luckyDraw as LuckyDrawState);
      persistUserVault(data.sealedVault as string | undefined, data.user as UserProfile);
      showToast(`Joined Lucky Draw! Your Slot #${data.slotNumber}`);
      if (user?.isMainAdmin && adminUnlockToken) {
        void fetchAdminData(token, adminUnlockToken);
      }
      return true;
    } catch {
      showToast('Network error while joining Lucky Draw.');
      return false;
    }
  };

  const handleLuckyDrawSelectWinner = async (
    winnerUserId: string,
    roundId?: string
  ): Promise<boolean> => {
    if (!token || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/lucky-draw/select-winner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ winnerUserId, roundId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not select Lucky Draw winner.');
        return false;
      }
      if (data.luckyDraw) {
        setLuckyDraw(data.luckyDraw as LuckyDrawState);
        setAdminOverview((prev) =>
          prev ? { ...prev, luckyDraw: data.luckyDraw as LuckyDrawState } : prev
        );
      }
      void fetchAdminData(token, adminUnlockToken);
      showToast('Lucky Draw winner selected!');
      return true;
    } catch {
      showToast('Network error while selecting winner.');
      return false;
    }
  };

  const handleLuckyDrawRemoveWinner = async (
    roundId?: string,
    reason?: string
  ): Promise<boolean> => {
    if (!token || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/lucky-draw/remove-winner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ roundId, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not remove Lucky Draw winner.');
        return false;
      }
      if (data.luckyDraw) {
        setLuckyDraw(data.luckyDraw as LuckyDrawState);
        setAdminOverview((prev) =>
          prev ? { ...prev, luckyDraw: data.luckyDraw as LuckyDrawState } : prev
        );
      }
      void fetchAdminData(token, adminUnlockToken);
      showToast('Lucky Draw winner removed.');
      return true;
    } catch {
      showToast('Network error while removing winner.');
      return false;
    }
  };

  const handleLuckyDrawStartSpin = async (roundId?: string): Promise<boolean> => {
    if (!token || !adminUnlockToken) return false;
    try {
      const res = await fetch('/api/admin/lucky-draw/start-spin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Admin-Unlock': adminUnlockToken,
        },
        body: JSON.stringify({ roundId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not start Live Lucky Draw.');
        return false;
      }
      if (data.luckyDraw) {
        setLuckyDraw(data.luckyDraw as LuckyDrawState);
        setAdminOverview((prev) =>
          prev ? { ...prev, luckyDraw: data.luckyDraw as LuckyDrawState } : prev
        );
      }
      showToast('Live 14-second Lucky Draw started!');
      return true;
    } catch {
      showToast('Network error while starting Lucky Draw.');
      return false;
    }
  };

  const handleJoinTapTap = async (entryCoins = 30): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await fetch('/api/taptap/join', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ entryCoins }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not join Tap-Tap Duel.');
        return false;
      }
      if (data.tapTap) {
        setTapTap(data.tapTap as TapTapState);
      }
      if (data.user) {
        const updated = data.user as UserProfile;
        setUser(updated);
        persistUserVault(data.sealedVault as string | undefined, updated);
      }
      if (Array.isArray(data.transactions)) {
        setTransactions(data.transactions as WalletTransaction[]);
      }
      showToast(`Joined ₹${entryCoins} Tap-Tap Like Duel!`);
      return true;
    } catch {
      showToast('Network error while joining Tap-Tap Duel.');
      return false;
    }
  };

  const handleLeaveTapTap = async (): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await fetch('/api/taptap/leave', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not leave Tap-Tap lobby.');
        return false;
      }
      if (data.tapTap) {
        setTapTap(data.tapTap as TapTapState);
      }
      if (data.user) {
        const updated = data.user as UserProfile;
        setUser(updated);
        persistUserVault(data.sealedVault as string | undefined, updated);
      }
      if (Array.isArray(data.transactions)) {
        setTransactions(data.transactions as WalletTransaction[]);
      }
      showToast('Left lobby — entry Coins refunded.');
      return true;
    } catch {
      showToast('Network error while leaving Tap-Tap lobby.');
      return false;
    }
  };

  const handleSendTapDelta = useCallback(
    (matchId: string, delta: number) => {
      if (!token || delta <= 0) return;
      const ws = tapTapWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'taptap:tap', matchId, delta }));
        return;
      }
      void fetch('/api/taptap/tap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ matchId, delta }),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as { tapTap?: TapTapState };
          if (data.tapTap) {
            setTapTap((prev) => syncAfterTapTapCompletion(token, prev, data.tapTap!));
          }
        })
        .catch(() => {});
    },
    [token, syncAfterTapTapCompletion]
  );

  const handleReadyTapTap = async (matchId?: string, ready = true): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await fetch('/api/taptap/ready', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ matchId, ready }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not update Ready status.');
        return false;
      }
      if (data.tapTap) {
        setTapTap(data.tapTap as TapTapState);
      }
      showToast(ready ? 'You are READY! Waiting for opponent / Admin Start.' : 'Ready cancelled.');
      return true;
    } catch {
      showToast('Network error while updating Ready status.');
      return false;
    }
  };

  const handleSendTapTapRtcSignal = useCallback(
    (
      matchId: string,
      toUserId: string,
      signalType: 'offer' | 'answer' | 'ice' | 'mic-state',
      data: unknown
    ) => {
      const ws = tapTapWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'taptap:rtc',
            matchId,
            toUserId,
            signalType,
            data,
          })
        );
      }
    },
    []
  );

  const handleSubscribeTapTapRtc = useCallback(
    (listener: (msg: TapTapRtcSignalMessage) => void) => {
      tapTapRtcListenersRef.current.add(listener);
      return () => {
        tapTapRtcListenersRef.current.delete(listener);
      };
    },
    []
  );

  const handleSendTapTapVoiceChunk = useCallback(
    (matchId: string, toUserId: string, sampleRate: number, pcmB64: string) => {
      const ws = tapTapWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 256 * 1024) {
        ws.send(
          JSON.stringify({
            type: 'taptap:voice',
            matchId,
            toUserId,
            sampleRate,
            pcmB64,
          })
        );
      }
    },
    []
  );

  const handleSubscribeTapTapVoice = useCallback(
    (listener: (msg: TapTapVoiceChunkMessage) => void) => {
      tapTapVoiceListenersRef.current.add(listener);
      return () => {
        tapTapVoiceListenersRef.current.delete(listener);
      };
    },
    []
  );

  const handleAdminStartTapTap = async (
    matchId?: string,
    entryCoins?: number
  ): Promise<boolean> => {
    if (!token || !user?.isMainAdmin) return false;
    try {
      const res = await fetch('/api/admin/taptap/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ matchId, entryCoins }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not start Tap-Tap Duel.');
        return false;
      }
      if (data.tapTap) {
        setTapTap(data.tapTap as TapTapState);
      }
      if (adminUnlockToken) {
        void fetchAdminData(token, adminUnlockToken);
      }
      showToast(
        entryCoins
          ? `₹${entryCoins} Tap-Tap 60s Duel started! 5-min both-tap gate active!`
          : 'Tap-Tap 60s Duel started! 5-min both-tap gate active!'
      );
      return true;
    } catch {
      showToast('Network error while starting Tap-Tap Duel.');
      return false;
    }
  };

  const handleAdminCancelTapTap = async (matchId: string): Promise<boolean> => {
    if (!token || !user?.isMainAdmin) return false;
    try {
      const res = await fetch('/api/admin/taptap/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ matchId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not refund Tap-Tap lobby.');
        return false;
      }
      if (data.tapTap) {
        setTapTap(data.tapTap as TapTapState);
      }
      if (adminUnlockToken) {
        void fetchAdminData(token, adminUnlockToken);
      }
      showToast('Tap-Tap lobby refunded.');
      return true;
    } catch {
      showToast('Network error while refunding Tap-Tap lobby.');
      return false;
    }
  };

  const openProofModal = (
    category: ProofCategory,
    defaultRef = '',
    defaultAmount = ''
  ) => {
    setProofModalConfig({
      open: true,
      category,
      ref: defaultRef,
      amount: defaultAmount,
    });
  };

  if (restoringSession) {
    return (
      <div className="min-h-screen bg-[#090A16] text-slate-100 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border border-indigo-400/40 mx-auto animate-pulse">
            <ResilientImage
              src={APP_ASSETS.logo}
              alt="NP Battle"
              className="w-full h-full object-cover"
            />
          </div>
          <p className="text-sm font-semibold text-slate-300">Loading your wallet &amp; account...</p>
        </div>
      </div>
    );
  }

  // Mandatory Register / Login Gate + Mandatory Device Permissions Check
  if (!token || !user) {
    return (
      <>
        <AuthGateView
          language={language}
          initialMode={authInitialMode}
          defaultIdentifier={lastIdentifier}
          preservedNotice={logoutPreservedMsg}
          supportConfig={supportConfig}
          permissionsAllGranted={permissionsSnapshot.allGranted}
          onOpenPermissions={() => setShowPermissionsModal(true)}
          onChangeLanguage={(lang) => {
            setLanguage(lang);
            showToast(lang === 'en' ? 'Language set to English' : 'भाषा नेपालीमा सेट गरियो');
          }}
          onAuthSuccess={handleAuthSuccess}
        />
        <MobilePermissionsModal
          isOpen={showPermissionsModal}
          language={language}
          mandatoryBlock={!permissionsSnapshot.allGranted}
          onClose={() => setShowPermissionsModal(false)}
          onPermissionsChange={(snap) => setPermissionsSnapshot(snap)}
          onNotify={showToast}
        />
        <OfflineIndicator />
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1B1E3B] border border-indigo-400/40 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-2xl shadow-xl max-w-[92vw] text-center"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  const totalBalance = user.depositBalance + user.winningBalance + user.earnedCoins;
  const pendingAdminProofs = user.isAdmin
    ? adminProofs.filter(
        (p) =>
          p.status === 'Pending Review' &&
          (user.isMainAdmin || p.category === 'Payment Deposit')
      ).length
    : 0;
  const pendingDiamondOrders = user.isAdmin
    ? adminOverview?.topupOrders?.filter((o) => o.fulfillmentStatus !== 'Delivered').length ?? 0
    : 0;
  const pendingAdminCount = pendingAdminProofs + pendingDiamondOrders;

  const navItems: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'earn', label: 'Earn', icon: Coins },
    { id: 'play', label: 'Play', icon: Gamepad2 },
    { id: 'messenger', label: 'Messenger', icon: MessageCircle },
    { id: 'topup', label: 'Top Up', icon: ShoppingCart },
    { id: 'account', label: 'Account', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#090A16] text-slate-100 flex flex-col">
      {/* Top Bar matching screenshots */}
      <header className="sticky top-0 z-30 h-[54px] bg-[#0B0D1D]/95 backdrop-blur-md border-b border-white/8">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Avatar + USERNAME + REFERRAL */}
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="flex items-center gap-2.5 min-w-0 text-left shrink-0"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-indigo-400/40 shrink-0">
              <ResilientImage
                src={user.avatarUrl || APP_ASSETS.logo}
                alt="NP Gaming Tournament"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="leading-tight min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white truncate max-w-[140px] sm:max-w-[200px]">
                {user.username.toUpperCase()}
              </div>
              <div className="text-[10px] font-medium text-amber-300/90 truncate">
                NP Gaming Tournament · <span className="font-mono">{user.referralCode}</span>
              </div>
            </div>
          </button>

          {/* Center: Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'earn') {
                      setWalletInitialSubView(user.isAdmin && pendingAdminCount > 0 ? 'admin' : 'overview');
                    }
                    setActiveTab(item.id);
                  }}
                  className={`relative text-sm font-semibold whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                    active
                      ? 'text-white border-[#6D5DF6]'
                      : 'text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                  {item.id === 'earn' && pendingAdminCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-400 text-[#090A16]">
                      {pendingAdminCount}
                    </span>
                  )}
                  {item.id === 'messenger' && !user.isAdmin && messengerUnreadCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-400 text-[#090A16]">
                      {messengerUnreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Owner Bell (Main Admin ONLY) + Download App + Screenshot Proof + Globe + Support + Red Coin Pill */}
          <div className="flex items-center gap-1.5 shrink-0">
            {user.isMainAdmin && (
              <button
                type="button"
                onClick={() => setShowAdminNotifsModal(true)}
                aria-label="Owner Live Notifications"
                title="Owner Live Notifications (sagartmagar05@gmail.com only)"
                className="relative w-8 h-8 rounded-full bg-[#161932] hover:bg-[#1E2242] border border-amber-400/45 text-amber-300 flex items-center justify-center transition-colors shrink-0"
              >
                <Bell className="w-4 h-4" />
                {adminUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums shadow">
                    {adminUnreadCount > 99 ? '99+' : adminUnreadCount}
                  </span>
                )}
              </button>
            )}
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => openProofModal('Match Winning', 'Match #9601', '1200')}
              aria-label="Upload Screenshot Proof"
              title="Upload Screenshot Proof"
              className="w-8 h-8 rounded-full bg-[#161932] hover:bg-[#1E2242] border border-indigo-400/30 text-indigo-300 flex items-center justify-center transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = language === 'en' ? 'ne' : 'en';
                setLanguage(next);
                showToast(next === 'en' ? 'Language: English' : 'भाषा: नेपाली');
              }}
              aria-label="Toggle Language"
              className="w-8 h-8 rounded-full bg-[#161932] hover:bg-[#1E2242] border border-white/10 text-sky-400 flex items-center justify-center transition-colors"
            >
              <Globe className="w-4 h-4" />
            </button>
            {supportConfig.whatsappUrl ? (
              <a
                href={supportConfig.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp Customer Support"
                title="WhatsApp Customer Support"
                className="w-8 h-8 rounded-full bg-[#161932] hover:bg-[#1E2242] border border-emerald-400/40 overflow-hidden flex items-center justify-center transition-colors shrink-0"
              >
                <ResilientImage
                  src={APP_ASSETS.whatsappLogo}
                  alt="WhatsApp Support"
                  className="w-full h-full object-cover"
                />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setWalletInitialSubView('proofs');
                  setActiveTab('earn');
                }}
                aria-label="WhatsApp Customer Support"
                title="WhatsApp Customer Support"
                className="w-8 h-8 rounded-full bg-[#161932] hover:bg-[#1E2242] border border-emerald-400/40 overflow-hidden flex items-center justify-center transition-colors shrink-0"
              >
                <ResilientImage
                  src={APP_ASSETS.whatsappLogo}
                  alt="WhatsApp Support"
                  className="w-full h-full object-cover"
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setWalletInitialSubView('add');
                setActiveTab('earn');
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-500 border border-rose-400/40 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Coins className="w-3.5 h-3.5 text-amber-300" />
              <span className="tabular-nums font-mono">{totalBalance.toFixed(2)}</span>
              <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center">
                <Plus className="w-3 h-3 text-white" />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:pb-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {activeTab === 'earn' && (
              <WalletProofView
                depositBalance={user.depositBalance}
                winningBalance={user.winningBalance}
                earnedCoins={user.earnedCoins}
                transactions={transactions}
                proofs={proofs}
                adminProofs={adminProofs}
                adminOverview={adminOverview}
                isAdmin={user.isAdmin}
                isMainAdmin={Boolean(user.isMainAdmin)}
                isAdminUnlocked={Boolean(adminUnlockToken)}
                initialSubView={walletInitialSubView}
                messengerContacts={messengerContacts}
                onCancelQrDeposit={() => showToast('QR deposit session cancelled.')}
                onWithdraw={handleWithdraw}
                onTransferBalance={handleTransferBalance}
                onWatchAdCoin={() =>
                  showToast('Earn coins by winning matches or depositing via Instant QR.')
                }
                onSubmitProof={handleSubmitProof}
                onAdminDecision={handleAdminDecision}
                onVerifyPlayerUid={handleVerifyPlayerUid}
                onSaveMatchRoom={handleSaveMatchRoom}
                onDeleteMatchRoom={handleDeleteMatchRoom}
                onSaveSupportWhatsapp={handleSaveSupportWhatsapp}
                onAddSubAdmin={handleAddSubAdmin}
                onRemoveSubAdmin={handleRemoveSubAdmin}
                onAdminTopUpUser={handleAdminTopUpUser}
                onFulfillTopupOrder={handleFulfillTopupOrder}
                onLuckyDrawSelectWinner={handleLuckyDrawSelectWinner}
                onLuckyDrawRemoveWinner={handleLuckyDrawRemoveWinner}
                onLuckyDrawStartSpin={handleLuckyDrawStartSpin}
                onAdminStartTapTap={handleAdminStartTapTap}
                onAdminCancelTapTap={handleAdminCancelTapTap}
                onAdminEliminatePlayer={handleAdminEliminatePlayer}
                onUnlockAdmin={handleUnlockAdmin}
                onLockAdmin={handleLockAdmin}
                onRefreshAdminProofs={() => {
                  if (token && user.isAdmin && adminUnlockToken) {
                    void fetchAdminData(token, adminUnlockToken);
                  }
                }}
                onOpenProofModal={openProofModal}
              />
            )}

            {activeTab === 'play' && (
              <PlayArenaView
                matches={matches}
                currentUser={user}
                matchRosters={matchRosters}
                matchRooms={matchRooms}
                luckyDraw={luckyDraw}
                tapTap={tapTap}
                tournamentScreens={tournamentScreens}
                tournamentEvents={tournamentEvents}
                isSharingMyScreen={isSharingMyScreen}
                sharingMatchId={sharingMatchId}
                onStartScreenShare={(mId) => void startTournamentScreenShare(mId, false)}
                onStopScreenShare={stopTournamentScreenShare}
                supportConfig={supportConfig}
                onJoinMatch={handleJoinMatch}
                onMarkMatchLoss={handleMarkMatchLoss}
                onLookupFreeFireUid={handleLookupFreeFireUid}
                onJoinLuckyDraw={handleJoinLuckyDraw}
                onRefreshLuckyDraw={() => {
                  if (token) void fetchLuckyDraw(token);
                }}
                onJoinTapTap={handleJoinTapTap}
                onLeaveTapTap={handleLeaveTapTap}
                onReadyTapTap={handleReadyTapTap}
                onSendTapDelta={handleSendTapDelta}
                onRefreshTapTap={() => {
                  if (token) void fetchTapTap(token);
                }}
                onSendTapTapRtcSignal={handleSendTapTapRtcSignal}
                onSubscribeTapTapRtc={handleSubscribeTapTapRtc}
                onSendTapTapVoiceChunk={handleSendTapTapVoiceChunk}
                onSubscribeTapTapVoice={handleSubscribeTapTapVoice}
                onAdminStartTapTap={handleAdminStartTapTap}
                onGoToWithdraw={() => {
                  setWalletInitialSubView('withdraw');
                  setActiveTab('earn');
                }}
                onRefreshRosters={() => {
                  if (token) void fetchMatchRosters(token);
                }}
                onRefreshRooms={() => {
                  if (token) void fetchMatchRooms(token);
                }}
                onWatchAdCoin={() =>
                  showToast('Watch & Earn ads are queued for verified events. Join matches or add QR funds!')
                }
                adsWatchedCount={0}
                onOpenProofModal={openProofModal}
                onNotify={showToast}
              />
            )}

            {activeTab === 'topup' && (
              <TopUpStoreView
                availableCoins={totalBalance}
                uid={user.uid}
                ign={user.ign}
                orders={orders}
                onLookupFreeFireUid={handleLookupFreeFireUid}
                onBuyPackage={handleBuyPackage}
                onGoToAddCoins={() => {
                  setWalletInitialSubView('add');
                  setActiveTab('earn');
                }}
              />
            )}

            {activeTab === 'account' && (
              <AccountAuthView
                user={user}
                orders={orders}
                language={language}
                pendingAdminCount={pendingAdminCount}
                supportConfig={supportConfig}
                onChangeLanguage={(lang) => {
                  setLanguage(lang);
                  showToast(lang === 'en' ? 'Language set to English' : 'भाषा नेपालीमा सेट गरियो');
                }}
                onUpdateProfile={handleUpdateProfile}
                onResetPassword={handleResetPassword}
                onNavigateWallet={(sub) => {
                  setWalletInitialSubView(sub);
                  setActiveTab('earn');
                }}
                onNavigatePlay={() => setActiveTab('play')}
                onOpenProofModal={openProofModal}
                onOpenPermissions={() => setShowPermissionsModal(true)}
                onLogout={handleLogout}
                onNotify={showToast}
              />
            )}
            {activeTab === 'messenger' && (
              <MessengerView
                currentUser={user}
                contacts={messengerContacts}
                selectedPeerId={selectedMessengerPeerId}
                messages={
                  selectedMessengerPeerId
                    ? messengerThreads[selectedMessengerPeerId] || []
                    : []
                }
                loadingMessages={loadingMessengerThread}
                typingUserIds={typingUserIds}
                notifPermission={deviceNotifPermission}
                onRequestNotifPermission={handleRequestNonAdminMessageNotif}
                onSelectPeer={(peerId) => setSelectedMessengerPeerId(peerId)}
                onRefreshDirectory={() => {
                  if (token) void fetchMessengerDirectory(token);
                }}
                onSendMessage={handleSendDirectMessage}
                onDeleteMessage={handleDeleteDirectMessage}
                onTyping={handleSendMessengerTyping}
                onStartVoiceCall={handleStartVoiceCall}
                onOpenTransferCoins={() => {
                  setWalletInitialSubView('transfer');
                  setActiveTab('earn');
                }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar: Earn | Play | Messenger | Top Up | Account */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-[#0B0D1D]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'earn') {
                  setWalletInitialSubView(user.isAdmin && pendingAdminCount > 0 ? 'admin' : 'overview');
                }
                setActiveTab(item.id);
              }}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#8375FF]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon
                className={`w-5 h-5 ${
                  item.id === 'earn' && active ? 'text-amber-400' : ''
                }`}
              />
              <span className="text-[10px] font-semibold tracking-tight">{item.label}</span>
              {item.id === 'earn' && pendingAdminCount > 0 && (
                <span className="absolute top-1.5 right-3.5 w-2 h-2 rounded-full bg-amber-400" />
              )}
              {item.id === 'messenger' && messengerUnreadCount > 0 && (
                <span className="absolute top-1.5 right-3.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-400 text-[#090A16] text-[9px] font-extrabold flex items-center justify-center">
                  {messengerUnreadCount > 9 ? '9+' : messengerUnreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Global Live Voice Call Overlay Modal (works across all tabs; excluded for admins) */}
      <VoiceCallModal
        call={user.isAdmin ? null : activeVoiceCall}
        currentUserId={user.id}
        onAccept={handleAcceptVoiceCall}
        onDecline={handleDeclineVoiceCall}
        onEnd={handleEndVoiceCall}
        onSendRtc={handleSendCallRtc}
        onSendVoiceChunk={handleSendCallVoiceChunk}
        onSubscribeCallRtc={handleSubscribeCallRtc}
        onSubscribeCallVoice={handleSubscribeCallVoice}
      />

      {/* Quick Screenshot Proof Modal */}
      <ProofModal
        key={`${proofModalConfig.category}-${proofModalConfig.ref}-${proofModalConfig.open}`}
        isOpen={proofModalConfig.open}
        defaultCategory={proofModalConfig.category}
        defaultRef={proofModalConfig.ref}
        defaultAmount={proofModalConfig.amount}
        onClose={() => setProofModalConfig((p) => ({ ...p, open: false }))}
        onSubmit={async (proof) => {
          const ok = await handleSubmitProof(proof);
          if (ok) {
            setWalletInitialSubView('proofs');
            setActiveTab('earn');
          }
          return ok;
        }}
      />

      {/* Mandatory Mobile Device Permissions Gate & Manager */}
      <MobilePermissionsModal
        isOpen={showPermissionsModal || (permissionsChecked && !permissionsSnapshot.allGranted)}
        language={language}
        username={user.username}
        mandatoryBlock={!permissionsSnapshot.allGranted}
        onClose={() => {
          if (!permissionsSnapshot.allGranted) return;
          setShowPermissionsModal(false);
        }}
        onPermissionsChange={(snap) => setPermissionsSnapshot(snap)}
        onUpdatePushPreference={(enabled) =>
          handleUpdateProfile({ pushNotifications: enabled })
        }
        onNotify={showToast}
      />

      {/* Foldable Floating Overlay HUD (drag, fold/unfold, Watch-Only preview, PiP popout) */}
      <FoldableOverlayHUD
        user={user}
        screenFeeds={tournamentScreens}
        latestEvent={latestEliminationEvent}
        isSharingMyScreen={isSharingMyScreen}
        sharingMatchId={sharingMatchId}
        onStartScreenShare={(mId) => void startTournamentScreenShare(mId, false)}
        onStopScreenShare={stopTournamentScreenShare}
        onNavigateTab={(tab, walletSub) => {
          if (walletSub) setWalletInitialSubView(walletSub);
          setActiveTab(tab);
        }}
        onNotify={showToast}
      />

      {/* Owner-Only Live Notification Drawer & Floating Banner (sagartmagar05@gmail.com ONLY) */}
      {user.isMainAdmin && (
        <AdminNotificationsModal
          isOpen={showAdminNotifsModal}
          notifications={adminNotifications}
          unreadCount={adminUnreadCount}
          devicePermission={deviceNotifPermission}
          onRequestDevicePermission={handleRequestDeviceNotifPermission}
          onMarkRead={(id) => void handleMarkAdminNotifRead(id, false)}
          onMarkAllRead={() => void handleMarkAdminNotifRead(undefined, true)}
          onSelectNotification={handleNavigateFromAdminNotif}
          onClose={() => setShowAdminNotifsModal(false)}
        />
      )}

      <AnimatePresence>
        {user.isMainAdmin && liveOwnerAlert && (
          <motion.div
            initial={{ opacity: 0, y: -18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[94vw] max-w-md bg-[#121633]/95 backdrop-blur-md border border-amber-400/60 rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => handleNavigateFromAdminNotif(liveOwnerAlert)}
              className="flex items-center gap-2.5 text-left min-w-0 flex-1"
            >
              <span className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-amber-300 animate-bounce" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-extrabold text-amber-200 truncate">
                  {liveOwnerAlert.title}
                </span>
                <span className="block text-[11px] text-slate-200 line-clamp-2 leading-snug">
                  {liveOwnerAlert.message}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLiveOwnerAlert(null)}
              aria-label="Dismiss alert"
              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-slate-200 shrink-0"
            >
              OK
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Offline Indicator */}
      <OfflineIndicator />

      {/* Non-blocking Toast Banner */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1B1E3B] border border-indigo-400/40 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-2xl shadow-xl max-w-[92vw] text-center"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
