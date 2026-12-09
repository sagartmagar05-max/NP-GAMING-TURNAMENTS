export type AppTab = 'earn' | 'play' | 'messenger' | 'topup' | 'account';
export type AppLanguage = 'en' | 'ne';

export type MatchOutcome = 'active' | 'win_submitted' | 'loss';

export type AdminRole = 'none' | 'main' | 'sub';

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  mobile: string;
  dob: string;
  gender: 'Male' | 'Female';
  referralCode: string;
  ownReferralCode?: string;
  referredByCode?: string;
  uid: string;
  ign: string;
  ffLevel?: number;
  ffLikes?: number;
  ffGuildName?: string;
  ffRegion?: string;
  ffAvatarUrl?: string;
  ffBannerUrl?: string;
  avatarUrl?: string;
  depositBalance: number;
  winningBalance: number;
  earnedCoins: number;
  matchesPlayed: number;
  totalKilled: number;
  amountWon: number;
  joinedMatchIds: string[];
  matchOutcomes: Record<string, MatchOutcome>;
  pushNotifications: boolean;
  isAdmin: boolean;
  isMainAdmin?: boolean;
  adminRole?: AdminRole;
}

export type TournamentCategoryId =
  | 'survival-aim-off'
  | 'per-kill'
  | 'survival'
  | 'free-match'
  | 'duo'
  | 'squad'
  | 'per-kill-2';

export interface TournamentCategory {
  id: TournamentCategoryId;
  title: string;
  subtitle: string;
  image: string;
}

export interface ChallengeCategory {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  comingSoon?: boolean;
  bannerTag?: string;
}

export interface MatchItem {
  id: string;
  categoryId: TournamentCategoryId;
  title: string;
  mode: 'Solo' | 'Duo' | 'Squad';
  map: string;
  date: string;
  time: string;
  prizePool: number;
  perKill: number;
  entryCoins: number;
  totalPlayers: number;
  joinedPlayers: number;
  status: 'upcoming' | 'ongoing' | 'results';
  bannerTitle: string;
  rules: string[];
  image: string;
  prizeNote?: string;
  isWatchAndEarn?: boolean;
}

export interface DiamondPackage {
  id: string;
  title: string;
  diamondsLabel: string;
  coins: number;
  isTop?: boolean;
}

export interface WalletTransaction {
  id: string;
  userId?: string;
  type:
    | 'deposit'
    | 'withdraw'
    | 'match_join'
    | 'topup'
    | 'earned_coins'
    | 'winning'
    | 'lucky_draw'
    | 'taptap'
    | 'transfer';
  title: string;
  amount: number;
  direction: 'credit' | 'debit';
  status: 'Completed' | 'Pending' | 'Rejected';
  timestamp: string;
  detail: string;
}

export interface DiamondOrder {
  id: string;
  userId: string;
  packageTitle: string;
  coins: number;
  uid: string;
  ign: string;
  status: 'Completed' | 'Pending';
  timestamp: string;
  fulfillmentStatus?: 'Pending Delivery' | 'Delivered';
  fulfilledBy?: string;
  fulfilledAt?: string;
  username?: string;
  userEmail?: string;
}

export type ProofCategory = 'Payment Deposit' | 'Match Winning';
export type ProofStatus = 'Pending Review' | 'Success' | 'Rejected';

export interface ScreenshotProof {
  id: string;
  userId: string;
  username: string;
  userEmail: string;
  category: ProofCategory;
  referenceId: string;
  matchId?: string;
  perKillRate?: number;
  amountValue: number;
  amountLabel: string;
  notes: string;
  imageDataUrl: string;
  fileName: string;
  submittedAt: string;
  status: ProofStatus;
  adminNote?: string;
  reviewedAt?: string;
}

export interface MatchRoomInfo {
  matchId: string;
  roomId?: string;
  roomPassword?: string;
  roomType?: string;
  note?: string;
  updatedBy?: string;
  locked?: boolean;
  unlockTimeNpt?: string;
  matchTimeNpt?: string;
  updatedAt: string;
}

export interface MatchRosterEntry {
  slotNumber: number;
  matchId: string;
  userId: string;
  username: string;
  playerUid: string;
  playerIgn: string;
  playerLevel: number;
  playerLikes: number;
  playerGuildName?: string;
  playerRegion?: string;
  playerAvatarUrl?: string;
  playerBannerUrl?: string;
  joinedAt: string;
  joinedAtMs: number;
}

export interface OnlineUserPresence {
  userId: string;
  username: string;
  email: string;
  currentTab: string;
  lastSeenAgoSec: number;
  isSubAdmin?: boolean;
}

export interface OfflineUserPresence {
  userId: string;
  username: string;
  email: string;
  joinedMatchesCount: number;
  lastSeenAgoSec: number | null;
  lastActiveLabel: string;
  createdAt: string;
  isSubAdmin?: boolean;
}

export interface FreeFireProfileRecord {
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
  updatedAt: string;
}

export interface PendingUidLookup {
  uid: string;
  ign: string;
  requestedBy: string;
  requestedAt: string;
}

export interface SupportConfig {
  whatsappUrl: string;
  whatsappDisplay: string;
}

export interface SubAdminRecord {
  email: string;
  normalizedEmail: string;
  addedBy: string;
  addedAt: string;
  note?: string;
  registered?: boolean;
  username?: string;
}

export interface RevokedSubAdminRecord {
  email: string;
  normalizedEmail: string;
  removedBy: string;
  removedAt: string;
  reason?: string;
  username?: string;
}

export interface ReferredUserSummary {
  id: string;
  username: string;
  email: string;
  mobile: string;
  uid: string;
  ign: string;
  joinedMatchesCount: number;
  referredByCode: string;
  createdAt: string;
}

export interface ReferralAccountGroup {
  userId: string;
  username: string;
  email: string;
  ownReferralCode: string;
  isMainAdmin: boolean;
  referredCount: number;
  referredUsers: ReferredUserSummary[];
}

export interface UnmatchedReferralCodeGroup {
  code: string;
  referredCount: number;
  referredUsers: ReferredUserSummary[];
}

export interface ReferralReport {
  totalAccounts: number;
  totalReferredUsers: number;
  activeReferrerAccounts: number;
  accounts: ReferralAccountGroup[];
  unmatchedCodes: UnmatchedReferralCodeGroup[];
}

export interface LuckyDrawParticipant {
  slotNumber: number;
  userId: string;
  username: string;
  uid?: string;
  ign?: string;
  joinedAt: string;
  joinedAtMs: number;
}

export interface LuckyDrawRound {
  id: string;
  dayKey: string;
  tierIndex: 1 | 2 | 3;
  title: string;
  entryCoins: number;
  prizeCoins: number;
  maxPlayers: number;
  status: 'open' | 'spinning' | 'completed';
  participants: LuckyDrawParticipant[];
  presetWinnerUserId?: string;
  presetWinnerUsername?: string;
  spinStartedAtMs?: number;
  spinEndsAtMs?: number;
  spinTargetUserId?: string;
  spinTargetUsername?: string;
  spinTargetSlotNumber?: number;
  winnerUserId?: string;
  winnerUsername?: string;
  winnerSlotNumber?: number;
  prizeCredited?: boolean;
  prizeCreditedAt?: string;
  winnerRemoved?: boolean;
  removedWinnerReason?: string;
  createdAt: string;
  completedAt?: string;
}

export interface LuckyDrawState {
  dayKey: string;
  serverNowMs: number;
  activeRound: LuckyDrawRound | null;
  rounds: LuckyDrawRound[];
  userJoinedTodayCount: number;
  maxDailyJoins: number;
  tiers: {
    tierIndex: 1 | 2 | 3;
    title: string;
    entryCoins: number;
    prizeCoins: number;
    maxPlayers: number;
  }[];
}

export interface TapTapPlayer {
  slotNumber: 1 | 2;
  userId: string;
  username: string;
  uid?: string;
  ign?: string;
  ready?: boolean;
  hasStartedTapping?: boolean;
  taps: number;
  joinedAt: string;
  joinedAtMs: number;
}

export interface TapTapMatch {
  id: string;
  tierIndex?: 1 | 2 | 3 | 4;
  entryCoins: number;
  prizeCoins: number;
  maxPlayers: 2;
  durationSec: number;
  status: 'waiting' | 'ready' | 'awaiting_taps' | 'countdown' | 'playing' | 'completed';
  dateKey?: string;
  players: TapTapPlayer[];
  startedByAdmin?: string;
  tapGateEndsAtMs?: number;
  countdownEndsAtMs?: number;
  battleStartsAtMs?: number;
  battleEndsAtMs?: number;
  winnerUserId?: string;
  winnerUsername?: string;
  winnerTaps?: number;
  isTie?: boolean;
  timeoutDraw?: boolean;
  prizeCredited?: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface TapTapRtcSignalMessage {
  type: 'taptap:rtc';
  matchId: string;
  fromUserId: string;
  signalType: 'offer' | 'answer' | 'ice' | 'mic-state';
  data: unknown;
}

export interface TapTapVoiceChunkMessage {
  type: 'taptap:voice';
  matchId: string;
  fromUserId: string;
  sampleRate: number;
  pcmB64: string;
}

export interface TapTapTierSummary {
  tierIndex: 1 | 2 | 3 | 4;
  entryCoins: number;
  prizeCoins: number;
  durationSec: number;
  openMatch: TapTapMatch | null;
  readyMatch: TapTapMatch | null;
  liveMatch: TapTapMatch | null;
}

export interface TapTapState {
  serverNowMs: number;
  unlimited?: boolean;
  durationSec?: number;
  tiers?: TapTapTierSummary[];
  openMatch: TapTapMatch | null;
  readyMatch?: TapTapMatch | null;
  readyMatches?: TapTapMatch[];
  liveMatch: TapTapMatch | null;
  liveMatches?: TapTapMatch[];
  lastCompletedMatch: TapTapMatch | null;
  recentMatches: TapTapMatch[];
}

export interface DownloadableFileItem {
  id: string;
  title: string;
  fileName: string;
  description: string;
  sizeLabel: string;
  mimeType: string;
  kind: 'app' | 'file' | 'apk';
  isPrimaryApp?: boolean;
  isBuiltIn?: boolean;
  downloadUrl: string;
  externalUrl?: string;
  uploadedBy?: string;
  createdAt: string;
}

export interface AdminOverviewData {
  isSubAdmin?: boolean;
  onlineCount?: number;
  onlineUsers?: OnlineUserPresence[];
  offlineCount?: number;
  offlineUsers?: OfflineUserPresence[];
  totalRegisteredUsers?: number;
  totalJoinedEntries?: number;
  uniqueJoinedUsers?: number;
  joinedByMatch?: {
    matchId: string;
    count: number;
    players: MatchRosterEntry[];
  }[];
  verifiedProfiles?: FreeFireProfileRecord[];
  pendingUidLookups?: PendingUidLookup[];
  adminRooms?: Record<string, MatchRoomInfo>;
  topupOrders?: DiamondOrder[];
  subAdmins?: SubAdminRecord[];
  revokedSubAdmins?: RevokedSubAdminRecord[];
  referralReport?: ReferralReport;
  luckyDraw?: LuckyDrawState;
  tapTap?: TapTapState;
  downloadFiles?: DownloadableFileItem[];
  supportConfig?: SupportConfig;
}

export type AdminNotificationCategory =
  | 'deposit_screenshot'
  | 'withdraw'
  | 'win'
  | 'join';

export interface AdminNotificationItem {
  id: string;
  category: AdminNotificationCategory;
  title: string;
  message: string;
  actorUsername: string;
  actorUserId: string;
  amountCoins?: number;
  referenceId?: string;
  targetSubView?: 'proofs' | 'overview' | 'lucky-draw' | 'taptap';
  read: boolean;
  createdAt: string;
  createdAtMs: number;
}

export interface TournamentLiveEvent {
  id: string;
  matchId: string;
  matchTitle: string;
  type: 'elimination' | 'kill_credit';
  eliminatedUserId?: string;
  eliminatedName: string;
  eliminatedSlotNumber?: number;
  killerUserId?: string;
  killerName?: string;
  killsDelta: number;
  perKillRate: number;
  creditedCoins: number;
  timestamp: string;
  createdAtMs: number;
}

export interface TournamentScreenFeed {
  matchId: string;
  userId: string;
  username: string;
  playerIgn: string;
  frameDataUrl: string;
  updatedAtMs: number;
}

export type DevicePermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface RequiredPermissionsSnapshot {
  notifications: DevicePermissionState;
  microphone: DevicePermissionState;
  camera: DevicePermissionState;
  overlayScreen: DevicePermissionState;
  storage: DevicePermissionState;
  allGranted: boolean;
}

export interface DirectMessageReplyQuote {
  id: string;
  fromUserId: string;
  senderName: string;
  text: string;
}

export interface DirectMessageItem {
  id: string;
  fromUserId: string;
  toUserId: string;
  text: string;
  kind?: 'text' | 'call' | 'transfer' | 'voice';
  audioDataUrl?: string;
  audioDurationSec?: number;
  replyTo?: DirectMessageReplyQuote;
  deliveredToRecipient?: boolean;
  readByRecipient: boolean;
  deletedForUserIds?: string[];
  deletedForEveryone?: boolean;
  clientNonce?: string;
  optimistic?: boolean;
  timestamp: string;
  createdAtMs: number;
}

export interface MessengerContact {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  fullName?: string;
  ign: string;
  mobile: string;
  avatarUrl?: string;
  isOnline: boolean;
  lastSeenAgoSec: number | null;
  isMainAdmin?: boolean;
  lastMessage?: {
    id: string;
    text: string;
    fromUserId: string;
    timestamp: string;
    createdAtMs: number;
    kind?: 'text' | 'call' | 'transfer' | 'voice';
  } | null;
  unreadCount: number;
}

export interface PendingIncomingCall {
  callId: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatarUrl?: string;
  createdAtMs: number;
}

export interface MessengerCallSession {
  callId: string;
  peerUserId: string;
  peerUsername: string;
  peerAvatarUrl?: string;
  direction: 'outgoing' | 'incoming';
  state: 'ringing' | 'connected';
  startedAtMs?: number;
}
