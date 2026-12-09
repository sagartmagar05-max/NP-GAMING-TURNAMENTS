import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  DEFAULT_WHATSAPP_SUPPORT_URL,
  INITIAL_MATCHES,
  LUCKY_DRAW_TIERS,
  normalizeWhatsAppSupportInput,
} from './src/data/appData.ts';
import {
  getMatchJoinWindowStatus,
  getMatchResultWindowStatus,
  getMatchRoomWindowStatus,
  getNepalNow,
} from './src/utils/nepalTime.ts';

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'sagartmagar05@gmail.com').trim().toLowerCase();

function resolveWritableDataDir(): string {
  const preferred = path.resolve(process.cwd(), '.data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const tmpFallback = path.join(os.tmpdir(), 'np_gaming_tournament_data');
    if (!fs.existsSync(tmpFallback)) {
      fs.mkdirSync(tmpFallback, { recursive: true });
    }
    return tmpFallback;
  }
}

const DATA_DIR = resolveWritableDataDir();
const DOWNLOADS_DIR = path.join(DATA_DIR, 'downloads');
const STORE_FILE = path.join(DATA_DIR, 'nepali_adda_db.json');
const STORE_BACKUP_FILE = path.join(DATA_DIR, 'nepali_adda_db.backup.json');

function resolveMasterKeyMaterial(): string {
  const secretFile = path.join(DATA_DIR, '.session_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf-8').trim();
      if (existing.length >= 32) return existing;
    }
  } catch {
    // Fall through to deterministic seed / create file
  }
  const envSeed =
    (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) ||
    (process.env.APPLET_ID && process.env.APPLET_ID.trim()) ||
    crypto.randomBytes(32).toString('hex');
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(secretFile, envSeed, 'utf-8');
  } catch {
    // Best-effort persist
  }
  return envSeed;
}

const MASTER_KEY_MATERIAL = resolveMasterKeyMaterial();
const SESSION_SECRET = Buffer.from(
  crypto.hkdfSync(
    'sha256',
    Buffer.from(MASTER_KEY_MATERIAL, 'utf-8'),
    Buffer.from(ADMIN_EMAIL, 'utf-8'),
    Buffer.from('np-gaming-session-v1', 'utf-8'),
    32
  )
).toString('hex');
const VAULT_KEY = Buffer.from(
  crypto.hkdfSync(
    'sha256',
    Buffer.from(MASTER_KEY_MATERIAL, 'utf-8'),
    Buffer.from(ADMIN_EMAIL, 'utf-8'),
    Buffer.from('np-gaming-vault-v1', 'utf-8'),
    32
  )
);
const ONLINE_WINDOW_MS = 60_000;

interface PresenceEntry {
  userId: string;
  username: string;
  email: string;
  currentTab: string;
  lastSeenMs: number;
}

const onlineUsersMap = new Map<string, PresenceEntry>();

export interface ServerUser {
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
  referredByUserId?: string;
  uid: string;
  ign: string;
  ffLevel?: number;
  ffLikes?: number;
  ffGuildName?: string;
  ffRegion?: string;
  ffAvatarUrl?: string;
  ffBannerUrl?: string;
  avatarUrl?: string;
  passwordHash: string;
  adminPinHash?: string;
  depositBalance: number;
  winningBalance: number;
  earnedCoins: number;
  matchesPlayed: number;
  totalKilled: number;
  amountWon: number;
  joinedMatchIds: string[];
  joinedMatchDetails: Record<string, string>;
  matchOutcomes?: Record<string, 'active' | 'win_submitted' | 'loss'>;
  pushNotifications: boolean;
  createdAt: string;
  lastActiveMs?: number;
}

export interface ServerTransaction {
  id: string;
  userId: string;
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

export interface ServerOrder {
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
}

export interface SubAdminRecord {
  email: string;
  normalizedEmail: string;
  addedBy: string;
  addedAt: string;
  note?: string;
}

export interface RevokedSubAdminRecord {
  email: string;
  normalizedEmail: string;
  removedBy: string;
  removedAt: string;
  reason?: string;
}

export interface ServerProof {
  id: string;
  userId: string;
  username: string;
  userEmail: string;
  category: 'Payment Deposit' | 'Match Winning';
  referenceId: string;
  matchId?: string;
  perKillRate?: number;
  imageHash?: string;
  amountValue: number;
  amountLabel: string;
  notes: string;
  imageDataUrl: string;
  fileName: string;
  submittedAt: string;
  status: 'Pending Review' | 'Success' | 'Rejected';
  adminNote?: string;
  reviewedAt?: string;
}

export interface MatchRoomRecord {
  matchId: string;
  roomId: string;
  roomPassword: string;
  roomType?: string;
  note?: string;
  updatedBy?: string;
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

export interface SavedFreeFireProfile {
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

export interface PendingUidLookupRecord {
  uid: string;
  ign: string;
  requestedBy: string;
  requestedAt: string;
}

export interface LuckyDrawParticipantRecord {
  slotNumber: number;
  userId: string;
  username: string;
  uid?: string;
  ign?: string;
  joinedAt: string;
  joinedAtMs: number;
}

export interface LuckyDrawRoundRecord {
  id: string;
  dayKey: string;
  tierIndex: 1 | 2 | 3;
  title: string;
  entryCoins: number;
  prizeCoins: number;
  maxPlayers: number;
  status: 'open' | 'spinning' | 'completed';
  participants: LuckyDrawParticipantRecord[];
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

export interface DownloadableFileRecord {
  id: string;
  title: string;
  fileName: string;
  description: string;
  sizeBytes: number;
  sizeLabel: string;
  mimeType: string;
  kind: 'app' | 'file' | 'apk';
  isPrimaryApp?: boolean;
  storedDiskName?: string;
  externalUrl?: string;
  uploadedBy?: string;
  createdAt: string;
}

export interface TapTapPlayerRecord {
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

export interface TapTapMatchRecord {
  id: string;
  tierIndex?: 1 | 2 | 3 | 4;
  entryCoins: number;
  prizeCoins: number;
  maxPlayers: 2;
  durationSec: number;
  status: 'waiting' | 'ready' | 'awaiting_taps' | 'countdown' | 'playing' | 'completed';
  dateKey?: string;
  players: TapTapPlayerRecord[];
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

export type AdminNotificationCategory =
  | 'deposit_screenshot'
  | 'withdraw'
  | 'win'
  | 'join';

export interface AdminNotificationRecord {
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

export interface TournamentLiveEventRecord {
  id: string;
  type: 'elimination' | 'kill_credit';
  matchId: string;
  matchTitle: string;
  eliminatedUserId?: string;
  eliminatedName: string;
  eliminatedSlotNumber?: number;
  killerUserId?: string;
  killerName?: string;
  killsDelta: number;
  perKillRate: number;
  creditedCoins: number;
  message?: string;
  timestamp: string;
  createdAtMs: number;
}

export interface DirectMessageRecord {
  id: string;
  fromUserId: string;
  toUserId: string;
  text: string;
  kind?: 'text' | 'call' | 'transfer' | 'voice';
  audioDataUrl?: string;
  audioDurationSec?: number;
  replyTo?: {
    id: string;
    fromUserId: string;
    senderName: string;
    text: string;
  };
  deliveredToRecipient?: boolean;
  deletedForUserIds?: string[];
  deletedForEveryone?: boolean;
  clientNonce?: string;
  timestamp: string;
  createdAtMs: number;
  readByRecipient: boolean;
}

interface DbStore {
  users: ServerUser[];
  transactions: ServerTransaction[];
  orders: ServerOrder[];
  proofs: ServerProof[];
  matchRosters: MatchRosterEntry[];
  matchRooms: Record<string, MatchRoomRecord>;
  usedImageHashes: string[];
  freefireProfiles: Record<string, SavedFreeFireProfile>;
  pendingUidLookups: PendingUidLookupRecord[];
  subAdmins: SubAdminRecord[];
  revokedSubAdmins: RevokedSubAdminRecord[];
  luckyDrawRounds?: LuckyDrawRoundRecord[];
  tapTapMatches?: TapTapMatchRecord[];
  downloadFiles?: DownloadableFileRecord[];
  adminNotifications?: AdminNotificationRecord[];
  tournamentLiveEvents?: TournamentLiveEventRecord[];
  messengerMessages?: DirectMessageRecord[];
  revokedTokenHashes?: string[];
  supportWhatsapp?: string;
}

function resolveSupportConfig(store: DbStore): { whatsappUrl: string; whatsappDisplay: string } {
  const saved = String(store.supportWhatsapp || '').trim();
  if (saved) {
    const parsed = normalizeWhatsAppSupportInput(saved);
    if (parsed.url) {
      return { whatsappUrl: parsed.url, whatsappDisplay: parsed.display };
    }
  }
  return {
    whatsappUrl: DEFAULT_WHATSAPP_SUPPORT_URL,
    whatsappDisplay: DEFAULT_WHATSAPP_SUPPORT_URL,
  };
}

function normalizeEmailForAdminCheck(email: string): string {
  const clean = email.trim().toLowerCase();
  const [local, domain] = clean.split('@');
  if (!local || !domain) return clean;
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const noPlus = local.split('+')[0];
    return `${noPlus.replace(/\./g, '')}@gmail.com`;
  }
  return clean;
}

function isProtectedAdminEmail(email: string): boolean {
  return normalizeEmailForAdminCheck(email) === normalizeEmailForAdminCheck(ADMIN_EMAIL);
}

function getUserAdminRole(store: DbStore, user: Pick<ServerUser, 'email'>): 'main' | 'sub' | 'none' {
  if (isProtectedAdminEmail(user.email)) return 'main';
  const norm = normalizeEmailForAdminCheck(user.email);
  if (Array.isArray(store.subAdmins) && store.subAdmins.some((s) => s.normalizedEmail === norm)) {
    return 'sub';
  }
  return 'none';
}

function parseStoreFile(filePath: string): DbStore | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DbStore>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      proofs: Array.isArray(parsed.proofs) ? parsed.proofs : [],
      matchRosters: Array.isArray(parsed.matchRosters) ? parsed.matchRosters : [],
      matchRooms:
        parsed.matchRooms && typeof parsed.matchRooms === 'object'
          ? parsed.matchRooms
          : {},
      usedImageHashes: Array.isArray(parsed.usedImageHashes)
        ? parsed.usedImageHashes
        : [],
      freefireProfiles:
        parsed.freefireProfiles && typeof parsed.freefireProfiles === 'object'
          ? parsed.freefireProfiles
          : {},
      pendingUidLookups: Array.isArray(parsed.pendingUidLookups)
        ? parsed.pendingUidLookups
        : [],
      subAdmins: Array.isArray(parsed.subAdmins) ? parsed.subAdmins : [],
      revokedSubAdmins: Array.isArray(parsed.revokedSubAdmins) ? parsed.revokedSubAdmins : [],
      luckyDrawRounds: Array.isArray(parsed.luckyDrawRounds) ? parsed.luckyDrawRounds : [],
      tapTapMatches: Array.isArray(parsed.tapTapMatches) ? parsed.tapTapMatches : [],
      downloadFiles: Array.isArray(parsed.downloadFiles) ? parsed.downloadFiles : [],
      adminNotifications: Array.isArray(parsed.adminNotifications) ? parsed.adminNotifications : [],
      tournamentLiveEvents: Array.isArray(parsed.tournamentLiveEvents)
        ? parsed.tournamentLiveEvents
        : [],
      messengerMessages: Array.isArray(parsed.messengerMessages)
        ? parsed.messengerMessages
        : [],
      revokedTokenHashes: Array.isArray(parsed.revokedTokenHashes)
        ? parsed.revokedTokenHashes
        : [],
      supportWhatsapp:
        typeof parsed.supportWhatsapp === 'string' ? parsed.supportWhatsapp : undefined,
    };
  } catch {
    return null;
  }
}

function ensureStoreReferralCodes(store: DbStore): boolean {
  let changed = false;
  const usedCodes = new Set<string>();
  for (const u of store.users) {
    if (u.ownReferralCode) {
      usedCodes.add(u.ownReferralCode.toLowerCase());
    }
  }
  for (const u of store.users) {
    if (isProtectedAdminEmail(u.email)) {
      if (
        u.username.trim().toLowerCase() === 'sagar_admin' ||
        u.firstName.trim().toLowerCase() === 'sagar'
      ) {
        u.username = 'gxmgr_987';
        u.firstName = 'gxmgr_987';
        u.lastName = 'Admin';
        changed = true;
      }
      for (const p of store.proofs) {
        if (p.userId === u.id && p.username.toLowerCase() === 'sagar_admin') {
          p.username = 'gxmgr_987';
          changed = true;
        }
      }
      for (const r of store.matchRosters) {
        if (r.userId === u.id && r.username.toLowerCase() === 'sagar_admin') {
          r.username = 'gxmgr_987';
          changed = true;
        }
      }
      for (const tt of store.tapTapMatches || []) {
        for (const tp of tt.players) {
          if (tp.userId === u.id && tp.username.toLowerCase() === 'sagar_admin') {
            tp.username = 'gxmgr_987';
            changed = true;
          }
        }
        if (tt.winnerUserId === u.id && tt.winnerUsername?.toLowerCase() === 'sagar_admin') {
          tt.winnerUsername = 'gxmgr_987';
          changed = true;
        }
      }
    }
    if (!u.ownReferralCode) {
      if (!u.referredByCode) {
        u.referredByCode = u.referralCode || 'npgaming';
      }
      if (isProtectedAdminEmail(u.email)) {
        u.ownReferralCode = 'npgaming';
      } else {
        const cleanUser = u.username.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'PLAYER';
        const suffix = (u.id.replace(/[^A-Z0-9]/gi, '').slice(-3) || '001').toUpperCase();
        let candidate = `NP${cleanUser}${suffix}`;
        let counter = 1;
        while (usedCodes.has(candidate.toLowerCase())) {
          candidate = `NP${cleanUser}${suffix}${counter}`;
          counter += 1;
        }
        u.ownReferralCode = candidate;
      }
      usedCodes.add(u.ownReferralCode.toLowerCase());
      u.referralCode = u.ownReferralCode;
      changed = true;
    }
  }
  return changed;
}

function generateOwnReferralCodeForCandidate(
  store: DbStore,
  id: string,
  username: string,
  email: string
): string {
  if (isProtectedAdminEmail(email)) return 'npgaming';
  const usedCodes = new Set<string>(
    store.users
      .map((u) => (u.ownReferralCode || '').toLowerCase())
      .filter(Boolean)
  );
  const cleanUser = username.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'PLAYER';
  const suffix = (id.replace(/[^A-Z0-9]/gi, '').slice(-3) || '001').toUpperCase();
  let candidate = `NP${cleanUser}${suffix}`;
  let counter = 1;
  while (usedCodes.has(candidate.toLowerCase())) {
    candidate = `NP${cleanUser}${suffix}${counter}`;
    counter += 1;
  }
  return candidate;
}

function resolveReferrerByCode(
  store: DbStore,
  codeInput: string | undefined,
  excludeUserId?: string
): ServerUser | null {
  const norm = String(codeInput || '').trim().toLowerCase();
  if (!norm) return null;

  const byOwnCode = store.users.find(
    (u) =>
      u.id !== excludeUserId &&
      (u.ownReferralCode || '').trim().toLowerCase() === norm
  );
  if (byOwnCode) return byOwnCode;

  const byUsername = store.users.find(
    (u) => u.id !== excludeUserId && u.username.trim().toLowerCase() === norm
  );
  if (byUsername) return byUsername;

  if (norm === 'npgaming') {
    const owner = store.users.find(
      (u) => u.id !== excludeUserId && isProtectedAdminEmail(u.email)
    );
    if (owner) return owner;
  }

  return null;
}

function buildMainAdminReferralReport(store: DbStore) {
  ensureStoreReferralCodes(store);
  const accountMap = new Map<
    string,
    {
      userId: string;
      username: string;
      email: string;
      ownReferralCode: string;
      isMainAdmin: boolean;
      referredUsers: Array<{
        id: string;
        username: string;
        email: string;
        mobile: string;
        uid: string;
        ign: string;
        joinedMatchesCount: number;
        referredByCode: string;
        createdAt: string;
      }>;
    }
  >();

  for (const u of store.users) {
    accountMap.set(u.id, {
      userId: u.id,
      username: u.username,
      email: u.email,
      ownReferralCode: u.ownReferralCode || u.referralCode || 'npgaming',
      isMainAdmin: isProtectedAdminEmail(u.email),
      referredUsers: [],
    });
  }

  const unmatchedMap = new Map<
    string,
    Array<{
      id: string;
      username: string;
      email: string;
      mobile: string;
      uid: string;
      ign: string;
      joinedMatchesCount: number;
      referredByCode: string;
      createdAt: string;
    }>
  >();

  let totalReferredUsers = 0;

  const sortedUsers = [...store.users].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  for (const u of sortedUsers) {
    if (isProtectedAdminEmail(u.email)) continue;
    const usedCode = String(u.referredByCode || u.referralCode || '').trim();
    if (!usedCode) continue;

    let referrer = u.referredByUserId
      ? store.users.find((cand) => cand.id === u.referredByUserId && cand.id !== u.id) || null
      : null;
    if (!referrer) {
      referrer = resolveReferrerByCode(store, usedCode, u.id);
    }

    const summary = {
      id: u.id,
      username: u.username,
      email: u.email,
      mobile: u.mobile,
      uid: u.uid || '',
      ign: u.ign || '',
      joinedMatchesCount: Array.isArray(u.joinedMatchIds) ? u.joinedMatchIds.length : 0,
      referredByCode: usedCode,
      createdAt: u.createdAt,
    };
    totalReferredUsers += 1;

    if (referrer && accountMap.has(referrer.id)) {
      accountMap.get(referrer.id)!.referredUsers.push(summary);
    } else {
      const codeKey = usedCode.toUpperCase();
      const existing = unmatchedMap.get(codeKey) || [];
      existing.push(summary);
      unmatchedMap.set(codeKey, existing);
    }
  }

  const accounts = Array.from(accountMap.values())
    .map((acc) => ({
      ...acc,
      referredCount: acc.referredUsers.length,
    }))
    .sort((a, b) => {
      if (b.referredCount !== a.referredCount) return b.referredCount - a.referredCount;
      if (a.isMainAdmin !== b.isMainAdmin) return a.isMainAdmin ? -1 : 1;
      return a.username.localeCompare(b.username);
    });

  const unmatchedCodes = Array.from(unmatchedMap.entries())
    .map(([code, referredUsers]) => ({
      code,
      referredCount: referredUsers.length,
      referredUsers,
    }))
    .sort((a, b) => b.referredCount - a.referredCount);

  return {
    totalAccounts: store.users.length,
    totalReferredUsers,
    activeReferrerAccounts: accounts.filter((a) => a.referredCount > 0).length,
    accounts,
    unmatchedCodes,
  };
}

function loadStore(): DbStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const primary = parseStoreFile(STORE_FILE);
    if (primary) {
      if (ensureStoreReferralCodes(primary)) {
        saveStore(primary);
      }
      return primary;
    }
    const backup = parseStoreFile(STORE_BACKUP_FILE);
    if (backup) {
      if (ensureStoreReferralCodes(backup)) {
        saveStore(backup);
      }
      return backup;
    }
  } catch {
    // Fallback to empty store
  }
  return {
    users: [],
    transactions: [],
    orders: [],
    proofs: [],
    matchRosters: [],
    matchRooms: {},
    usedImageHashes: [],
    freefireProfiles: {},
    pendingUidLookups: [],
    subAdmins: [],
    revokedSubAdmins: [],
    luckyDrawRounds: [],
    tapTapMatches: [],
    downloadFiles: [],
    adminNotifications: [],
    tournamentLiveEvents: [],
    messengerMessages: [],
    revokedTokenHashes: [],
  };
}

// Strictly Main Admin (sagartmagar05@gmail.com) live WebSocket notification clients
const mainAdminNotificationClients = new Set<{ ws: WebSocket; userId: string }>();

// Real-Time Messenger & Direct Voice Call WebSocket clients (keyed by userId)
const messengerClients = new Map<string, Set<WebSocket>>();

interface PendingVoiceCallRecord {
  callId: string;
  fromUserId: string;
  fromUsername: string;
  fromAvatarUrl?: string;
  toUserId: string;
  createdAtMs: number;
}
const pendingVoiceCalls = new Map<string, PendingVoiceCallRecord>();

function pruneExpiredPendingCalls() {
  const now = Date.now();
  for (const [id, entry] of pendingVoiceCalls.entries()) {
    if (now - entry.createdAtMs > 45_000) {
      pendingVoiceCalls.delete(id);
    }
  }
}

function sendToMessengerUser(userId: string, payloadObj: Record<string, unknown>): boolean {
  const sockets = messengerClients.get(userId);
  if (!sockets || sockets.size === 0) return false;
  const serialized = JSON.stringify(payloadObj);
  let delivered = false;
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(serialized);
        delivered = true;
      } catch {
        // Ignore stale WS errors
      }
    }
  }
  return delivered;
}

// Live Tournament Screen Share & Elimination Event Hub (Watch-Only for spectators)
interface TournamentScreenFeedEntry {
  matchId: string;
  userId: string;
  username: string;
  playerIgn: string;
  frameDataUrl: string;
  updatedAtMs: number;
}

const tournamentClients = new Set<{ ws: WebSocket; userId: string }>();
const tournamentScreenFeeds = new Map<string, TournamentScreenFeedEntry>();

function getActiveTournamentScreenFeeds(): TournamentScreenFeedEntry[] {
  const nowMs = Date.now();
  const active: TournamentScreenFeedEntry[] = [];
  for (const [key, entry] of tournamentScreenFeeds.entries()) {
    if (nowMs - entry.updatedAtMs > 25_000) {
      tournamentScreenFeeds.delete(key);
      continue;
    }
    active.push(entry);
  }
  active.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  return active;
}

function broadcastTournamentPayload(payloadObj: Record<string, unknown>): void {
  if (tournamentClients.size === 0) return;
  const serialized = JSON.stringify(payloadObj);
  for (const client of tournamentClients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(serialized);
      } catch {
        // Ignore stale socket errors
      }
    }
  }
}

function getMainAdminNotificationsPayload(store: DbStore) {
  const notifications = Array.isArray(store.adminNotifications)
    ? store.adminNotifications.slice(0, 150)
    : [];
  const unreadCount = notifications.reduce((acc, n) => (n.read ? acc : acc + 1), 0);
  return { notifications, unreadCount };
}

function broadcastMainAdminNotification(
  store: DbStore,
  notification: AdminNotificationRecord
): void {
  if (mainAdminNotificationClients.size === 0) return;
  const { unreadCount } = getMainAdminNotificationsPayload(store);
  const payloadStr = JSON.stringify({
    type: 'admin:notification',
    payload: { notification, unreadCount },
  });
  for (const client of mainAdminNotificationClients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(payloadStr);
      } catch {
        // Ignore stale client socket errors
      }
    }
  }
}

function pushMainAdminNotification(
  store: DbStore,
  input: {
    category: AdminNotificationCategory;
    title: string;
    message: string;
    actorUsername: string;
    actorUserId: string;
    amountCoins?: number;
    referenceId?: string;
    targetSubView?: 'proofs' | 'overview' | 'lucky-draw' | 'taptap';
  }
): AdminNotificationRecord {
  if (!Array.isArray(store.adminNotifications)) {
    store.adminNotifications = [];
  }
  const nowMs = Date.now();
  const record: AdminNotificationRecord = {
    id: `adm-notif-${crypto.randomUUID().slice(0, 10)}`,
    category: input.category,
    title: input.title,
    message: input.message,
    actorUsername: input.actorUsername,
    actorUserId: input.actorUserId,
    amountCoins: input.amountCoins,
    referenceId: input.referenceId,
    targetSubView: input.targetSubView,
    read: false,
    createdAt: formatNow(),
    createdAtMs: nowMs,
  };
  store.adminNotifications.unshift(record);
  if (store.adminNotifications.length > 150) {
    store.adminNotifications = store.adminNotifications.slice(0, 150);
  }
  broadcastMainAdminNotification(store, record);
  return record;
}

const LUCKY_DRAW_SPIN_DURATION_MS = 14000;

function createLuckyDrawRound(dayKey: string, tierIndex: 1 | 2 | 3): LuckyDrawRoundRecord {
  const tier = LUCKY_DRAW_TIERS.find((t) => t.tierIndex === tierIndex) || LUCKY_DRAW_TIERS[0];
  return {
    id: `ld-${dayKey.replace(/\//g, '')}-t${tier.tierIndex}-${crypto.randomUUID().slice(0, 6)}`,
    dayKey,
    tierIndex: tier.tierIndex,
    title: tier.title,
    entryCoins: tier.entryCoins,
    prizeCoins: tier.prizeCoins,
    maxPlayers: tier.maxPlayers,
    status: 'open',
    participants: [],
    createdAt: formatNow(),
  };
}

function creditLuckyDrawPrize(
  store: DbStore,
  round: LuckyDrawRoundRecord,
  winnerUserId: string,
  noteLabel: string
): boolean {
  const winnerUser = store.users.find((u) => u.id === winnerUserId);
  if (!winnerUser) return false;
  winnerUser.winningBalance = Number((winnerUser.winningBalance + round.prizeCoins).toFixed(2));
  winnerUser.amountWon = Number((winnerUser.amountWon + round.prizeCoins).toFixed(2));
  round.prizeCredited = true;
  round.prizeCreditedAt = formatNow();
  store.transactions.unshift({
    id: `tx-${crypto.randomUUID().slice(0, 8)}`,
    userId: winnerUser.id,
    type: 'winning',
    title: `Lucky Draw #${round.tierIndex} Winner (+₹${round.prizeCoins.toFixed(2)})`,
    amount: round.prizeCoins,
    direction: 'credit',
    status: 'Completed',
    timestamp: formatNow(),
    detail: noteLabel,
  });
  pushMainAdminNotification(store, {
    category: 'win',
    title: `Lucky Draw Win (₹${round.prizeCoins.toFixed(0)})`,
    message: `@${winnerUser.username} won ₹${round.prizeCoins.toFixed(2)} in ${round.title}`,
    actorUsername: winnerUser.username,
    actorUserId: winnerUser.id,
    amountCoins: round.prizeCoins,
    referenceId: round.id,
    targetSubView: 'lucky-draw',
  });
  return true;
}

function syncLuckyDrawState(store: DbStore): string {
  if (!Array.isArray(store.luckyDrawRounds)) {
    store.luckyDrawRounds = [];
  }
  let mutated = false;
  const nowMs = Date.now();
  const dayKey = getNepalNow(new Date(nowMs)).formattedDate;

  for (const round of store.luckyDrawRounds) {
    if (round.tierIndex === 2 && round.status !== 'completed' && round.prizeCoins === 410) {
      round.prizeCoins = 400;
      round.title = 'Lucky Draw #2 · Super 400';
      mutated = true;
    }
    if (round.status === 'spinning' && nowMs >= (round.spinEndsAtMs || 0)) {
      round.status = 'completed';
      round.completedAt = formatNow();
      if (!round.winnerUserId && round.spinTargetUserId) {
        round.winnerUserId = round.spinTargetUserId;
        round.winnerUsername = round.spinTargetUsername;
        round.winnerSlotNumber = round.spinTargetSlotNumber;
      }
      if (!round.prizeCredited && round.winnerUserId && !round.winnerRemoved) {
        creditLuckyDrawPrize(
          store,
          round,
          round.winnerUserId,
          `Auto-credited from ${round.title} (${round.entryCoins} Coins Entry · Withdrawable)`
        );
      }
      mutated = true;
    }
  }

  let todayRounds = store.luckyDrawRounds
    .filter((r) => r.dayKey === dayKey)
    .sort((a, b) => a.tierIndex - b.tierIndex);

  if (todayRounds.length === 0) {
    const firstRound = createLuckyDrawRound(dayKey, 1);
    store.luckyDrawRounds.push(firstRound);
    todayRounds = [firstRound];
    mutated = true;
  } else {
    const latest = todayRounds[todayRounds.length - 1];
    if (latest.status === 'completed' && latest.tierIndex < 3) {
      const nextTier = (latest.tierIndex + 1) as 1 | 2 | 3;
      const alreadyHasNext = todayRounds.some((r) => r.tierIndex === nextTier);
      if (!alreadyHasNext) {
        const nextRound = createLuckyDrawRound(dayKey, nextTier);
        store.luckyDrawRounds.push(nextRound);
        todayRounds.push(nextRound);
        mutated = true;
      }
    }
  }

  if (mutated) {
    saveStore(store);
  }
  return dayKey;
}

function sanitizeLuckyDrawRound(
  round: LuckyDrawRoundRecord,
  isMainAdminView: boolean
): LuckyDrawRoundRecord {
  if (isMainAdminView) {
    return { ...round, participants: [...round.participants] };
  }
  return {
    ...round,
    participants: [...round.participants],
    presetWinnerUserId: undefined,
    presetWinnerUsername: undefined,
  };
}

function buildLuckyDrawStateResponse(
  store: DbStore,
  viewerUser: ServerUser,
  isMainAdminView: boolean
) {
  const dayKey = syncLuckyDrawState(store);
  const todayRounds = (store.luckyDrawRounds || [])
    .filter((r) => r.dayKey === dayKey)
    .sort((a, b) => a.tierIndex - b.tierIndex)
    .map((r) => sanitizeLuckyDrawRound(r, isMainAdminView));

  const activeRound =
    todayRounds.find((r) => r.status === 'spinning') ||
    todayRounds.find((r) => r.status === 'open') ||
    todayRounds[todayRounds.length - 1] ||
    null;

  const userJoinedTodayCount = todayRounds.filter((r) =>
    r.participants.some((p) => p.userId === viewerUser.id)
  ).length;

  return {
    dayKey,
    serverNowMs: Date.now(),
    activeRound,
    rounds: todayRounds,
    userJoinedTodayCount,
    maxDailyJoins: 3,
    tiers: LUCKY_DRAW_TIERS,
  };
}

function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '1 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

function sanitizeDownloadFilename(rawName: string): string {
  const base = path.basename(String(rawName || '').trim()).replace(/[^A-Za-z0-9._-]/g, '_');
  if (!base || base === '.' || base === '..') return `np_gaming_file_${Date.now()}.bin`;
  return base.slice(0, 120);
}

function validateExternalDownloadUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildPublicDownloadsList(store: DbStore, _reqOrigin?: string) {
  const customFiles = Array.isArray(store.downloadFiles) ? store.downloadFiles : [];
  const customMapped = customFiles.map((f) => ({
    id: f.id,
    title: f.title,
    fileName: f.fileName,
    description: f.description,
    sizeLabel: f.sizeLabel,
    mimeType: f.mimeType,
    kind: f.kind,
    isPrimaryApp: Boolean(f.isPrimaryApp),
    isBuiltIn: false,
    downloadUrl: `/api/downloads/${encodeURIComponent(f.id)}/file`,
    externalUrl: f.externalUrl,
    uploadedBy: f.uploadedBy,
    createdAt: f.createdAt,
  }));

  const primaryApp =
    customMapped.find((f) => f.isPrimaryApp) ||
    customMapped.find((f) => f.kind === 'apk') ||
    customMapped[0] ||
    null;

  return {
    apkAvailable: Boolean(primaryApp),
    primaryApp,
    files: customMapped,
  };
}

const TAPTAP_TIERS = [
  { tierIndex: 1 as const, entryCoins: 30, prizeCoins: 50 },
  { tierIndex: 2 as const, entryCoins: 50, prizeCoins: 90 },
  { tierIndex: 3 as const, entryCoins: 70, prizeCoins: 130 },
  { tierIndex: 4 as const, entryCoins: 100, prizeCoins: 190 },
];
const TAPTAP_START_GATE_TIMEOUT_MS = 5 * 60 * 1000;
const TAPTAP_DURATION_MS = 60000;

function resolveTapTapTier(entryCoins: number) {
  return TAPTAP_TIERS.find((t) => t.entryCoins === entryCoins) || TAPTAP_TIERS[0];
}

function createTapTapLobbyMatch(entryCoins = 30): TapTapMatchRecord {
  const tier = resolveTapTapTier(entryCoins);
  return {
    id: `tt-${tier.entryCoins}-${crypto.randomUUID().slice(0, 8)}`,
    tierIndex: tier.tierIndex,
    entryCoins: tier.entryCoins,
    prizeCoins: tier.prizeCoins,
    maxPlayers: 2,
    durationSec: 60,
    status: 'waiting',
    dateKey: getNepalNow().formattedDate,
    players: [],
    createdAt: formatNow(),
  };
}

function refundTapTapTimeoutDraw(store: DbStore, match: TapTapMatchRecord): void {
  if (match.status === 'completed') return;
  match.status = 'completed';
  match.isTie = true;
  match.timeoutDraw = true;
  match.winnerTaps = 0;
  match.completedAt = formatNow();

  if (!match.prizeCredited) {
    for (const p of match.players) {
      const u = store.users.find((cand) => cand.id === p.userId);
      if (u) {
        u.depositBalance = Number((u.depositBalance + match.entryCoins).toFixed(2));
        store.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId: u.id,
          type: 'taptap',
          title: `Tap-Tap 5-Min Timeout Draw (+₹${match.entryCoins.toFixed(2)} Refund)`,
          amount: match.entryCoins,
          direction: 'credit',
          status: 'Completed',
          timestamp: formatNow(),
          detail: 'Both players did not start tapping within 5 minutes · Match Draw & Entry Refunded',
        });
      }
    }
    match.prizeCredited = true;
    pushMainAdminNotification(store, {
      category: 'join',
      title: `Tap-Tap 5-Min Timeout Draw`,
      message: `₹${match.entryCoins} match ended in a 5-min draw & refunded because both players did not tap.`,
      actorUsername: match.players.map((p) => p.username).join(' vs ') || 'players',
      actorUserId: match.players[0]?.userId || 'system',
      amountCoins: match.entryCoins,
      referenceId: match.id,
      targetSubView: 'taptap',
    });
  }
}

function finalizeTapTapMatch(store: DbStore, match: TapTapMatchRecord): void {
  if (match.status === 'completed') return;
  match.status = 'completed';
  match.completedAt = formatNow();

  if (match.players.length < 2) {
    return;
  }

  const [p1, p2] = match.players;
  if (p1.taps === p2.taps) {
    match.isTie = true;
    match.winnerTaps = p1.taps;
    if (!match.prizeCredited) {
      for (const p of [p1, p2]) {
        const u = store.users.find((cand) => cand.id === p.userId);
        if (u) {
          u.depositBalance = Number((u.depositBalance + match.entryCoins).toFixed(2));
          store.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            userId: u.id,
            type: 'taptap',
            title: `Tap-Tap Duel Tie Refund (+₹${match.entryCoins.toFixed(2)})`,
            amount: match.entryCoins,
            direction: 'credit',
            status: 'Completed',
            timestamp: formatNow(),
            detail: `Exact tie (${p.taps} vs ${p.taps} taps) · Entry refunded`,
          });
        }
      }
      match.prizeCredited = true;
    }
    return;
  }

  const winner = p1.taps > p2.taps ? p1 : p2;
  const loser = p1.taps > p2.taps ? p2 : p1;
  match.isTie = false;
  match.winnerUserId = winner.userId;
  match.winnerUsername = winner.username;
  match.winnerTaps = winner.taps;

  if (!match.prizeCredited) {
    const winnerUser = store.users.find((u) => u.id === winner.userId);
    if (winnerUser) {
      winnerUser.winningBalance = Number(
        (winnerUser.winningBalance + match.prizeCoins).toFixed(2)
      );
      winnerUser.amountWon = Number((winnerUser.amountWon + match.prizeCoins).toFixed(2));
      store.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: winnerUser.id,
        type: 'taptap',
        title: `Tap-Tap Like Duel Win (+₹${match.prizeCoins.toFixed(2)})`,
        amount: match.prizeCoins,
        direction: 'credit',
        status: 'Completed',
        timestamp: formatNow(),
        detail: `Entry ₹${match.entryCoins} · Beat @${loser.username} (${winner.taps} vs ${loser.taps} taps in ${match.durationSec}s) · Withdrawable`,
      });
      pushMainAdminNotification(store, {
        category: 'win',
        title: `Tap-Tap Win (₹${match.prizeCoins})`,
        message: `@${winnerUser.username} won ₹${match.prizeCoins} in ₹${match.entryCoins} Tap-Tap Duel (${winner.taps} vs ${loser.taps} taps vs @${loser.username})`,
        actorUsername: winnerUser.username,
        actorUserId: winnerUser.id,
        amountCoins: match.prizeCoins,
        referenceId: match.id,
        targetSubView: 'taptap',
      });
    }
    match.prizeCredited = true;
  }
}

function syncTapTapState(store: DbStore): boolean {
  if (!Array.isArray(store.tapTapMatches)) {
    store.tapTapMatches = [];
  }
  let mutated = false;
  const nowMs = Date.now();

  for (const match of store.tapTapMatches) {
    if (match.status === 'waiting' || match.status === 'ready' || match.status === 'awaiting_taps') {
      const tier = resolveTapTapTier(match.entryCoins);
      if (match.tierIndex !== tier.tierIndex) {
        match.tierIndex = tier.tierIndex;
        mutated = true;
      }
      if (match.entryCoins !== tier.entryCoins) {
        match.entryCoins = tier.entryCoins;
        mutated = true;
      }
      if (match.prizeCoins !== tier.prizeCoins) {
        match.prizeCoins = tier.prizeCoins;
        mutated = true;
      }
      if (match.durationSec !== 60) {
        match.durationSec = 60;
        mutated = true;
      }
      if (match.status === 'waiting' && match.players.length >= 2) {
        match.status = 'ready';
        mutated = true;
      }
    }
    if (match.status === 'awaiting_taps' && nowMs >= (match.tapGateEndsAtMs || 0)) {
      refundTapTapTimeoutDraw(store, match);
      mutated = true;
    }
    if (match.status === 'countdown' && nowMs >= (match.battleStartsAtMs || 0)) {
      match.status = 'playing';
      mutated = true;
    }
    if (match.status === 'playing' && nowMs >= (match.battleEndsAtMs || 0)) {
      finalizeTapTapMatch(store, match);
      mutated = true;
    }
  }

  // Ensure every tier (30, 50, 70, 100) always has its own open waiting lobby
  for (const tier of TAPTAP_TIERS) {
    const hasOpenWaiting = store.tapTapMatches.some(
      (m) => m.entryCoins === tier.entryCoins && m.status === 'waiting' && m.players.length < 2
    );
    if (!hasOpenWaiting) {
      store.tapTapMatches.unshift(createTapTapLobbyMatch(tier.entryCoins));
      mutated = true;
    }
  }

  if (store.tapTapMatches.length > 48) {
    const active = store.tapTapMatches.filter((m) => m.status !== 'completed');
    const completed = store.tapTapMatches
      .filter((m) => m.status === 'completed')
      .slice(0, 24);
    store.tapTapMatches = [...active, ...completed];
    mutated = true;
  }

  if (mutated) {
    saveStore(store);
  }
  return mutated;
}

function sanitizeTapTapMatchForViewer(
  match: TapTapMatchRecord,
  viewerUserId?: string
): TapTapMatchRecord {
  if (match.status === 'awaiting_taps') {
    return {
      ...match,
      players: match.players.map((p) => ({
        ...p,
        taps: 0,
        hasStartedTapping: p.userId === viewerUserId ? Boolean(p.hasStartedTapping) : false,
      })),
    };
  }
  return {
    ...match,
    players: match.players.map((p) => ({ ...p })),
  };
}

function buildTapTapStateResponse(store: DbStore, userId?: string) {
  syncTapTapState(store);
  const all = (store.tapTapMatches || []).map((m) => sanitizeTapTapMatchForViewer(m, userId));

  const liveMatches = all.filter(
    (m) => m.status === 'awaiting_taps' || m.status === 'countdown' || m.status === 'playing'
  );
  const liveMatch =
    (userId
      ? liveMatches.find((m) => m.players.some((p) => p.userId === userId))
      : undefined) ||
    liveMatches[0] ||
    null;

  const readyMatches = all.filter((m) => m.status === 'ready');
  const readyMatch =
    (userId
      ? readyMatches.find((m) => m.players.some((p) => p.userId === userId))
      : undefined) ||
    readyMatches[0] ||
    null;

  const openMatch =
    (userId
      ? all.find(
          (m) =>
            m.status === 'waiting' &&
            m.players.length < 2 &&
            m.players.some((p) => p.userId === userId)
        )
      : undefined) ||
    all.find((m) => m.entryCoins === 30 && m.status === 'waiting' && m.players.length < 2) ||
    all.find((m) => m.status === 'waiting' && m.players.length < 2) ||
    null;

  const tiers = TAPTAP_TIERS.map((tier) => ({
    tierIndex: tier.tierIndex,
    entryCoins: tier.entryCoins,
    prizeCoins: tier.prizeCoins,
    durationSec: 60,
    openMatch:
      all.find(
        (m) => m.entryCoins === tier.entryCoins && m.status === 'waiting' && m.players.length < 2
      ) || null,
    readyMatch:
      (userId
        ? readyMatches.find(
            (m) => m.entryCoins === tier.entryCoins && m.players.some((p) => p.userId === userId)
          )
        : undefined) ||
      readyMatches.find((m) => m.entryCoins === tier.entryCoins) ||
      null,
    liveMatch:
      (userId
        ? liveMatches.find(
            (m) => m.entryCoins === tier.entryCoins && m.players.some((p) => p.userId === userId)
          )
        : undefined) ||
      liveMatches.find((m) => m.entryCoins === tier.entryCoins) ||
      null,
  }));

  const completedList = all.filter((m) => m.status === 'completed');
  const lastCompletedMatch =
    (userId
      ? completedList.find((m) => m.players.some((p) => p.userId === userId))
      : undefined) ||
    completedList[0] ||
    null;

  return {
    serverNowMs: Date.now(),
    unlimited: true,
    durationSec: 60,
    tiers,
    openMatch,
    readyMatch,
    readyMatches,
    liveMatch,
    liveMatches,
    lastCompletedMatch,
    recentMatches: completedList.slice(0, 10),
  };
}

function applyTapTapTapDelta(
  store: DbStore,
  userId: string,
  matchId: string,
  deltaRaw: number
): {
  ok: boolean;
  error?: string;
  match?: TapTapMatchRecord;
  startedBattleNow?: boolean;
  waitingForOpponentTap?: boolean;
} {
  syncTapTapState(store);
  const match = (store.tapTapMatches || []).find((m) => m.id === matchId);
  if (!match) {
    return { ok: false, error: 'Tap-Tap match not found.' };
  }
  const player = match.players.find((p) => p.userId === userId);
  if (!player) {
    return { ok: false, error: 'You are not a player in this match.' };
  }

  const nowMs = Date.now();
  if (match.status === 'awaiting_taps') {
    if (nowMs >= (match.tapGateEndsAtMs || 0)) {
      refundTapTapTimeoutDraw(store, match);
      saveStore(store);
      return {
        ok: false,
        error: '5-minute start window expired without both players tapping. Entry refunded.',
      };
    }

    const hadStarted = Boolean(player.hasStartedTapping);
    player.hasStartedTapping = true;
    player.taps = 0;

    const bothStarted = match.players.length === 2 && match.players.every((p) => p.hasStartedTapping);
    if (bothStarted) {
      match.status = 'playing';
      match.durationSec = 60;
      match.battleStartsAtMs = nowMs;
      match.battleEndsAtMs = nowMs + TAPTAP_DURATION_MS;
      match.players.forEach((p) => {
        p.taps = 0;
      });
      saveStore(store);
      return { ok: true, match, startedBattleNow: true };
    }

    if (!hadStarted) {
      saveStore(store);
    }
    return { ok: true, match, waitingForOpponentTap: true };
  }

  if (match.status !== 'playing') {
    return { ok: false, error: 'Tap-Tap battle is not currently active.' };
  }
  if (nowMs < (match.battleStartsAtMs || 0) || nowMs > (match.battleEndsAtMs || 0) + 900) {
    return { ok: false, error: 'Tap window has closed.' };
  }

  const delta = Math.max(0, Math.min(50, Math.floor(Number(deltaRaw) || 0)));
  if (delta <= 0) {
    return { ok: true, match };
  }

  const elapsedSec = Math.max(0.5, (nowMs - (match.battleStartsAtMs || nowMs)) / 1000);
  const maxAllowedTotal = Math.ceil(elapsedSec * 40) + 30;
  player.taps = Math.min(maxAllowedTotal, player.taps + delta);
  saveStore(store);
  return { ok: true, match };
}

function hashImageDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  const payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1).trim() : dataUrl.trim();
  return crypto.createHash('sha256').update(payload).digest('hex');
}

interface ExposedMatchRoomRecord {
  matchId: string;
  roomId?: string;
  roomPassword?: string;
  roomType?: string;
  note?: string;
  locked?: boolean;
  unlockTimeNpt?: string;
  matchTimeNpt?: string;
  updatedAt: string;
}

function getJoinedRoomsForUser(
  store: DbStore,
  user: ServerUser
): Record<string, ExposedMatchRoomRecord> {
  const allowed: Record<string, ExposedMatchRoomRecord> = {};
  for (const mId of user.joinedMatchIds) {
    const room = store.matchRooms[mId];
    if (!room) continue;
    const match = INITIAL_MATCHES.find((m) => m.id === mId);
    const roomWindow = match ? getMatchRoomWindowStatus(match.time) : null;
    if (roomWindow && !roomWindow.isUnlocked) {
      allowed[mId] = {
        matchId: room.matchId,
        roomType: room.roomType,
        locked: true,
        unlockTimeNpt: roomWindow.unlockTimeNpt,
        matchTimeNpt: roomWindow.matchTimeNpt,
        updatedAt: room.updatedAt,
      };
    } else {
      allowed[mId] = {
        ...room,
        locked: false,
        unlockTimeNpt: roomWindow?.unlockTimeNpt,
        matchTimeNpt: roomWindow?.matchTimeNpt,
      };
    }
  }
  return allowed;
}

function groupMatchRosters(rosters: MatchRosterEntry[]): Record<string, MatchRosterEntry[]> {
  const grouped: Record<string, MatchRosterEntry[]> = {};
  for (const entry of rosters) {
    if (!grouped[entry.matchId]) grouped[entry.matchId] = [];
    grouped[entry.matchId].push(entry);
  }
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => a.slotNumber - b.slotNumber);
  }
  return grouped;
}

function saveStore(store: DbStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const serialized = JSON.stringify(store, null, 2);
  const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, serialized, 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
  try {
    fs.writeFileSync(STORE_BACKUP_FILE, serialized, 'utf-8');
  } catch {
    // Best-effort secondary backup
  }
}

function ensureEnvAdminIfConfigured(): void {
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
  if (!envAdminPass) return;
  const store = loadStore();
  const exists = store.users.some((u) => isProtectedAdminEmail(u.email));
  if (!exists) {
    store.users.push({
      id: `usr-${crypto.randomUUID()}`,
      firstName: 'gxmgr_987',
      lastName: 'Admin',
      username: 'gxmgr_987',
      email: ADMIN_EMAIL,
      mobile: '9800000000',
      dob: '',
      gender: 'Male',
      referralCode: 'npgaming',
      uid: '',
      ign: '',
      passwordHash: hashPassword(envAdminPass),
      adminPinHash: hashPassword(envAdminPass),
      depositBalance: 0,
      winningBalance: 0,
      earnedCoins: 0,
      matchesPlayed: 0,
      totalKilled: 0,
      amountWon: 0,
      joinedMatchIds: [],
      joinedMatchDetails: {},
      pushNotifications: true,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hexKey] = storedHash.split(':');
  if (!salt || !hexKey) return false;
  const keyBuf = Buffer.from(hexKey, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 24);
}

function isTokenRevoked(store: DbStore, token: string): boolean {
  if (!Array.isArray(store.revokedTokenHashes) || store.revokedTokenHashes.length === 0) {
    return false;
  }
  return store.revokedTokenHashes.includes(hashSessionToken(token));
}

function createToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now(), permanent: true })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
    };
    if (!parsed.uid) return null;
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

function createAdminUnlockToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      scope: 'admin-review',
      iat: Date.now(),
      exp: Date.now() + 15 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminUnlockToken(token: string | undefined, expectedUserId: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
      scope: string;
      exp: number;
    };
    return (
      parsed.uid === expectedUserId &&
      parsed.scope === 'admin-review' &&
      Date.now() <= parsed.exp
    );
  } catch {
    return false;
  }
}

function formatNow(): string {
  return new Date().toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sanitizeUser(u: ServerUser, store?: DbStore) {
  const adminRole = store
    ? getUserAdminRole(store, u)
    : isProtectedAdminEmail(u.email)
    ? 'main'
    : 'none';
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    username: u.username,
    email: u.email,
    mobile: u.mobile,
    dob: u.dob,
    gender: u.gender,
    referralCode: u.ownReferralCode || u.referralCode,
    ownReferralCode: u.ownReferralCode || u.referralCode,
    referredByCode: u.referredByCode || '',
    uid: u.uid,
    ign: u.ign,
    ffLevel: u.ffLevel ?? 0,
    ffLikes: u.ffLikes ?? 0,
    ffGuildName: u.ffGuildName || '',
    ffRegion: u.ffRegion || 'BD',
    ffAvatarUrl: u.ffAvatarUrl || '',
    ffBannerUrl: u.ffBannerUrl || '',
    avatarUrl: u.avatarUrl || '',
    depositBalance: u.depositBalance,
    winningBalance: u.winningBalance,
    earnedCoins: u.earnedCoins,
    matchesPlayed: u.matchesPlayed,
    totalKilled: u.totalKilled,
    amountWon: u.amountWon,
    joinedMatchIds: u.joinedMatchIds,
    matchOutcomes: u.matchOutcomes || {},
    pushNotifications: u.pushNotifications,
    isAdmin: adminRole === 'main' || adminRole === 'sub',
    isMainAdmin: adminRole === 'main',
    adminRole,
  };
}

function isValidImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length > 7_000_000) return false;
  return (
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value) ||
    /^https?:\/\/[^\s]+$/i.test(value.trim())
  );
}

interface SealedVaultPayload {
  v: 1;
  savedAtMs: number;
  user: ServerUser;
  transactions: ServerTransaction[];
  orders: ServerOrder[];
  proofs: ServerProof[];
  subAdmins?: SubAdminRecord[];
  revokedSubAdmins?: RevokedSubAdminRecord[];
  supportWhatsapp?: string;
}

function toFiniteNonNegative(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Number(num.toFixed(2));
}

function createUserVault(store: DbStore, user: ServerUser): string {
  const compactUser: ServerUser = {
    ...user,
    ffAvatarUrl:
      user.ffAvatarUrl && user.ffAvatarUrl.length <= 8000 ? user.ffAvatarUrl : '',
    ffBannerUrl:
      user.ffBannerUrl && user.ffBannerUrl.length <= 8000 ? user.ffBannerUrl : '',
  };

  const compactProofs = store.proofs
    .filter((p) => p.userId === user.id)
    .slice(0, 40)
    .map((p) => ({
      ...p,
      imageDataUrl:
        p.imageDataUrl && p.imageDataUrl.length <= 8000 ? p.imageDataUrl : '',
    }));

  const isMainOwner = isProtectedAdminEmail(user.email);
  const payload: SealedVaultPayload = {
    v: 1,
    savedAtMs: Date.now(),
    user: compactUser,
    transactions: store.transactions.filter((t) => t.userId === user.id).slice(0, 60),
    orders: store.orders.filter((o) => o.userId === user.id).slice(0, 60),
    proofs: compactProofs,
    ...(isMainOwner
      ? {
          subAdmins: store.subAdmins,
          revokedSubAdmins: store.revokedSubAdmins,
          supportWhatsapp: store.supportWhatsapp,
        }
      : {}),
  };

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf-8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function unsealUserVault(sealedVault: unknown): SealedVaultPayload | null {
  if (typeof sealedVault !== 'string') return null;
  const parts = sealedVault.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', VAULT_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf-8');
    const parsed = JSON.parse(decrypted) as SealedVaultPayload;
    if (
      !parsed ||
      parsed.v !== 1 ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      typeof parsed.user.email !== 'string' ||
      typeof parsed.user.passwordHash !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function restoreUserFromVaultIfMissing(
  store: DbStore,
  sealedVault: unknown
): { restored: boolean; userId?: string } {
  const payload = unsealUserVault(sealedVault);
  if (!payload) return { restored: false };

  const candidate = payload.user;
  const normEmail = normalizeEmailForAdminCheck(candidate.email);
  const normUsername = String(candidate.username || '').trim().toLowerCase();
  const cleanMobile = String(candidate.mobile || '').replace(/\D/g, '');

  const existing = store.users.find(
    (u) =>
      u.id === candidate.id ||
      normalizeEmailForAdminCheck(u.email) === normEmail ||
      (normUsername && u.username.toLowerCase() === normUsername) ||
      (cleanMobile.length >= 7 && u.mobile === cleanMobile)
  );
  if (existing) {
    return { restored: false, userId: existing.id };
  }

  const restoredUser: ServerUser = {
    ...candidate,
    depositBalance: toFiniteNonNegative(candidate.depositBalance),
    winningBalance: toFiniteNonNegative(candidate.winningBalance),
    earnedCoins: toFiniteNonNegative(candidate.earnedCoins),
    matchesPlayed: Math.max(0, Math.floor(Number(candidate.matchesPlayed) || 0)),
    totalKilled: Math.max(0, Math.floor(Number(candidate.totalKilled) || 0)),
    amountWon: toFiniteNonNegative(candidate.amountWon),
    joinedMatchIds: Array.isArray(candidate.joinedMatchIds) ? candidate.joinedMatchIds : [],
    joinedMatchDetails:
      candidate.joinedMatchDetails && typeof candidate.joinedMatchDetails === 'object'
        ? candidate.joinedMatchDetails
        : {},
    matchOutcomes:
      candidate.matchOutcomes && typeof candidate.matchOutcomes === 'object'
        ? candidate.matchOutcomes
        : {},
  };

  store.users.push(restoredUser);

  const existingTxIds = new Set(store.transactions.map((t) => t.id));
  for (const tx of Array.isArray(payload.transactions) ? payload.transactions : []) {
    if (tx && tx.id && tx.userId === restoredUser.id && !existingTxIds.has(tx.id)) {
      store.transactions.push(tx);
      existingTxIds.add(tx.id);
    }
  }

  const existingOrderIds = new Set(store.orders.map((o) => o.id));
  for (const ord of Array.isArray(payload.orders) ? payload.orders : []) {
    if (ord && ord.id && ord.userId === restoredUser.id && !existingOrderIds.has(ord.id)) {
      store.orders.push(ord);
      existingOrderIds.add(ord.id);
    }
  }

  const existingProofIds = new Set(store.proofs.map((p) => p.id));
  const existingHashes = new Set(store.usedImageHashes);
  for (const prf of Array.isArray(payload.proofs) ? payload.proofs : []) {
    if (prf && prf.id && prf.userId === restoredUser.id && !existingProofIds.has(prf.id)) {
      store.proofs.push(prf);
      existingProofIds.add(prf.id);
      if (prf.imageHash && !existingHashes.has(prf.imageHash)) {
        store.usedImageHashes.push(prf.imageHash);
        existingHashes.add(prf.imageHash);
      }
    }
  }

  if (isProtectedAdminEmail(restoredUser.email)) {
    if (Array.isArray(payload.subAdmins) && store.subAdmins.length === 0) {
      store.subAdmins = payload.subAdmins;
    }
    if (Array.isArray(payload.revokedSubAdmins) && store.revokedSubAdmins.length === 0) {
      store.revokedSubAdmins = payload.revokedSubAdmins;
    }
    if (!store.supportWhatsapp && typeof payload.supportWhatsapp === 'string') {
      store.supportWhatsapp = payload.supportWhatsapp;
    }
  }

  return { restored: true, userId: restoredUser.id };
}

function collectCandidateVaults(body: unknown): string[] {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const list: string[] = [];
  if (typeof b.sealedVault === 'string' && b.sealedVault.trim()) {
    list.push(b.sealedVault.trim());
  }
  if (Array.isArray(b.vaults)) {
    for (const v of b.vaults) {
      if (typeof v === 'string' && v.trim()) list.push(v.trim());
    }
  }
  if (Array.isArray(b.sealedVaults)) {
    for (const v of b.sealedVaults) {
      if (typeof v === 'string' && v.trim()) list.push(v.trim());
    }
  }
  return Array.from(new Set(list)).slice(0, 8);
}

async function startServer() {
  ensureEnvAdminIfConfigured();
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '10mb' }));

  const authenticate = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const verified = verifyToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }
    const store = loadStore();
    if (isTokenRevoked(store, token)) {
      res.status(401).json({ error: 'Session logged out. Please log in again.', revoked: true });
      return;
    }
    const user = store.users.find((u) => u.id === verified.uid);
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    const existingPresence = onlineUsersMap.get(user.id);
    onlineUsersMap.set(user.id, {
      userId: user.id,
      username: user.username,
      email: user.email,
      currentTab: existingPresence?.currentTab || 'play',
      lastSeenMs: Date.now(),
    });
    (req as express.Request & { authUser: ServerUser }).authUser = user;
    next();
  };

  async function resolveFreeFireItemImageUrl(itemId: string): Promise<string> {
    const cleanId = itemId.replace(/\D/g, '');
    if (!cleanId) return '';
    const candidates = [
      `https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/${cleanId}.png`,
      `https://ff-itmes-api.vercel.app/?item_id=${cleanId}`,
    ];
    for (const url of candidates) {
      try {
        const resp = await fetch(url, {
          method: 'HEAD',
          signal: AbortSignal.timeout(2500),
        });
        const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && contentType.startsWith('image/')) {
          return url;
        }
      } catch {
        // Try next CDN candidate
      }
    }
    return '';
  }

  function extractCookieHeader(headers: Headers): string {
    const rawList: string[] =
      typeof (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
        : headers.get('set-cookie')
        ? [String(headers.get('set-cookie'))]
        : [];
    return rawList
      .map((entry) => entry.split(';')[0]?.trim())
      .filter(Boolean)
      .join('; ');
  }

  async function fetchGamesKinboProfile(
    cleanUid: string
  ): Promise<
    | { ok: true; profile: SavedFreeFireProfile }
    | { ok: false; nonBdRegion?: string }
  > {
    const baseHeaders = {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      Origin: 'https://gameskinbo.com',
      Referer: 'https://gameskinbo.com/free_fire_id_checker',
      'x-api-client': 'gameskinbo-web',
    };

    try {
      const csrfResp = await fetch('https://gameskinbo.com/api/csrf-token', {
        headers: baseHeaders,
        signal: AbortSignal.timeout(4500),
      });
      if (!csrfResp.ok) return { ok: false };

      const cookieHeader = extractCookieHeader(csrfResp.headers);
      const csrfJson = (await csrfResp.json()) as { csrfToken?: string };
      const csrfToken = String(csrfJson?.csrfToken || '').trim();
      if (!csrfToken) return { ok: false };

      const sessionResp = await fetch('https://gameskinbo.com/api/ff_id_checker/session', {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
          ...(cookieHeader ? { cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({ uid: cleanUid }),
        signal: AbortSignal.timeout(4500),
      });
      if (!sessionResp.ok) return { ok: false };

      const sessionJson = (await sessionResp.json()) as { token?: string };
      const sessionToken = String(sessionJson?.token || '').trim();
      if (!sessionToken) return { ok: false };

      const lookupResp = await fetch('https://gameskinbo.com/api/ff_id_checker', {
        method: 'POST',
        headers: {
          ...baseHeaders,
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
          'x-ff-id-checker-token': sessionToken,
          ...(cookieHeader ? { cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({ uid: cleanUid }),
        signal: AbortSignal.timeout(6000),
      });
      if (!lookupResp.ok) return { ok: false };

      const raw = (await lookupResp.json()) as Record<string, unknown>;
      const rawRegion = String(raw?.region || '')
        .trim()
        .toUpperCase();

      if (rawRegion && rawRegion !== 'BD' && rawRegion !== 'BANGLADESH') {
        return { ok: false, nonBdRegion: rawRegion };
      }
      if (!rawRegion) {
        return { ok: false };
      }

      const ign = String(raw?.name || '').trim();
      const level = Math.max(0, Math.floor(Number(raw?.level || 0)));
      const likes = Math.max(0, Math.floor(Number(raw?.likes || 0)));
      const guildName = String(raw?.guild_name || '').trim();
      const avatarId = String(raw?.equipped_avatar_id || '').trim();
      const bannerId = String(raw?.equipped_banner_id || '').trim();

      if (!ign || level <= 0) {
        return { ok: false };
      }

      const [avatarUrl, bannerUrl] = await Promise.all([
        avatarId ? resolveFreeFireItemImageUrl(avatarId) : Promise.resolve(''),
        bannerId ? resolveFreeFireItemImageUrl(bannerId) : Promise.resolve(''),
      ]);

      return {
        ok: true,
        profile: {
          uid: cleanUid,
          ign,
          level,
          likes,
          guildName: guildName || undefined,
          region: 'BD',
          avatarUrl: avatarUrl || undefined,
          bannerUrl: bannerUrl || undefined,
          avatarId: avatarId || undefined,
          bannerId: bannerId || undefined,
          updatedAt: formatNow(),
        },
      };
    } catch {
      return { ok: false };
    }
  }

  async function fetchExternalFreeFireProfile(
    cleanUid: string
  ): Promise<
    | { ok: true; profile: SavedFreeFireProfile }
    | { ok: false; nonBdRegion?: string }
  > {
    const apiUrl = (process.env.FREEFIRE_LOOKUP_URL || '').trim();
    const apiKey = (process.env.FREEFIRE_API_KEY || '').trim();

    if (apiUrl) {
      // Strictly query ONLY BD (Bangladesh) server when custom lookup URL is set
      try {
        let targetUrl = apiUrl;
        if (targetUrl.includes('{uid}') || targetUrl.includes('{region}')) {
          targetUrl = targetUrl
            .replace(/\{uid\}/g, encodeURIComponent(cleanUid))
            .replace(/\{region\}/g, 'BD');
        } else {
          const sep = targetUrl.includes('?') ? '&' : '?';
          targetUrl = `${targetUrl}${sep}uid=${encodeURIComponent(cleanUid)}&region=BD`;
        }
        if (apiKey && !targetUrl.includes('key=')) {
          targetUrl += `&key=${encodeURIComponent(apiKey)}`;
        }

        const resp = await fetch(targetUrl, {
          headers: apiKey ? { 'x-api-key': apiKey } : undefined,
          signal: AbortSignal.timeout(4500),
        });
        if (resp.ok) {
          const raw = (await resp.json()) as Record<string, any>;
          const basic =
            raw?.basicInfo ||
            raw?.accountInfo ||
            raw?.AccountInfo ||
            raw?.player ||
            raw?.data ||
            raw;
          const assets = raw?.profileAssets || raw?.profileInfo || raw?.cosmetics || basic;

          const rawRegion = String(
            raw?.region ||
              raw?.server ||
              basic?.region ||
              basic?.Region ||
              basic?.AccountRegion ||
              ''
          )
            .trim()
            .toUpperCase();

          if (rawRegion && rawRegion !== 'BD' && rawRegion !== 'BANGLADESH') {
            return { ok: false, nonBdRegion: rawRegion };
          }

          const ign =
            basic?.nickname ||
            basic?.accountName ||
            basic?.AccountName ||
            basic?.name ||
            raw?.nickname ||
            raw?.ign;
          const level = Number(basic?.level ?? basic?.AccountLevel ?? raw?.level ?? 0);
          const likes = Number(
            basic?.liked ?? basic?.likes ?? basic?.AccountLikes ?? raw?.likes ?? 0
          );
          const guildName = String(
            raw?.guild_name || basic?.guildName || basic?.clanName || ''
          ).trim();

          const candidateAvatar =
            assets?.avatarUrl ||
            basic?.headPicUrl ||
            basic?.avatarUrl ||
            raw?.avatarUrl ||
            raw?.avatar ||
            '';
          const candidateBanner =
            assets?.bannerUrl ||
            basic?.bannerUrl ||
            raw?.bannerUrl ||
            raw?.banner ||
            '';
          const avatarId = String(
            assets?.avatarId ?? basic?.headPic ?? basic?.AccountAvatarId ?? ''
          ).trim();
          const bannerId = String(
            assets?.bannerId ?? basic?.bannerId ?? basic?.AccountBannerId ?? ''
          ).trim();

          let avatarUrl =
            typeof candidateAvatar === 'string' && isValidImageDataUrl(candidateAvatar)
              ? candidateAvatar.trim()
              : '';
          let bannerUrl =
            typeof candidateBanner === 'string' && isValidImageDataUrl(candidateBanner)
              ? candidateBanner.trim()
              : '';

          if (!avatarUrl && avatarId) {
            avatarUrl = await resolveFreeFireItemImageUrl(avatarId);
          }
          if (!bannerUrl && bannerId) {
            bannerUrl = await resolveFreeFireItemImageUrl(bannerId);
          }

          if (ign && level > 0) {
            return {
              ok: true,
              profile: {
                uid: cleanUid,
                ign: String(ign),
                level,
                likes,
                guildName: guildName || undefined,
                region: 'BD',
                avatarUrl: avatarUrl || undefined,
                bannerUrl: bannerUrl || undefined,
                avatarId: avatarId || undefined,
                bannerId: bannerId || undefined,
                updatedAt: formatNow(),
              },
            };
          }
        }
      } catch {
        // Fallback to built-in live BD lookup
      }
    }

    return fetchGamesKinboProfile(cleanUid);
  }

  // Owner status (boolean only, never leaks credentials)
  app.get('/api/auth/owner-status', (_req, res) => {
    const store = loadStore();
    const initialized = store.users.some((u) => isProtectedAdminEmail(u.email));
    res.json({
      initialized,
      adminEmail: ADMIN_EMAIL,
    });
  });

  // One-time Owner Password + Admin Security PIN setup (only available when owner account does not yet exist)
  app.post('/api/auth/owner-setup', (req, res) => {
    const store = loadStore();
    if (store.users.some((u) => isProtectedAdminEmail(u.email))) {
      res.status(403).json({
        error: 'Owner account is already locked with a password. Use Login and enter your password.',
      });
      return;
    }

    const { firstName, lastName, username, mobile, email, password } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!isProtectedAdminEmail(cleanEmail)) {
      res.status(403).json({ error: 'Owner setup is strictly restricted to the designated admin email.' });
      return;
    }

    const cleanFirst = String(firstName || 'gxmgr_987').trim();
    const cleanLast = String(lastName || 'Admin').trim();
    const cleanUser = String(username || 'gxmgr_987').trim();
    const cleanMobile = String(mobile || '').replace(/\D/g, '');
    const cleanPassword = String(password || '');

    if (!cleanFirst || !cleanLast || !cleanUser || cleanMobile.length !== 10 || cleanPassword.length < 6) {
      res.status(400).json({
        error: 'Enter Username, 10-digit Mobile, and Admin Password (6+ chars).',
      });
      return;
    }

    if (store.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
      res.status(409).json({ error: 'Username already taken' });
      return;
    }
    if (store.users.some((u) => u.mobile === cleanMobile)) {
      res.status(409).json({ error: 'Mobile number already registered' });
      return;
    }

    const ownerUser: ServerUser = {
      id: `usr-${crypto.randomUUID()}`,
      firstName: cleanFirst,
      lastName: cleanLast,
      username: cleanUser,
      email: ADMIN_EMAIL,
      mobile: cleanMobile,
      dob: '',
      gender: 'Male',
      referralCode: 'npgaming',
      ownReferralCode: 'npgaming',
      referredByCode: '',
      uid: '',
      ign: '',
      passwordHash: hashPassword(cleanPassword),
      depositBalance: 0,
      winningBalance: 0,
      earnedCoins: 0,
      matchesPlayed: 0,
      totalKilled: 0,
      amountWon: 0,
      joinedMatchIds: [],
      joinedMatchDetails: {},
      pushNotifications: true,
      createdAt: new Date().toISOString(),
      lastActiveMs: Date.now(),
    };

    store.users.push(ownerUser);
    saveStore(store);

    onlineUsersMap.set(ownerUser.id, {
      userId: ownerUser.id,
      username: ownerUser.username,
      email: ownerUser.email,
      currentTab: 'play',
      lastSeenMs: Date.now(),
    });
    for (const targetUid of messengerClients.keys()) {
      sendToMessengerUser(targetUid, { type: 'messenger:directory:dirty' });
    }

    const token = createToken(ownerUser.id);
    const adminUnlockToken = createAdminUnlockToken(ownerUser.id);
    res.status(201).json({
      token,
      adminUnlockToken,
      user: sanitizeUser(ownerUser, store),
      transactions: [],
      orders: [],
      proofs: [],
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, ownerUser),
      supportConfig: resolveSupportConfig(store),
      sealedVault: createUserVault(store, ownerUser),
    });
  });

  // Public Register (Strictly 0.00 coins on signup + strictly BLOCKS sagartmagar05@gmail.com!)
  app.post('/api/auth/register', (req, res) => {
    const {
      firstName,
      lastName,
      username,
      mobile,
      email,
      referralCode,
      password,
    } = req.body ?? {};

    const cleanFirst = String(firstName || '').trim();
    const cleanLast = String(lastName || '').trim();
    const cleanUser = String(username || '').trim();
    const cleanMobile = String(mobile || '').replace(/\D/g, '');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');

    if (isProtectedAdminEmail(cleanEmail)) {
      res.status(403).json({
        error: `${ADMIN_EMAIL} is a protected owner email and cannot be registered by other users.`,
      });
      return;
    }

    if (!cleanFirst || !cleanLast || !cleanUser || cleanMobile.length !== 10 || !cleanEmail || cleanPassword.length < 6) {
      res.status(400).json({
        error: 'Please enter First Name, Last Name, Username, 10-digit Mobile, valid Email, and Password (6+ chars).',
      });
      return;
    }

    const store = loadStore();
    if (store.users.some((u) => u.mobile === cleanMobile)) {
      res.status(409).json({ error: 'Mobile Number already registered' });
      return;
    }
    if (store.users.some((u) => normalizeEmailForAdminCheck(u.email) === normalizeEmailForAdminCheck(cleanEmail))) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    if (store.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
      res.status(409).json({ error: 'Username already taken' });
      return;
    }

    const newUserId = `usr-${crypto.randomUUID()}`;
    const enteredReferralCode = String(referralCode || 'npgaming').trim() || 'npgaming';
    const matchedReferrer = resolveReferrerByCode(store, enteredReferralCode, newUserId);
    const ownCode = generateOwnReferralCodeForCandidate(store, newUserId, cleanUser, cleanEmail);

    const newUser: ServerUser = {
      id: newUserId,
      firstName: cleanFirst,
      lastName: cleanLast,
      username: cleanUser,
      email: cleanEmail,
      mobile: cleanMobile,
      dob: '',
      gender: 'Male',
      referralCode: ownCode,
      ownReferralCode: ownCode,
      referredByCode: enteredReferralCode,
      referredByUserId: matchedReferrer?.id,
      uid: '',
      ign: '',
      passwordHash: hashPassword(cleanPassword),
      depositBalance: 0,
      winningBalance: 0,
      earnedCoins: 0,
      matchesPlayed: 0,
      totalKilled: 0,
      amountWon: 0,
      joinedMatchIds: [],
      joinedMatchDetails: {},
      pushNotifications: true,
      createdAt: new Date().toISOString(),
      lastActiveMs: Date.now(),
    };

    store.users.push(newUser);
    saveStore(store);

    onlineUsersMap.set(newUser.id, {
      userId: newUser.id,
      username: newUser.username,
      email: newUser.email,
      currentTab: 'play',
      lastSeenMs: Date.now(),
    });
    for (const targetUid of messengerClients.keys()) {
      sendToMessengerUser(targetUid, { type: 'messenger:directory:dirty' });
    }

    const token = createToken(newUser.id);
    res.status(201).json({
      token,
      user: sanitizeUser(newUser, store),
      transactions: [],
      orders: [],
      proofs: [],
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, newUser),
      supportConfig: resolveSupportConfig(store),
      sealedVault: createUserVault(store, newUser),
    });
  });

  // Restore server account & wallet from client's server-sealed vault after container restart
  app.post('/api/auth/restore-vault', (req, res) => {
    const candidateVaults = collectCandidateVaults(req.body);
    const rawToken =
      typeof req.body?.token === 'string' && req.body.token.trim()
        ? req.body.token.trim()
        : undefined;

    const store = loadStore();
    let restoredCount = 0;
    for (const v of candidateVaults) {
      const outcome = restoreUserFromVaultIfMissing(store, v);
      if (outcome.restored) {
        restoredCount += 1;
      }
    }
    if (restoredCount > 0) {
      saveStore(store);
    }

    const initialized = store.users.some((u) => isProtectedAdminEmail(u.email));

    if (rawToken) {
      const verified = verifyToken(rawToken);
      if (verified) {
        const user = store.users.find((u) => u.id === verified.uid);
        if (user) {
          user.lastActiveMs = Date.now();
          saveStore(store);
          onlineUsersMap.set(user.id, {
            userId: user.id,
            username: user.username,
            email: user.email,
            currentTab: onlineUsersMap.get(user.id)?.currentTab || 'play',
            lastSeenMs: Date.now(),
          });
          res.json({
            ok: true,
            restoredCount,
            initialized,
            token: rawToken,
            user: sanitizeUser(user, store),
            transactions: store.transactions.filter((t) => t.userId === user.id),
            orders: store.orders.filter((o) => o.userId === user.id),
            proofs: store.proofs.filter((p) => p.userId === user.id),
            matchRosters: groupMatchRosters(store.matchRosters),
            matchRooms: getJoinedRoomsForUser(store, user),
            supportConfig: resolveSupportConfig(store),
            sealedVault: createUserVault(store, user),
          });
          return;
        }
      }
    }

    res.json({
      ok: true,
      restoredCount,
      initialized,
    });
  });

  // Login (Single password authentication for all users including Admin)
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body ?? {};
    const cleanId = String(identifier || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    if (!cleanId || !cleanPass) {
      res.status(400).json({ error: 'Enter your Email, Username, or Mobile and Password.' });
      return;
    }

    const store = loadStore();
    const mobileDigits = cleanId.replace(/\D/g, '');
    const findMatchingUser = () =>
      store.users.find(
        (u) =>
          normalizeEmailForAdminCheck(u.email) === normalizeEmailForAdminCheck(cleanId) ||
          u.username.toLowerCase() === cleanId ||
          (mobileDigits.length >= 7 && u.mobile === mobileDigits)
      );

    let user = findMatchingUser();
    if (!user) {
      const candidateVaults = collectCandidateVaults(req.body);
      let restoredAny = false;
      for (const v of candidateVaults) {
        const outcome = restoreUserFromVaultIfMissing(store, v);
        if (outcome.restored) {
          restoredAny = true;
        }
      }
      if (restoredAny) {
        saveStore(store);
        user = findMatchingUser();
      }
    }

    if (!user || !verifyPassword(cleanPass, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials or password. Access denied.' });
      return;
    }

    let adminUnlockToken: string | undefined;
    if (getUserAdminRole(store, user) !== 'none') {
      adminUnlockToken = createAdminUnlockToken(user.id);
    }

    user.lastActiveMs = Date.now();
    saveStore(store);

    onlineUsersMap.set(user.id, {
      userId: user.id,
      username: user.username,
      email: user.email,
      currentTab: 'play',
      lastSeenMs: Date.now(),
    });
    for (const targetUid of messengerClients.keys()) {
      sendToMessengerUser(targetUid, { type: 'messenger:directory:dirty' });
    }

    const token = createToken(user.id);
    res.json({
      token,
      adminUnlockToken,
      user: sanitizeUser(user, store),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      orders: store.orders.filter((o) => o.userId === user.id),
      proofs: store.proofs.filter((p) => p.userId === user.id),
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, user),
      supportConfig: resolveSupportConfig(store),
      sealedVault: createUserVault(store, user),
    });
  });

  // ADMIN & SUB-ADMIN: Unlock Admin Panel with single password
  app.post('/api/admin/unlock', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted to authorized admin emails only.' });
      return;
    }
    const { password } = req.body ?? {};
    const cleanPassword = String(password || '');

    if (!cleanPassword || !verifyPassword(cleanPassword, authUser.passwordHash)) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    const adminUnlockToken = createAdminUnlockToken(authUser.id);
    res.json({ adminUnlockToken, adminRole: role });
  });

  // Presence Heartbeat (updates active tab, lastSeenMs, and syncs live adminRole in case revoked)
  app.post('/api/presence/ping', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const tab = String(req.body?.tab || 'play').slice(0, 20);
    const nowMs = Date.now();
    onlineUsersMap.set(authUser.id, {
      userId: authUser.id,
      username: authUser.username,
      email: authUser.email,
      currentTab: tab,
      lastSeenMs: nowMs,
    });
    const store = loadStore();
    if (!authUser.lastActiveMs || nowMs - authUser.lastActiveMs > 300_000) {
      const dbUser = store.users.find((u) => u.id === authUser.id);
      if (dbUser) {
        dbUser.lastActiveMs = nowMs;
        saveStore(store);
      }
    }
    const role = getUserAdminRole(store, authUser);
    res.json({
      ok: true,
      isAdmin: role === 'main' || role === 'sub',
      isMainAdmin: role === 'main',
      adminRole: role,
    });
  });

  // Logout (explicit user logout ONLY: revokes token & clears live online presence while strictly preserving wallet balance)
  app.post('/api/auth/logout', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const rawToken = req.headers.authorization?.slice(7).trim() || '';
    onlineUsersMap.delete(authUser.id);
    for (const [k, feed] of tournamentScreenFeeds.entries()) {
      if (feed.userId === authUser.id) {
        tournamentScreenFeeds.delete(k);
      }
    }
    const store = loadStore();
    if (rawToken) {
      if (!Array.isArray(store.revokedTokenHashes)) {
        store.revokedTokenHashes = [];
      }
      const tokenHash = hashSessionToken(rawToken);
      if (!store.revokedTokenHashes.includes(tokenHash)) {
        store.revokedTokenHashes.unshift(tokenHash);
        if (store.revokedTokenHashes.length > 250) {
          store.revokedTokenHashes = store.revokedTokenHashes.slice(0, 250);
        }
      }
    }
    const dbUser = store.users.find((u) => u.id === authUser.id);
    if (dbUser) {
      dbUser.lastActiveMs = Date.now();
    }
    saveStore(store);
    const effectiveUser = dbUser || authUser;
    const preservedBalance = Number(
      (effectiveUser.depositBalance + effectiveUser.winningBalance + effectiveUser.earnedCoins).toFixed(2)
    );
    res.json({
      ok: true,
      preservedBalance,
      sealedVault: createUserVault(store, effectiveUser),
    });
  });

  // Public Customer Support WhatsApp Link Config
  app.get('/api/support/config', (_req, res) => {
    const store = loadStore();
    res.json(resolveSupportConfig(store));
  });

  // Fetch current state
  app.get('/api/me', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    res.json({
      user: sanitizeUser(authUser, store),
      transactions: store.transactions.filter((t) => t.userId === authUser.id),
      orders: store.orders.filter((o) => o.userId === authUser.id),
      proofs: store.proofs.filter((p) => p.userId === authUser.id),
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, authUser),
      supportConfig: resolveSupportConfig(store),
      sealedVault: createUserVault(store, authUser),
    });
  });

  // Get live match rosters (1..48 slots per match)
  app.get('/api/matches/rosters', authenticate, (_req, res) => {
    const store = loadStore();
    res.json({
      matchRosters: groupMatchRosters(store.matchRosters),
    });
  });

  // Get Room ID & Password ONLY for matches this authenticated user joined
  app.get('/api/matches/rooms', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    res.json({
      matchRooms: getJoinedRoomsForUser(store, authUser),
    });
  });

  // Get Watch-Only Live Tournament Screen Feeds & Recent Elimination/Kill Events
  app.get('/api/matches/live-state', authenticate, (_req, res) => {
    const store = loadStore();
    res.json({
      serverNowMs: Date.now(),
      screens: getActiveTournamentScreenFeeds(),
      events: (store.tournamentLiveEvents || []).slice(0, 30),
    });
  });

  // Update Profile
  app.patch('/api/me/profile', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const idx = store.users.findIndex((u) => u.id === authUser.id);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const { firstName, lastName, dob, gender, pushNotifications, uid, ign, avatarUrl } = req.body ?? {};
    const target = store.users[idx];
    if (typeof firstName === 'string' && firstName.trim()) target.firstName = firstName.trim();
    if (typeof lastName === 'string' && lastName.trim()) target.lastName = lastName.trim();
    if (typeof dob === 'string') target.dob = dob;
    if (gender === 'Male' || gender === 'Female') target.gender = gender;
    if (typeof pushNotifications === 'boolean') target.pushNotifications = pushNotifications;
    if (typeof uid === 'string') target.uid = uid.trim();
    if (typeof ign === 'string') target.ign = ign.trim();
    if (typeof avatarUrl === 'string') {
      const cleanAvatar = avatarUrl.trim();
      if (!cleanAvatar) {
        target.avatarUrl = '';
      } else if (isValidImageDataUrl(cleanAvatar) && cleanAvatar.length <= 1_800_000) {
        target.avatarUrl = cleanAvatar;
      } else {
        res.status(400).json({ error: 'Invalid profile photo format or image is too large.' });
        return;
      }
    }

    saveStore(store);
    res.json({
      user: sanitizeUser(target, store),
      sealedVault: createUserVault(store, target),
    });
  });

  // Reset Password
  app.post('/api/me/password', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { oldPassword, newPassword } = req.body ?? {};
    if (!verifyPassword(String(oldPassword || ''), authUser.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect' });
      return;
    }
    if (String(newPassword || '').length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters' });
      return;
    }
    const store = loadStore();
    const target = store.users.find((u) => u.id === authUser.id);
    if (!target) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    target.passwordHash = hashPassword(String(newPassword));
    saveStore(store);
    res.json({ ok: true, sealedVault: createUserVault(store, target) });
  });

  // Lookup FreeFire Player Info (BD Server ONLY)
  app.post('/api/freefire/lookup', authenticate, async (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const cleanUid = String(req.body?.uid || '').replace(/\D/g, '');
    const enteredIgn = String(req.body?.ign || '').trim();
    if (cleanUid.length < 5 || cleanUid.length > 14) {
      res.status(400).json({ error: 'Enter a valid FreeFire UID (5–14 digits).' });
      return;
    }

    const externalResult = await fetchExternalFreeFireProfile(cleanUid);
    if (externalResult.ok) {
      const store = loadStore();
      store.freefireProfiles[cleanUid] = externalResult.profile;
      store.pendingUidLookups = store.pendingUidLookups.filter((p) => p.uid !== cleanUid);
      saveStore(store);
      res.json({ found: true, source: 'live-api', region: 'BD', profile: externalResult.profile });
      return;
    }
    if (externalResult.nonBdRegion) {
      res.status(403).json({
        found: false,
        source: 'non-bd-server',
        region: externalResult.nonBdRegion,
        error: `Only BD (Bangladesh) Server UIDs work! UID ${cleanUid} belongs to ${externalResult.nonBdRegion} server.`,
      });
      return;
    }

    const store = loadStore();
    const saved = store.freefireProfiles[cleanUid];
    if (saved) {
      const savedRegion = (saved.region || 'BD').toUpperCase();
      if (savedRegion !== 'BD' && savedRegion !== 'BANGLADESH') {
        res.status(403).json({
          found: false,
          source: 'non-bd-server',
          region: savedRegion,
          error: `Only BD (Bangladesh) Server UIDs work! UID ${cleanUid} is on ${savedRegion} server.`,
        });
        return;
      }
      res.json({
        found: true,
        source: 'verified-registry',
        region: 'BD',
        profile: { ...saved, region: 'BD' },
      });
      return;
    }

    // Record unverified BD UID lookup so Admin (sagartmagar05@gmail.com) can verify level, likes, avatar & banner
    const idx = store.pendingUidLookups.findIndex((p) => p.uid === cleanUid);
    const pendingRec: PendingUidLookupRecord = {
      uid: cleanUid,
      ign: enteredIgn || 'BD Player Lookup',
      requestedBy: authUser.username,
      requestedAt: formatNow(),
    };
    if (idx >= 0) {
      store.pendingUidLookups[idx] = pendingRec;
    } else {
      store.pendingUidLookups.unshift(pendingRec);
    }
    saveStore(store);

    res.json({
      found: false,
      source: 'not-found',
      region: 'BD',
      uid: cleanUid,
      error: `Could not verify UID ${cleanUid} on BD (Bangladesh) Server. Check the UID and try again.`,
    });
  });

  // Save/Verify Player FreeFire Profile (BD Server ONLY)
  app.post('/api/freefire/verify', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { uid, ign, level, likes, region, avatarUrl, bannerUrl } = req.body ?? {};
    const cleanUid = String(uid || '').replace(/\D/g, '');
    const cleanIgn = String(ign || '').trim();
    const numLevel = Math.floor(Number(level));
    const numLikes = Math.max(0, Math.floor(Number(likes) || 0));
    const reqRegion = String(region || 'BD').trim().toUpperCase();

    if (reqRegion !== 'BD' && reqRegion !== 'BANGLADESH') {
      res.status(403).json({ error: 'Only BD (Bangladesh) Server UIDs are supported.' });
      return;
    }

    if (cleanUid.length < 5 || !cleanIgn || Number.isNaN(numLevel) || numLevel < 1 || numLevel > 120) {
      res.status(400).json({
        error: 'Enter valid FreeFire UID (5+ digits), In-Game Name, and Level (1–120).',
      });
      return;
    }

    const cleanAvatar = isValidImageDataUrl(avatarUrl) ? avatarUrl : undefined;
    const cleanBanner = isValidImageDataUrl(bannerUrl) ? bannerUrl : undefined;

    const store = loadStore();
    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    user.uid = cleanUid;
    user.ign = cleanIgn;
    user.ffLevel = numLevel;
    user.ffLikes = numLikes;
    user.ffRegion = 'BD';
    if (cleanAvatar !== undefined) {
      user.ffAvatarUrl = cleanAvatar;
    }
    if (cleanBanner !== undefined) {
      user.ffBannerUrl = cleanBanner;
    }

    store.freefireProfiles[cleanUid] = {
      uid: cleanUid,
      ign: cleanIgn,
      level: numLevel,
      likes: numLikes,
      region: 'BD',
      avatarUrl: cleanAvatar ?? user.ffAvatarUrl,
      bannerUrl: cleanBanner ?? user.ffBannerUrl,
      updatedAt: formatNow(),
    };
    store.pendingUidLookups = store.pendingUidLookups.filter((p) => p.uid !== cleanUid);
    saveStore(store);

    res.json({
      user: sanitizeUser(user, store),
      profile: store.freefireProfiles[cleanUid],
    });
  });

  // Join Match (enforces Nepal Time 15m pre-match window + verified Level 40+ + slot 1..48)
  app.post('/api/matches/join', authenticate, async (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const {
      matchId,
      matchTitle,
      entryCoins,
      playerUid,
      playerIgn,
      mode,
      map,
      totalPlayers,
    } = req.body ?? {};

    const idClean = String(matchId || '').trim();
    const uidClean = String(playerUid || '').replace(/\D/g, '');
    const ignClean = String(playerIgn || '').trim();

    if (!idClean || uidClean.length < 5) {
      res.status(400).json({ error: 'Enter a valid BD Server FreeFire UID (5+ digits) to join this match.' });
      return;
    }

    // 1. Authoritative Nepal Time (Asia/Kathmandu) 15-minute pre-match join window check
    const authoritativeMatch = INITIAL_MATCHES.find((m) => m.id === idClean);
    const effectiveTime = authoritativeMatch?.time;
    if (effectiveTime) {
      const windowStatus = getMatchJoinWindowStatus(effectiveTime);
      if (!windowStatus.canJoin) {
        const nowNpt = getNepalNow();
        res.status(403).json({
          error: `Join locked! Match starts at ${windowStatus.matchTimeNpt} NPT. ${windowStatus.detailMessage} (Nepal Time now: ${nowNpt.formattedTime})`,
        });
        return;
      }
    }

    // 2. Authoritative FreeFire Profile, BD Server ONLY & Level 40+ check
    let store = loadStore();
    let verifiedProfile: SavedFreeFireProfile | undefined = store.freefireProfiles[uidClean];
    if (!verifiedProfile) {
      const liveResult = await fetchExternalFreeFireProfile(uidClean);
      if (liveResult.ok) {
        store.freefireProfiles[uidClean] = liveResult.profile;
        verifiedProfile = liveResult.profile;
      } else if (liveResult.nonBdRegion) {
        res.status(403).json({
          error: `Only BD (Bangladesh) Server UIDs are allowed! UID ${uidClean} belongs to ${liveResult.nonBdRegion} server.`,
        });
        return;
      }
    }

    if (!verifiedProfile) {
      res.status(403).json({
        error:
          'BD Server FreeFire UID could not be verified. Check your BD UID (Level 40+ required) and try again.',
      });
      return;
    }

    const profileRegion = (verifiedProfile.region || 'BD').toUpperCase();
    if (profileRegion !== 'BD' && profileRegion !== 'BANGLADESH') {
      res.status(403).json({
        error: `Only BD (Bangladesh) Server UIDs work here! UID ${uidClean} is on ${profileRegion} server.`,
      });
      return;
    }

    if (verifiedProfile.level < 40) {
      res.status(403).json({
        error: `Level 40+ required to join! UID ${uidClean} (${verifiedProfile.ign}) is Level ${verifiedProfile.level}.`,
      });
      return;
    }

    const fee = authoritativeMatch ? authoritativeMatch.entryCoins : Number(entryCoins);
    const maxSlots = Math.min(
      48,
      Math.max(2, authoritativeMatch?.totalPlayers || Number(totalPlayers) || 48)
    );

    if (Number.isNaN(fee) || fee < 0) {
      res.status(400).json({ error: 'Invalid match entry fee.' });
      return;
    }

    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (user.joinedMatchIds.includes(idClean)) {
      res.status(409).json({ error: 'You have already joined this match.' });
      return;
    }

    const existingRoster = store.matchRosters.filter((r) => r.matchId === idClean);
    if (existingRoster.length >= maxSlots) {
      res.status(409).json({ error: `Match is full (${maxSlots}/${maxSlots} players joined).` });
      return;
    }

    const total = user.depositBalance + user.winningBalance + user.earnedCoins;
    if (total < fee) {
      res.status(400).json({ error: `Insufficient balance (${fee} Coins needed). Deposit via QR first.` });
      return;
    }

    let remaining = fee;
    const fromEarned = Math.min(user.earnedCoins, remaining);
    user.earnedCoins = Number((user.earnedCoins - fromEarned).toFixed(2));
    remaining -= fromEarned;

    const fromDeposit = Math.min(user.depositBalance, remaining);
    user.depositBalance = Number((user.depositBalance - fromDeposit).toFixed(2));
    remaining -= fromDeposit;

    const fromWin = Math.min(user.winningBalance, remaining);
    user.winningBalance = Number((user.winningBalance - fromWin).toFixed(2));

    const slotNumber = existingRoster.length + 1;
    const joinedAt = formatNow();
    const resolvedIgn = verifiedProfile.ign || ignClean;
    const resolvedLevel = verifiedProfile.level;
    const resolvedLikes = verifiedProfile.likes;
    const resolvedGuildName = verifiedProfile.guildName || user.ffGuildName || '';
    const validAvatar = verifiedProfile.avatarUrl || user.ffAvatarUrl || '';
    const validBanner = verifiedProfile.bannerUrl || user.ffBannerUrl || '';

    user.uid = uidClean;
    user.ign = resolvedIgn;
    user.ffLevel = resolvedLevel;
    user.ffLikes = resolvedLikes;
    if (resolvedGuildName) user.ffGuildName = resolvedGuildName;
    user.ffRegion = 'BD';
    if (validAvatar) user.ffAvatarUrl = validAvatar;
    if (validBanner) user.ffBannerUrl = validBanner;
    if (!user.matchOutcomes) user.matchOutcomes = {};
    user.matchOutcomes[idClean] = 'active';
    user.joinedMatchIds.push(idClean);
    user.joinedMatchDetails[idClean] = `${resolvedIgn} (BD · UID:${uidClean}, Lv.${resolvedLevel})`;
    user.matchesPlayed += 1;

    store.matchRosters.push({
      slotNumber,
      matchId: idClean,
      userId: user.id,
      username: user.username,
      playerUid: uidClean,
      playerIgn: resolvedIgn,
      playerLevel: resolvedLevel,
      playerLikes: resolvedLikes,
      playerGuildName: resolvedGuildName || undefined,
      playerRegion: 'BD',
      playerAvatarUrl: validAvatar || undefined,
      playerBannerUrl: validBanner || undefined,
      joinedAt,
      joinedAtMs: Date.now(),
    });

    const tx: ServerTransaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'match_join',
      title: `Joined ${String(authoritativeMatch?.title || matchTitle || `Match #${idClean}`)} (Slot #${slotNumber})`,
      amount: fee,
      direction: 'debit',
      status: 'Completed',
      timestamp: joinedAt,
      detail: `${String(authoritativeMatch?.mode || mode || 'Solo')} · ${String(authoritativeMatch?.map || map || 'Bermuda')} · ${resolvedIgn} (UID:${uidClean} · Lv.${resolvedLevel})`,
    };
    store.transactions.unshift(tx);
    pushMainAdminNotification(store, {
      category: 'join',
      title: `Joined Tournament Match`,
      message: `@${user.username} (${resolvedIgn}) joined ${String(authoritativeMatch?.title || matchTitle || `Match #${idClean}`)} · Slot #${slotNumber} (₹${fee})`,
      actorUsername: user.username,
      actorUserId: user.id,
      amountCoins: fee,
      referenceId: idClean,
      targetSubView: 'overview',
    });
    saveStore(store);

    res.json({
      slotNumber,
      user: sanitizeUser(user, store),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, user),
      sealedVault: createUserVault(store, user),
    });
  });

  // Mark Joined Match as Loss (0 Kills -> auto-leaves tournament with NO coin refund)
  app.post('/api/matches/loss', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { matchId } = req.body ?? {};
    const idClean = String(matchId || '').trim();

    const store = loadStore();
    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (!user.joinedMatchIds.includes(idClean)) {
      res.status(400).json({ error: 'Join the match first before reporting result.' });
      return;
    }

    if (!user.matchOutcomes) user.matchOutcomes = {};
    user.matchOutcomes[idClean] = 'loss';

    // Automatically leave the tournament with NO coin refund (entry coins stay deducted)
    user.joinedMatchIds = user.joinedMatchIds.filter((id) => id !== idClean);
    delete user.joinedMatchDetails[idClean];
    store.matchRosters = store.matchRosters.filter(
      (r) => !(r.matchId === idClean && r.userId === user.id)
    );
    const remainingForMatch = store.matchRosters
      .filter((r) => r.matchId === idClean)
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs);
    remainingForMatch.forEach((entry, idx) => {
      entry.slotNumber = idx + 1;
    });

    saveStore(store);

    res.json({
      user: sanitizeUser(user, store),
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, user),
      sealedVault: createUserVault(store, user),
    });
  });

  // Top Up FreeFire Diamonds Order (BD Server FreeFire ONLY · All Levels Eligible, No Level Restriction)
  app.post('/api/topup/order', authenticate, async (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { packageTitle, coins, uid, ign } = req.body ?? {};
    const cost = Number(coins);
    const uidClean = String(uid || '').replace(/\D/g, '');
    const ignInput = String(ign || '').trim();

    if (!packageTitle || Number.isNaN(cost) || cost <= 0 || uidClean.length < 5) {
      res.status(400).json({ error: 'Select a package and enter a valid BD Server FreeFire UID.' });
      return;
    }

    const store = loadStore();
    let verifiedProfile: SavedFreeFireProfile | undefined = store.freefireProfiles[uidClean];
    if (!verifiedProfile) {
      const liveResult = await fetchExternalFreeFireProfile(uidClean);
      if (liveResult.ok) {
        store.freefireProfiles[uidClean] = liveResult.profile;
        verifiedProfile = liveResult.profile;
      } else if (liveResult.nonBdRegion) {
        res.status(403).json({
          error: `Only BD (Bangladesh) Server FreeFire IDs work for Top Up! UID ${uidClean} belongs to ${liveResult.nonBdRegion} server.`,
        });
        return;
      }
    }

    if (!verifiedProfile) {
      res.status(403).json({
        error: `Could not verify BD Server FreeFire UID ${uidClean}. Check the UID first (any level on BD Server is allowed).`,
      });
      return;
    }

    const profileRegion = (verifiedProfile.region || 'BD').toUpperCase();
    if (profileRegion !== 'BD' && profileRegion !== 'BANGLADESH') {
      res.status(403).json({
        error: `Only BD (Bangladesh) Server FreeFire IDs work here! UID ${uidClean} is on ${profileRegion} server.`,
      });
      return;
    }

    // Notice: Zero level check for Diamond Top Up — any BD Server level (1+) is eligible!
    const resolvedIgn = verifiedProfile.ign || ignInput;
    if (!resolvedIgn) {
      res.status(400).json({ error: 'FreeFire In-Game Name could not be resolved.' });
      return;
    }

    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const total = user.depositBalance + user.winningBalance + user.earnedCoins;
    if (total < cost) {
      res.status(400).json({ error: `Insufficient balance (${cost} Coins needed).` });
      return;
    }

    let remaining = cost;
    const fromEarned = Math.min(user.earnedCoins, remaining);
    user.earnedCoins = Number((user.earnedCoins - fromEarned).toFixed(2));
    remaining -= fromEarned;

    const fromDeposit = Math.min(user.depositBalance, remaining);
    user.depositBalance = Number((user.depositBalance - fromDeposit).toFixed(2));
    remaining -= fromDeposit;

    const fromWin = Math.min(user.winningBalance, remaining);
    user.winningBalance = Number((user.winningBalance - fromWin).toFixed(2));

    user.uid = uidClean;
    user.ign = resolvedIgn;
    user.ffLevel = verifiedProfile.level;
    user.ffLikes = verifiedProfile.likes;
    if (verifiedProfile.guildName) user.ffGuildName = verifiedProfile.guildName;
    user.ffRegion = 'BD';
    if (verifiedProfile.avatarUrl) user.ffAvatarUrl = verifiedProfile.avatarUrl;
    if (verifiedProfile.bannerUrl) user.ffBannerUrl = verifiedProfile.bannerUrl;

    const order: ServerOrder = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      packageTitle: String(packageTitle),
      coins: cost,
      uid: uidClean,
      ign: resolvedIgn,
      status: 'Completed',
      timestamp: formatNow(),
      fulfillmentStatus: 'Pending Delivery',
    };

    const tx: ServerTransaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'topup',
      title: String(packageTitle),
      amount: cost,
      direction: 'debit',
      status: 'Completed',
      timestamp: formatNow(),
      detail: `BD UID ${uidClean} (${resolvedIgn} · Lv.${verifiedProfile.level})`,
    };

    store.orders.unshift(order);
    store.transactions.unshift(tx);
    saveStore(store);

    res.json({
      user: sanitizeUser(user, store),
      orders: store.orders.filter((o) => o.userId === user.id),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      sealedVault: createUserVault(store, user),
    });
  });

  // Withdraw (Minimum 100 Coins, strictly from Game Winning Balance only)
  app.post('/api/wallet/withdraw', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { mobile, amount, method } = req.body ?? {};
    const cleanMobile = String(mobile || '').replace(/\D/g, '');
    const amt = Number(amount);

    if (cleanMobile.length !== 10 || Number.isNaN(amt) || amt < 100 || (method !== 'Esewa' && method !== 'Khalti')) {
      res.status(400).json({
        error: 'Enter a valid 10-digit mobile number and minimum withdrawal of 100 Coins (Lucky Draw, Tap-Tap, or FF Tournament winnings only).',
      });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (amt > user.winningBalance) {
      res.status(400).json({
        error: `Only coins earned from Lucky Draw, Tap-Tap, and FF Tournament can be withdrawn. Your Winning balance is ₹${user.winningBalance.toFixed(2)}.`,
      });
      return;
    }

    user.winningBalance = Number((user.winningBalance - amt).toFixed(2));
    store.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'withdraw',
      title: `Withdraw to ${method}`,
      amount: amt,
      direction: 'debit',
      status: 'Pending',
      timestamp: formatNow(),
      detail: `+977 ${cleanMobile}`,
    });
    pushMainAdminNotification(store, {
      category: 'withdraw',
      title: `Withdraw Request (₹${amt.toFixed(0)})`,
      message: `@${user.username} requested ₹${amt.toFixed(2)} withdraw via ${method} (+977 ${cleanMobile})`,
      actorUsername: user.username,
      actorUserId: user.id,
      amountCoins: amt,
      referenceId: cleanMobile,
      targetSubView: 'proofs',
    });
    saveStore(store);

    res.json({
      user: sanitizeUser(user, store),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      sealedVault: createUserVault(store, user),
    });
  });

  // Balance Transfer (P2P Coin Transfer from one joined app user to another)
  app.post('/api/wallet/transfer', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { toUserId, toIdentifier, amount, walletSource, note } = req.body ?? {};
    const amt = Number(Number(amount).toFixed(2));
    const source: 'deposit' | 'winning' = walletSource === 'winning' ? 'winning' : 'deposit';

    if (!Number.isFinite(amt) || amt < 1 || amt > 100_000) {
      res.status(400).json({ error: 'Enter a valid transfer amount (minimum ₹1.00).' });
      return;
    }

    const store = loadStore();
    const sender = store.users.find((u) => u.id === authUser.id);
    if (!sender) {
      res.status(404).json({ error: 'Sender account not found.' });
      return;
    }

    const rawId = String(toUserId || '').trim();
    const rawIdent = String(toIdentifier || '').trim().toLowerCase();
    const mobileDigits = rawIdent.replace(/\D/g, '');
    const recipient = rawId
      ? store.users.find((u) => u.id === rawId)
      : store.users.find(
          (u) =>
            u.username.toLowerCase() === rawIdent ||
            normalizeEmailForAdminCheck(u.email) === normalizeEmailForAdminCheck(rawIdent) ||
            (mobileDigits.length >= 7 && u.mobile === mobileDigits)
        );

    if (!recipient) {
      res.status(404).json({ error: 'Recipient user not found. Select a joined player or check username/mobile.' });
      return;
    }
    if (recipient.id === sender.id) {
      res.status(400).json({ error: 'Cannot transfer balance to your own account.' });
      return;
    }

    const senderBalance = source === 'winning' ? sender.winningBalance : sender.depositBalance;
    if (amt > senderBalance) {
      res.status(400).json({
        error: `Insufficient ${source === 'winning' ? 'Winning' : 'Deposit'} balance (available: ₹${senderBalance.toFixed(2)}).`,
      });
      return;
    }

    if (source === 'winning') {
      sender.winningBalance = Number((sender.winningBalance - amt).toFixed(2));
    } else {
      sender.depositBalance = Number((sender.depositBalance - amt).toFixed(2));
    }
    recipient.depositBalance = Number((recipient.depositBalance + amt).toFixed(2));

    const cleanNote = String(note || '').trim().slice(0, 80);
    const ts = formatNow();
    const senderTx: ServerTransaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: sender.id,
      type: 'transfer',
      title: `Transfer to @${recipient.username}`,
      amount: amt,
      direction: 'debit',
      status: 'Completed',
      timestamp: ts,
      detail: cleanNote ? `${source === 'winning' ? 'Winning' : 'Deposit'} · ${cleanNote}` : `Sent from ${source} wallet`,
    };
    const recipientTx: ServerTransaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: recipient.id,
      type: 'transfer',
      title: `Received from @${sender.username}`,
      amount: amt,
      direction: 'credit',
      status: 'Completed',
      timestamp: ts,
      detail: cleanNote ? cleanNote : 'Balance Transfer to Deposit Wallet',
    };
    store.transactions.unshift(senderTx, recipientTx);

    if (!Array.isArray(store.messengerMessages)) {
      store.messengerMessages = [];
    }
    const transferMsg: DirectMessageRecord = {
      id: `msg-${crypto.randomUUID().slice(0, 10)}`,
      fromUserId: sender.id,
      toUserId: recipient.id,
      text: `Sent ₹${amt.toFixed(2)} Coins${cleanNote ? ` · "${cleanNote}"` : ''}`,
      kind: 'transfer',
      timestamp: ts,
      createdAtMs: Date.now(),
      readByRecipient: false,
    };
    store.messengerMessages.push(transferMsg);

    saveStore(store);

    sendToMessengerUser(recipient.id, {
      type: 'wallet:updated',
      payload: {
        user: sanitizeUser(recipient, store),
        transactions: store.transactions.filter((t) => t.userId === recipient.id),
        notice: `@${sender.username} transferred ₹${amt.toFixed(2)} Coins to your wallet!`,
      },
    });
    sendToMessengerUser(recipient.id, {
      type: 'messenger:message',
      payload: transferMsg,
    });
    sendToMessengerUser(sender.id, {
      type: 'messenger:message',
      payload: transferMsg,
    });

    res.json({
      user: sanitizeUser(sender, store),
      transactions: store.transactions.filter((t) => t.userId === sender.id),
      recipient: {
        id: recipient.id,
        username: recipient.username,
        avatarUrl: recipient.avatarUrl || '',
      },
      sealedVault: createUserVault(store, sender),
    });
  });

  // Submit Screenshot Proof -> Single-use screenshot check + 90m window check -> Pending Review
  app.post('/api/proofs', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const { category, referenceId, amountValue, amountLabel, notes, imageDataUrl, fileName } =
      req.body ?? {};

    if (category !== 'Payment Deposit' && category !== 'Match Winning') {
      res.status(400).json({ error: 'Invalid proof category' });
      return;
    }
    if (!isValidImageDataUrl(imageDataUrl)) {
      res.status(400).json({ error: 'Please upload a valid PNG/JPG/WebP screenshot image.' });
      return;
    }

    const store = loadStore();
    const imageHash = hashImageDataUrl(imageDataUrl);
    const isDuplicateScreenshot =
      store.usedImageHashes.includes(imageHash) ||
      store.proofs.some((p) => p.imageHash === imageHash || p.imageDataUrl === imageDataUrl);
    if (isDuplicateScreenshot) {
      res.status(409).json({
        error: 'Duplicate screenshot blocked! Each screenshot can only be submitted once.',
      });
      return;
    }

    const numericVal = Math.max(0, Number(amountValue) || 0);
    const refStr = String(referenceId || `REF-${Date.now().toString().slice(-6)}`).trim();

    let targetMatchId: string | undefined;
    let perKillRate = 0;
    let updatedUser = authUser;

    if (category === 'Match Winning') {
      const matchMatch = refStr.match(/(\d{3,6})/);
      if (matchMatch) {
        targetMatchId = matchMatch[1];
        const authoritativeMatch = INITIAL_MATCHES.find((m) => m.id === targetMatchId);
        const dbUser = store.users.find((u) => u.id === authUser.id);

        if (authoritativeMatch) {
          perKillRate = authoritativeMatch.perKill;
          if (!dbUser || !dbUser.joinedMatchIds.includes(targetMatchId)) {
            res.status(403).json({
              error: `Join Match #${targetMatchId} before submitting a Win Success screenshot.`,
            });
            return;
          }

          const resultWin = getMatchResultWindowStatus(authoritativeMatch.time);
          if (!resultWin.canSubmitResult) {
            res.status(403).json({
              error: resultWin.detailMessage,
            });
            return;
          }

          const alreadySubmittedForMatch = store.proofs.some(
            (p) =>
              p.userId === authUser.id &&
              p.category === 'Match Winning' &&
              p.matchId === targetMatchId &&
              p.status !== 'Rejected'
          );
          if (alreadySubmittedForMatch) {
            res.status(409).json({
              error: `Win proof for Match #${targetMatchId} was already submitted and cannot be sent twice.`,
            });
            return;
          }
        }

        if (dbUser && targetMatchId && dbUser.joinedMatchIds.includes(targetMatchId)) {
          if (!dbUser.matchOutcomes) dbUser.matchOutcomes = {};
          dbUser.matchOutcomes[targetMatchId] = 'win_submitted';

          // Automatically leave the tournament on Win Success submission (NO coin refund)
          dbUser.joinedMatchIds = dbUser.joinedMatchIds.filter((id) => id !== targetMatchId);
          delete dbUser.joinedMatchDetails[targetMatchId];
          store.matchRosters = store.matchRosters.filter(
            (r) => !(r.matchId === targetMatchId && r.userId === dbUser.id)
          );
          const remainingForMatch = store.matchRosters
            .filter((r) => r.matchId === targetMatchId)
            .sort((a, b) => a.joinedAtMs - b.joinedAtMs);
          remainingForMatch.forEach((entry, idx) => {
            entry.slotNumber = idx + 1;
          });

          updatedUser = dbUser;
        }
      }
    }

    const newProof: ServerProof = {
      id: `prf-${crypto.randomUUID().slice(0, 8)}`,
      userId: authUser.id,
      username: authUser.username,
      userEmail: authUser.email,
      category,
      referenceId: refStr,
      matchId: targetMatchId,
      perKillRate: perKillRate > 0 ? perKillRate : undefined,
      imageHash,
      amountValue: numericVal,
      amountLabel: String(amountLabel || `₹${numericVal.toFixed(2)}`).trim(),
      notes: String(notes || '').trim() || `${category} screenshot`,
      imageDataUrl,
      fileName: String(fileName || 'screenshot.png').slice(0, 120),
      submittedAt: formatNow(),
      status: 'Pending Review',
    };

    store.usedImageHashes.push(imageHash);
    store.proofs.unshift(newProof);
    pushMainAdminNotification(store, {
      category: category === 'Payment Deposit' ? 'deposit_screenshot' : 'win',
      title:
        category === 'Payment Deposit'
          ? `Deposit Screenshot (${newProof.amountLabel})`
          : `Match Win Screenshot (${newProof.amountLabel})`,
      message:
        category === 'Payment Deposit'
          ? `@${authUser.username} uploaded a QR deposit screenshot (${newProof.amountLabel}, Ref: ${refStr})`
          : `@${authUser.username} submitted a Match Winning screenshot (${newProof.amountLabel}, Ref: ${refStr})`,
      actorUsername: authUser.username,
      actorUserId: authUser.id,
      amountCoins: numericVal,
      referenceId: newProof.id,
      targetSubView: 'proofs',
    });
    saveStore(store);

    res.status(201).json({
      proof: newProof,
      user: sanitizeUser(updatedUser, store),
      proofs: store.proofs.filter((p) => p.userId === authUser.id),
      matchRosters: groupMatchRosters(store.matchRosters),
      matchRooms: getJoinedRoomsForUser(store, updatedUser),
      sealedVault: createUserVault(store, updatedUser),
    });
  });

  // ADMIN & SUB-ADMIN: View submitted proofs (Main Admin sees all; Sub-Admin sees Payment Deposit Top-Up proofs ONLY)
  app.get('/api/admin/proofs', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({
        error: 'Enter password to unlock Admin Panel.',
        requiresUnlock: true,
      });
      return;
    }
    const filteredProofs =
      role === 'main'
        ? store.proofs
        : store.proofs.filter((p) => p.category === 'Payment Deposit');
    res.json({ proofs: filteredProofs });
  });

  // ADMIN & SUB-ADMIN: Overview (Main Admin gets full monitoring + sub-admins; Sub-Admin gets ONLY Top-Up orders & Match Rooms)
  app.get('/api/admin/overview', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({
        error: 'Admin unlock required.',
        requiresUnlock: true,
      });
      return;
    }

    const userLookupMap = new Map(store.users.map((u) => [u.id, u]));
    const topupOrders = store.orders.slice(0, 60).map((ord) => {
      const owner = userLookupMap.get(ord.userId);
      return {
        ...ord,
        fulfillmentStatus: ord.fulfillmentStatus || 'Pending Delivery',
        username: owner?.username || 'Player',
        userEmail: owner?.email || '',
      };
    });

    if (role === 'sub') {
      res.json({
        isSubAdmin: true,
        adminRooms: store.matchRooms,
        topupOrders,
      });
      return;
    }

    const nowMs = Date.now();
    for (const [uid, entry] of onlineUsersMap.entries()) {
      if (nowMs - entry.lastSeenMs > ONLINE_WINDOW_MS * 2) {
        onlineUsersMap.delete(uid);
      }
    }

    const onlineUsers = Array.from(onlineUsersMap.values())
      .filter((entry) => nowMs - entry.lastSeenMs <= ONLINE_WINDOW_MS)
      .sort((a, b) => b.lastSeenMs - a.lastSeenMs)
      .map((entry) => ({
        userId: entry.userId,
        username: entry.username,
        email: entry.email,
        currentTab: entry.currentTab,
        lastSeenAgoSec: Math.max(0, Math.floor((nowMs - entry.lastSeenMs) / 1000)),
        isSubAdmin: getUserAdminRole(store, { email: entry.email }) === 'sub',
      }));

    const onlineIdSet = new Set(onlineUsers.map((u) => u.userId));
    const offlineUsers = store.users
      .filter((u) => !onlineIdSet.has(u.id))
      .map((u) => {
        const lastEntry = onlineUsersMap.get(u.id);
        const lastMs = u.lastActiveMs ?? lastEntry?.lastSeenMs ?? null;
        const lastSeenAgoSec =
          typeof lastMs === 'number' && lastMs > 0
            ? Math.max(0, Math.floor((nowMs - lastMs) / 1000))
            : null;
        let lastActiveLabel = 'Offline';
        if (lastSeenAgoSec !== null) {
          if (lastSeenAgoSec < 60) lastActiveLabel = `${lastSeenAgoSec}s ago`;
          else if (lastSeenAgoSec < 3600) lastActiveLabel = `${Math.floor(lastSeenAgoSec / 60)}m ago`;
          else if (lastSeenAgoSec < 86400) lastActiveLabel = `${Math.floor(lastSeenAgoSec / 3600)}h ago`;
          else lastActiveLabel = `${Math.floor(lastSeenAgoSec / 86400)}d ago`;
        }
        return {
          userId: u.id,
          username: u.username,
          email: u.email,
          joinedMatchesCount: u.joinedMatchIds.length,
          lastSeenAgoSec,
          lastActiveLabel,
          createdAt: u.createdAt,
          isSubAdmin: getUserAdminRole(store, u) === 'sub',
        };
      })
      .sort((a, b) => {
        if (a.lastSeenAgoSec !== null && b.lastSeenAgoSec !== null) {
          return a.lastSeenAgoSec - b.lastSeenAgoSec;
        }
        if (a.lastSeenAgoSec !== null) return -1;
        if (b.lastSeenAgoSec !== null) return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    const grouped = groupMatchRosters(store.matchRosters);
    const joinedByMatch = Object.entries(grouped).map(([matchId, players]) => ({
      matchId,
      count: players.length,
      players,
    }));
    const uniqueJoinedUsers = new Set(store.matchRosters.map((r) => r.userId)).size;

    const subAdmins = store.subAdmins.map((sa) => {
      const matchedUser = store.users.find(
        (u) => normalizeEmailForAdminCheck(u.email) === sa.normalizedEmail
      );
      return {
        ...sa,
        registered: Boolean(matchedUser),
        username: matchedUser?.username,
      };
    });

    const revokedSubAdmins = (store.revokedSubAdmins || []).map((ra) => {
      const matchedUser = store.users.find(
        (u) => normalizeEmailForAdminCheck(u.email) === ra.normalizedEmail
      );
      return {
        ...ra,
        username: matchedUser?.username,
      };
    });

    res.json({
      isSubAdmin: false,
      onlineCount: onlineUsers.length,
      onlineUsers,
      offlineCount: offlineUsers.length,
      offlineUsers,
      totalRegisteredUsers: store.users.length,
      totalJoinedEntries: store.matchRosters.length,
      uniqueJoinedUsers,
      joinedByMatch,
      verifiedProfiles: Object.values(store.freefireProfiles),
      pendingUidLookups: store.pendingUidLookups,
      adminRooms: store.matchRooms,
      topupOrders,
      subAdmins,
      revokedSubAdmins,
      referralReport: buildMainAdminReferralReport(store),
      luckyDraw: buildLuckyDrawStateResponse(store, authUser, true),
      tapTap: buildTapTapStateResponse(store, authUser.id),
      downloadFiles: buildPublicDownloadsList(
        store,
        `${req.protocol}://${req.get('host') || 'localhost:3000'}`
      ).files,
      supportConfig: resolveSupportConfig(store),
    });
  });

  // PLAYER + ADMIN: Fetch Today's Sequential Lucky Draw State (20 -> 10 -> 5 Coins, Max 48 Members)
  app.get('/api/lucky-draw', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const isMain = getUserAdminRole(store, authUser) === 'main';
    res.json(buildLuckyDrawStateResponse(store, authUser, isMain));
  });

  // PLAYER + ADMIN: Join Active Lucky Draw Tier (20 -> 10 -> 5 Coins, Max 3 Draws/Day, Max 48 Members)
  app.post('/api/lucky-draw/join', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const dayKey = syncLuckyDrawState(store);

    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const todayRounds = (store.luckyDrawRounds || [])
      .filter((r) => r.dayKey === dayKey)
      .sort((a, b) => a.tierIndex - b.tierIndex);

    const spinningRound = todayRounds.find((r) => r.status === 'spinning');
    if (spinningRound) {
      res.status(409).json({
        error: 'Lucky Draw is currently spinning live! Wait for the result before joining the next draw.',
      });
      return;
    }

    const openRound = todayRounds.find((r) => r.status === 'open');
    if (!openRound) {
      res.status(409).json({
        error: 'All 3 daily Lucky Draws (20, 10, 5 Coins) are completed for today. Come back tomorrow!',
      });
      return;
    }

    const userJoinedTodayCount = todayRounds.filter((r) =>
      r.participants.some((p) => p.userId === user.id)
    ).length;
    if (userJoinedTodayCount >= 3) {
      res.status(409).json({
        error: 'You have reached the daily limit of 3 Lucky Draw joins today.',
      });
      return;
    }

    if (openRound.participants.some((p) => p.userId === user.id)) {
      res.status(409).json({
        error: `You have already joined ${openRound.title}. Wait for Admin to spin!`,
      });
      return;
    }

    const maxPlayers = Math.min(48, openRound.maxPlayers || 48);
    if (openRound.participants.length >= maxPlayers) {
      res.status(409).json({
        error: `${openRound.title} is full (${maxPlayers}/${maxPlayers} members joined).`,
      });
      return;
    }

    const fee = openRound.entryCoins;
    const total = user.depositBalance + user.winningBalance + user.earnedCoins;
    if (total < fee) {
      res.status(400).json({
        error: `Insufficient balance (${fee} Coins needed for ${openRound.title}). Deposit via QR first.`,
      });
      return;
    }

    let remaining = fee;
    const fromEarned = Math.min(user.earnedCoins, remaining);
    user.earnedCoins = Number((user.earnedCoins - fromEarned).toFixed(2));
    remaining -= fromEarned;

    const fromDeposit = Math.min(user.depositBalance, remaining);
    user.depositBalance = Number((user.depositBalance - fromDeposit).toFixed(2));
    remaining -= fromDeposit;

    const fromWin = Math.min(user.winningBalance, remaining);
    user.winningBalance = Number((user.winningBalance - fromWin).toFixed(2));

    const slotNumber = openRound.participants.length + 1;
    const joinedAt = formatNow();
    openRound.participants.push({
      slotNumber,
      userId: user.id,
      username: user.username,
      uid: user.uid || undefined,
      ign: user.ign || undefined,
      joinedAt,
      joinedAtMs: Date.now(),
    });

    store.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'lucky_draw',
      title: `Joined ${openRound.title} (Slot #${slotNumber})`,
      amount: fee,
      direction: 'debit',
      status: 'Completed',
      timestamp: joinedAt,
      detail: `Entry ${fee} Coins · Prize ${openRound.prizeCoins} Coins`,
    });
    pushMainAdminNotification(store, {
      category: 'join',
      title: `Joined Lucky Draw (₹${fee})`,
      message: `@${user.username} joined ${openRound.title} · Slot #${slotNumber}/${maxPlayers}`,
      actorUsername: user.username,
      actorUserId: user.id,
      amountCoins: fee,
      referenceId: openRound.id,
      targetSubView: 'lucky-draw',
    });

    saveStore(store);

    const isMain = getUserAdminRole(store, user) === 'main';
    res.json({
      slotNumber,
      luckyDraw: buildLuckyDrawStateResponse(store, user, isMain),
      user: sanitizeUser(user, store),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      sealedVault: createUserVault(store, user),
    });
  });

  // MAIN ADMIN ONLY: Select or Assign Winner for Lucky Draw Round
  app.post('/api/admin/lucky-draw/select-winner', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can select Lucky Draw winners.',
      });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const dayKey = syncLuckyDrawState(store);
    const roundId = String(req.body?.roundId || '').trim();
    const winnerUserId = String(req.body?.winnerUserId || '').trim();

    const todayRounds = (store.luckyDrawRounds || []).filter((r) => r.dayKey === dayKey);
    const round =
      (roundId ? todayRounds.find((r) => r.id === roundId) : undefined) ||
      todayRounds.find((r) => r.status === 'open') ||
      todayRounds[todayRounds.length - 1];

    if (!round) {
      res.status(404).json({ error: 'Lucky Draw round not found.' });
      return;
    }
    if (round.status === 'spinning') {
      res.status(409).json({ error: 'Wait for the current 14-second spin to finish.' });
      return;
    }

    const participant = round.participants.find((p) => p.userId === winnerUserId);
    if (!participant) {
      res.status(404).json({ error: 'Selected user is not a joined member in this draw.' });
      return;
    }

    if (round.status === 'open') {
      round.presetWinnerUserId = participant.userId;
      round.presetWinnerUsername = participant.username;
    } else {
      // Completed round: reverse prior winner's credited prize if switching winners
      if (round.prizeCredited && round.winnerUserId && round.winnerUserId !== participant.userId) {
        const prevUser = store.users.find((u) => u.id === round.winnerUserId);
        if (prevUser) {
          prevUser.winningBalance = Math.max(
            0,
            Number((prevUser.winningBalance - round.prizeCoins).toFixed(2))
          );
          prevUser.amountWon = Math.max(
            0,
            Number((prevUser.amountWon - round.prizeCoins).toFixed(2))
          );
          store.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            userId: prevUser.id,
            type: 'lucky_draw',
            title: `Lucky Draw #${round.tierIndex} Winner Changed (-₹${round.prizeCoins.toFixed(2)})`,
            amount: round.prizeCoins,
            direction: 'debit',
            status: 'Completed',
            timestamp: formatNow(),
            detail: `Replaced by Main Admin`,
          });
        }
        round.prizeCredited = false;
      }

      round.winnerUserId = participant.userId;
      round.winnerUsername = participant.username;
      round.winnerSlotNumber = participant.slotNumber;
      round.winnerRemoved = false;
      round.removedWinnerReason = undefined;
      if (!round.prizeCredited) {
        creditLuckyDrawPrize(
          store,
          round,
          participant.userId,
          `Assigned by Main Admin from ${round.title} (Withdrawable)`
        );
      }
    }

    saveStore(store);
    const refreshedAdmin = store.users.find((u) => u.id === authUser.id) || authUser;
    res.json({
      ok: true,
      luckyDraw: buildLuckyDrawStateResponse(store, refreshedAdmin, true),
      sealedVault: createUserVault(store, refreshedAdmin),
    });
  });

  // MAIN ADMIN ONLY: Remove Winner (before spin or from completed round)
  app.post('/api/admin/lucky-draw/remove-winner', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can remove Lucky Draw winners.',
      });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const dayKey = syncLuckyDrawState(store);
    const roundId = String(req.body?.roundId || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 120);

    const todayRounds = (store.luckyDrawRounds || []).filter((r) => r.dayKey === dayKey);
    const round =
      (roundId ? todayRounds.find((r) => r.id === roundId) : undefined) ||
      todayRounds.find((r) => r.status === 'open') ||
      todayRounds[todayRounds.length - 1];

    if (!round) {
      res.status(404).json({ error: 'Lucky Draw round not found.' });
      return;
    }
    if (round.status === 'spinning') {
      res.status(409).json({ error: 'Wait for the current 14-second spin to finish.' });
      return;
    }

    if (round.status === 'open') {
      round.presetWinnerUserId = undefined;
      round.presetWinnerUsername = undefined;
    } else {
      const removedId = round.winnerUserId;
      if (round.prizeCredited && removedId) {
        const winnerUser = store.users.find((u) => u.id === removedId);
        if (winnerUser) {
          winnerUser.winningBalance = Math.max(
            0,
            Number((winnerUser.winningBalance - round.prizeCoins).toFixed(2))
          );
          winnerUser.amountWon = Math.max(
            0,
            Number((winnerUser.amountWon - round.prizeCoins).toFixed(2))
          );
          store.transactions.unshift({
            id: `tx-${crypto.randomUUID().slice(0, 8)}`,
            userId: winnerUser.id,
            type: 'lucky_draw',
            title: `Lucky Draw #${round.tierIndex} Winner Removed (-₹${round.prizeCoins.toFixed(2)})`,
            amount: round.prizeCoins,
            direction: 'debit',
            status: 'Completed',
            timestamp: formatNow(),
            detail: reason || 'Winner removed by Main Admin',
          });
        }
      }
      round.winnerUserId = undefined;
      round.winnerUsername = undefined;
      round.winnerSlotNumber = undefined;
      round.prizeCredited = false;
      round.prizeCreditedAt = undefined;
      round.winnerRemoved = true;
      round.removedWinnerReason = reason || 'Winner removed by Main Admin';
    }

    saveStore(store);
    const refreshedAdmin = store.users.find((u) => u.id === authUser.id) || authUser;
    res.json({
      ok: true,
      luckyDraw: buildLuckyDrawStateResponse(store, refreshedAdmin, true),
      sealedVault: createUserVault(store, refreshedAdmin),
    });
  });

  // MAIN ADMIN ONLY: Start Live 14-Second Top-to-Bottom Lucky Draw Spin
  app.post('/api/admin/lucky-draw/start-spin', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can start the Live Lucky Draw.',
      });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const dayKey = syncLuckyDrawState(store);
    const roundId = String(req.body?.roundId || '').trim();
    const todayRounds = (store.luckyDrawRounds || []).filter((r) => r.dayKey === dayKey);
    const round =
      (roundId ? todayRounds.find((r) => r.id === roundId) : undefined) ||
      todayRounds.find((r) => r.status === 'open');

    if (!round || round.status !== 'open') {
      res.status(409).json({
        error: 'No open Lucky Draw round ready to spin right now.',
      });
      return;
    }

    if (round.participants.length === 0) {
      res.status(400).json({
        error: 'At least 1 player must join before starting Live Lucky Draw.',
      });
      return;
    }

    const preset = round.presetWinnerUserId
      ? round.participants.find((p) => p.userId === round.presetWinnerUserId)
      : undefined;
    const winner =
      preset || round.participants[crypto.randomInt(0, round.participants.length)];

    const nowMs = Date.now();
    round.status = 'spinning';
    round.spinStartedAtMs = nowMs;
    round.spinEndsAtMs = nowMs + LUCKY_DRAW_SPIN_DURATION_MS;
    round.spinTargetUserId = winner.userId;
    round.spinTargetUsername = winner.username;
    round.spinTargetSlotNumber = winner.slotNumber;
    round.winnerUserId = winner.userId;
    round.winnerUsername = winner.username;
    round.winnerSlotNumber = winner.slotNumber;
    round.prizeCredited = false;
    round.winnerRemoved = false;
    round.removedWinnerReason = undefined;

    saveStore(store);
    res.json({
      ok: true,
      luckyDraw: buildLuckyDrawStateResponse(store, authUser, true),
    });
  });

  // MAIN ADMIN ONLY (sagartmagar05@gmail.com): Referral Tracking Report by Account
  app.get('/api/admin/referrals', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can view referral analytics and referred users.',
      });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }
    res.json({ referralReport: buildMainAdminReferralReport(store) });
  });

  // MAIN ADMIN ONLY (sagartmagar05@gmail.com): List, Add, or Remove Third Admin (Sub-Admin) by Gmail
  app.get('/api/admin/sub-admins', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({ error: 'Only Main Admin (sagartmagar05@gmail.com) can manage Third Admins.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }
    const subAdmins = store.subAdmins.map((sa) => {
      const matchedUser = store.users.find(
        (u) => normalizeEmailForAdminCheck(u.email) === sa.normalizedEmail
      );
      return {
        ...sa,
        registered: Boolean(matchedUser),
        username: matchedUser?.username,
      };
    });
    res.json({ subAdmins });
  });

  app.post('/api/admin/sub-admins', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({ error: 'Only Main Admin (sagartmagar05@gmail.com) can add Third Admins.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawNote = String(req.body?.note || '').trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid Gmail address (e.g. helper@gmail.com).' });
      return;
    }
    const norm = normalizeEmailForAdminCheck(rawEmail);
    if (norm === normalizeEmailForAdminCheck(ADMIN_EMAIL)) {
      res.status(400).json({ error: `${ADMIN_EMAIL} is already the Main Owner Admin.` });
      return;
    }
    if (store.subAdmins.some((s) => s.normalizedEmail === norm)) {
      res.status(409).json({ error: 'This Gmail is already assigned as a Third Admin.' });
      return;
    }

    const entry: SubAdminRecord = {
      email: rawEmail,
      normalizedEmail: norm,
      addedBy: authUser.email,
      addedAt: formatNow(),
      note: rawNote || 'Top-Up & Room ID/PW Only',
    };
    store.subAdmins.unshift(entry);
    saveStore(store);

    const subAdmins = store.subAdmins.map((sa) => {
      const matchedUser = store.users.find(
        (u) => normalizeEmailForAdminCheck(u.email) === sa.normalizedEmail
      );
      return {
        ...sa,
        registered: Boolean(matchedUser),
        username: matchedUser?.username,
      };
    });
    res.status(201).json({
      subAdmins,
      sealedVault: createUserVault(store, authUser),
    });
  });

  const handleRevokeSubAdmin = (
    req: express.Request,
    res: express.Response,
    rawEmailInput: string,
    rawReasonInput: string
  ) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({ error: 'Only Main Admin (sagartmagar05@gmail.com) can remove Third Admins.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const cleanEmail = rawEmailInput.trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ error: 'Enter a valid Third Admin Gmail to remove.' });
      return;
    }
    const targetNorm = normalizeEmailForAdminCheck(cleanEmail);
    if (targetNorm === normalizeEmailForAdminCheck(ADMIN_EMAIL)) {
      res.status(403).json({ error: `Main Owner Admin (${ADMIN_EMAIL}) cannot be removed.` });
      return;
    }

    const removedTarget = store.subAdmins.find((s) => s.normalizedEmail === targetNorm);
    if (!removedTarget) {
      res.status(404).json({ error: `${cleanEmail} is not currently an active Third Admin.` });
      return;
    }

    store.subAdmins = store.subAdmins.filter((s) => s.normalizedEmail !== targetNorm);
    const cleanReason = rawReasonInput.trim().slice(0, 100);
    if (!Array.isArray(store.revokedSubAdmins)) {
      store.revokedSubAdmins = [];
    }
    store.revokedSubAdmins.unshift({
      email: removedTarget.email,
      normalizedEmail: targetNorm,
      removedBy: authUser.email,
      removedAt: formatNow(),
      reason: cleanReason || 'Removed by Main Admin',
    });
    store.revokedSubAdmins = store.revokedSubAdmins.slice(0, 30);
    saveStore(store);

    const subAdmins = store.subAdmins.map((sa) => {
      const matchedUser = store.users.find(
        (u) => normalizeEmailForAdminCheck(u.email) === sa.normalizedEmail
      );
      return {
        ...sa,
        registered: Boolean(matchedUser),
        username: matchedUser?.username,
      };
    });
    const revokedSubAdmins = store.revokedSubAdmins.map((ra) => {
      const matchedUser = store.users.find(
        (u) => normalizeEmailForAdminCheck(u.email) === ra.normalizedEmail
      );
      return {
        ...ra,
        username: matchedUser?.username,
      };
    });
    res.json({
      ok: true,
      removedEmail: removedTarget.email,
      subAdmins,
      revokedSubAdmins,
      sealedVault: createUserVault(store, authUser),
    });
  };

  app.post('/api/admin/sub-admins/remove', authenticate, (req, res) => {
    const email = String(req.body?.email || '');
    const reason = String(req.body?.reason || '');
    handleRevokeSubAdmin(req, res, email, reason);
  });

  app.delete('/api/admin/sub-admins/:email', authenticate, (req, res) => {
    const email = decodeURIComponent(String(req.params.email || ''));
    const reason = String(req.body?.reason || req.query?.reason || '');
    handleRevokeSubAdmin(req, res, email, reason);
  });

  // ADMIN & SUB-ADMIN: Direct Deposit Coin Top-Up to a Registered Player (Deposit Balance ONLY)
  app.post('/api/admin/topup/credit', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const cleanId = String(req.body?.identifier || '').trim().toLowerCase();
    const amt = Number(req.body?.amount);
    const cleanNote = String(req.body?.note || '').trim().slice(0, 100);

    if (!cleanId || !Number.isFinite(amt) || amt < 1 || amt > 10000) {
      res.status(400).json({
        error: 'Enter player Email/Username/Mobile and valid Top-Up Coins (1–10,000).',
      });
      return;
    }

    const mobileDigits = cleanId.replace(/\D/g, '');
    const targetUser = store.users.find(
      (u) =>
        normalizeEmailForAdminCheck(u.email) === normalizeEmailForAdminCheck(cleanId) ||
        u.username.toLowerCase() === cleanId ||
        (mobileDigits.length >= 7 && u.mobile === mobileDigits)
    );
    if (!targetUser) {
      res.status(404).json({ error: 'Player account not found with that Email, Username, or Mobile.' });
      return;
    }

    const roundedAmt = Number(amt.toFixed(2));
    targetUser.depositBalance = Number((targetUser.depositBalance + roundedAmt).toFixed(2));
    const roleTag = role === 'main' ? 'Main Admin' : `Third Admin (${authUser.email})`;

    store.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: targetUser.id,
      type: 'topup',
      title: `Top-Up Coins Credited (+₹${roundedAmt.toFixed(2)})`,
      amount: roundedAmt,
      direction: 'credit',
      status: 'Completed',
      timestamp: formatNow(),
      detail: cleanNote ? `${cleanNote} · By ${roleTag}` : `Top-Up by ${roleTag}`,
    });
    saveStore(store);

    const refreshedActor = store.users.find((u) => u.id === authUser.id) || authUser;
    res.json({
      ok: true,
      targetUser: {
        id: targetUser.id,
        username: targetUser.username,
        email: targetUser.email,
        depositBalance: targetUser.depositBalance,
      },
      sealedVault: createUserVault(store, refreshedActor),
    });
  });

  // ADMIN & SUB-ADMIN: Mark Diamond Top-Up Order as Delivered
  app.post('/api/admin/orders/:id/fulfill', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Top-up order not found.' });
      return;
    }
    order.fulfillmentStatus = 'Delivered';
    order.fulfilledBy = authUser.email;
    order.fulfilledAt = formatNow();
    saveStore(store);

    res.json({ ok: true, order });
  });

  // MAIN ADMIN ONLY (sagartmagar05@gmail.com + password-verified unlock token): Save Customer Support WhatsApp Number or Link
  app.post('/api/admin/support', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({ error: 'Only Main Admin (sagartmagar05@gmail.com) can update Customer Support settings.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const rawWhatsapp = String(req.body?.whatsappInput ?? req.body?.whatsapp ?? '').trim();
    if (!rawWhatsapp) {
      delete store.supportWhatsapp;
      saveStore(store);
      res.json({ supportConfig: resolveSupportConfig(store) });
      return;
    }

    const normalized = normalizeWhatsAppSupportInput(rawWhatsapp);
    if (!normalized.url) {
      res.status(400).json({
        error: 'Enter a valid 10-digit WhatsApp number (e.g. 98XXXXXXXX) or https://wa.me/... / https://chat.whatsapp.com/... link.',
      });
      return;
    }

    store.supportWhatsapp = normalized.url;
    saveStore(store);
    res.json({
      supportConfig: resolveSupportConfig(store),
      sealedVault: createUserVault(store, authUser),
    });
  });

  // ADMIN & SUB-ADMIN: Publish/Update Room ID & Password
  app.post('/api/admin/matches/room', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const { matchId, roomId, roomPassword, roomType, note } = req.body ?? {};
    const cleanMatchId = String(matchId || '').trim();
    const cleanRoomId = String(roomId || '').trim();
    const cleanRoomPw = String(roomPassword || '').trim();
    const cleanType = String(roomType || 'Battle Royale').trim().slice(0, 40);
    const cleanNote = String(note || '').trim().slice(0, 120);

    if (!cleanMatchId || !cleanRoomId || !cleanRoomPw) {
      res.status(400).json({
        error: 'Select a match and enter both Room ID and Room Password.',
      });
      return;
    }

    const roomRecord: MatchRoomRecord = {
      matchId: cleanMatchId,
      roomId: cleanRoomId,
      roomPassword: cleanRoomPw,
      roomType: cleanType,
      note: cleanNote || undefined,
      updatedBy: authUser.email,
      updatedAt: formatNow(),
    };
    store.matchRooms[cleanMatchId] = roomRecord;
    saveStore(store);

    res.json({
      room: roomRecord,
      adminRooms: store.matchRooms,
    });
  });

  // ADMIN & SUB-ADMIN: Clear a published Room ID & Password
  app.delete('/api/admin/matches/room/:matchId', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const cleanMatchId = String(req.params.matchId || '').trim();
    delete store.matchRooms[cleanMatchId];
    saveStore(store);

    res.json({ adminRooms: store.matchRooms });
  });

  // MAIN ADMIN ONLY: Mark Player Eliminated -> remove from 1..48 border, auto-credit per-kill balance to killer, broadcast voice/sound alert
  app.post('/api/admin/matches/eliminate', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can eliminate players and credit live kill rewards.',
      });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const matchId = String(req.body?.matchId || '').trim();
    const eliminatedUserId = String(req.body?.eliminatedUserId || '').trim();
    const killerUserId = String(req.body?.killerUserId || '').trim();
    const killsInput = Math.floor(Number(req.body?.killsDelta || 1));

    if (!matchId || !eliminatedUserId) {
      res.status(400).json({ error: 'Select both the Match and Eliminated Player.' });
      return;
    }

    const authoritativeMatch = INITIAL_MATCHES.find((m) => m.id === matchId);
    const matchTitle = authoritativeMatch?.title || `Match #${matchId}`;
    const perKillRate = authoritativeMatch?.perKill ?? 10;

    const rosterEntry = store.matchRosters.find(
      (r) => r.matchId === matchId && r.userId === eliminatedUserId
    );
    const eliminatedUser = store.users.find((u) => u.id === eliminatedUserId);
    if (!rosterEntry && !(eliminatedUser && eliminatedUser.joinedMatchIds.includes(matchId))) {
      res.status(404).json({ error: 'Selected player is not active in this match border.' });
      return;
    }

    const eliminatedUsername = rosterEntry?.username || eliminatedUser?.username || 'Player';
    const eliminatedIgn = rosterEntry?.playerIgn || eliminatedUser?.ign || eliminatedUsername;

    // 1. Remove eliminated player from 1..48 match roster border and renumber slots
    store.matchRosters = store.matchRosters.filter(
      (r) => !(r.matchId === matchId && r.userId === eliminatedUserId)
    );
    const remaining = store.matchRosters
      .filter((r) => r.matchId === matchId)
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs);
    remaining.forEach((entry, idx) => {
      entry.slotNumber = idx + 1;
    });

    // 2. Remove match from player's active joined list and mark outcome as eliminated/loss
    if (eliminatedUser) {
      eliminatedUser.joinedMatchIds = eliminatedUser.joinedMatchIds.filter((id) => id !== matchId);
      if (eliminatedUser.joinedMatchDetails) {
        delete eliminatedUser.joinedMatchDetails[matchId];
      }
      if (!eliminatedUser.matchOutcomes) eliminatedUser.matchOutcomes = {};
      eliminatedUser.matchOutcomes[matchId] = 'loss';
    }

    // 3. Stop their active screen stream if streaming
    tournamentScreenFeeds.delete(`${matchId}:${eliminatedUserId}`);

    // 4. Optional killer credit: auto-credit kills * perKillRate to killer's withdrawable winningBalance
    let killerUsername: string | undefined;
    let killerIgn: string | undefined;
    let killsAwarded = 0;
    let coinsAwarded = 0;

    if (killerUserId && killerUserId !== eliminatedUserId) {
      const killerUser = store.users.find((u) => u.id === killerUserId);
      const killerRoster = store.matchRosters.find(
        (r) => r.matchId === matchId && r.userId === killerUserId
      );
      if (killerUser) {
        killsAwarded = Math.max(1, Math.min(48, Number.isFinite(killsInput) ? killsInput : 1));
        coinsAwarded = Number((killsAwarded * perKillRate).toFixed(2));
        killerUsername = killerUser.username;
        killerIgn = killerRoster?.playerIgn || killerUser.ign || killerUser.username;

        killerUser.totalKilled = (killerUser.totalKilled || 0) + killsAwarded;
        killerUser.winningBalance = Number((killerUser.winningBalance + coinsAwarded).toFixed(2));
        killerUser.amountWon = Number((killerUser.amountWon + coinsAwarded).toFixed(2));

        store.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId: killerUser.id,
          type: 'winning',
          title: `Live Kill Reward (+₹${coinsAwarded.toFixed(2)})`,
          amount: coinsAwarded,
          direction: 'credit',
          status: 'Completed',
          timestamp: formatNow(),
          detail: `${killsAwarded} Kill(s) × ₹${perKillRate}/kill · Eliminated ${eliminatedIgn} (@${eliminatedUsername}) in ${matchTitle}`,
        });

        pushMainAdminNotification(store, {
          category: 'win',
          title: `Kill Reward Credited (₹${coinsAwarded.toFixed(0)})`,
          message: `@${killerUser.username} earned ₹${coinsAwarded.toFixed(2)} (${killsAwarded} kills) by eliminating @${eliminatedUsername} in ${matchTitle}.`,
          actorUsername: killerUser.username,
          actorUserId: killerUser.id,
          amountCoins: coinsAwarded,
          referenceId: matchId,
          targetSubView: 'overview',
        });
      }
    }

    const eventMessage = killerUsername
      ? `${eliminatedIgn} (@${eliminatedUsername}) ${matchTitle} बाट बाहिर भएका छन्! Killer @${killerUsername} को खातामा +₹${coinsAwarded.toFixed(0)} (${killsAwarded} Kill) स्वतः थपियो।`
      : `${eliminatedIgn} (@${eliminatedUsername}) ${matchTitle} बाट एलिमिनेट भई टूर्नामेन्टबाट बाहिरिएका छन्!`;

    const eventRecord: TournamentLiveEventRecord = {
      id: `tourn-ev-${crypto.randomUUID().slice(0, 8)}`,
      type: 'elimination',
      matchId,
      matchTitle,
      eliminatedUserId,
      eliminatedName: eliminatedIgn || eliminatedUsername,
      eliminatedSlotNumber: rosterEntry?.slotNumber,
      killerUserId: killerUsername ? killerUserId : undefined,
      killerName: killerIgn || killerUsername,
      killsDelta: killsAwarded,
      perKillRate,
      creditedCoins: coinsAwarded,
      message: eventMessage,
      timestamp: formatNow(),
      createdAtMs: Date.now(),
    };

    if (!Array.isArray(store.tournamentLiveEvents)) {
      store.tournamentLiveEvents = [];
    }
    store.tournamentLiveEvents.unshift(eventRecord);
    if (store.tournamentLiveEvents.length > 50) {
      store.tournamentLiveEvents = store.tournamentLiveEvents.slice(0, 50);
    }

    saveStore(store);

    const groupedRosters = groupMatchRosters(store.matchRosters);
    const activeScreens = getActiveTournamentScreenFeeds();

    broadcastTournamentPayload({
      type: 'tournament:event',
      payload: {
        event: eventRecord,
        matchRosters: groupedRosters,
        screens: activeScreens,
        eliminatedUserId,
        killerUserId: killerUsername ? killerUserId : undefined,
      },
    });

    const refreshedAdmin = store.users.find((u) => u.id === authUser.id) || authUser;
    res.json({
      ok: true,
      event: eventRecord,
      matchRosters: groupedRosters,
      screens: activeScreens,
      events: store.tournamentLiveEvents.slice(0, 30),
      sealedVault: createUserVault(store, refreshedAdmin),
    });
  });

  // MAIN ADMIN ONLY (sagartmagar05@gmail.com + password-verified unlock token): Verify/Set BD Server Player FreeFire UID, Avatar & Banner
  app.post('/api/admin/freefire/verify-uid', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({ error: 'Only Main Admin (sagartmagar05@gmail.com) can verify FreeFire UIDs.' });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const { uid, ign, level, likes, region, avatarUrl, bannerUrl } = req.body ?? {};
    const cleanUid = String(uid || '').replace(/\D/g, '');
    const cleanIgn = String(ign || '').trim();
    const numLevel = Math.floor(Number(level));
    const numLikes = Math.max(0, Math.floor(Number(likes) || 0));
    const reqRegion = String(region || 'BD').trim().toUpperCase();

    if (reqRegion !== 'BD' && reqRegion !== 'BANGLADESH') {
      res.status(403).json({ error: 'Only BD (Bangladesh) Server UIDs are permitted.' });
      return;
    }

    if (cleanUid.length < 5 || !cleanIgn || Number.isNaN(numLevel) || numLevel < 1 || numLevel > 120) {
      res.status(400).json({
        error: 'Enter valid FreeFire UID (5+ digits), IGN, and Level (1–120).',
      });
      return;
    }

    const cleanAvatar = isValidImageDataUrl(avatarUrl) ? avatarUrl : undefined;
    const cleanBanner = isValidImageDataUrl(bannerUrl) ? bannerUrl : undefined;
    store.freefireProfiles[cleanUid] = {
      uid: cleanUid,
      ign: cleanIgn,
      level: numLevel,
      likes: numLikes,
      region: 'BD',
      avatarUrl: cleanAvatar ?? store.freefireProfiles[cleanUid]?.avatarUrl,
      bannerUrl: cleanBanner ?? store.freefireProfiles[cleanUid]?.bannerUrl,
      updatedAt: formatNow(),
    };
    store.pendingUidLookups = store.pendingUidLookups.filter((p) => p.uid !== cleanUid);

    for (const u of store.users) {
      if (u.uid === cleanUid) {
        u.ign = cleanIgn;
        u.ffLevel = numLevel;
        u.ffLikes = numLikes;
        u.ffRegion = 'BD';
        if (cleanAvatar) u.ffAvatarUrl = cleanAvatar;
        if (cleanBanner) u.ffBannerUrl = cleanBanner;
      }
    }

    saveStore(store);
    res.json({
      profile: store.freefireProfiles[cleanUid],
      verifiedProfiles: Object.values(store.freefireProfiles),
      pendingUidLookups: store.pendingUidLookups,
    });
  });

  // ADMIN & SUB-ADMIN: Approve (Success) or Reject (Sub-Admin strictly restricted to Payment Deposit Top-Up proofs ONLY)
  app.post('/api/admin/proofs/:id/decision', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    const role = getUserAdminRole(store, authUser);
    if (role === 'none') {
      res.status(403).json({ error: 'Admin access restricted.' });
      return;
    }

    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({
        error: 'Admin password verification expired or missing. Please unlock with your password.',
        requiresUnlock: true,
      });
      return;
    }

    const { decision, adminNote, overrideAmount, killsCount } = req.body ?? {};
    if (decision !== 'Success' && decision !== 'Rejected') {
      res.status(400).json({ error: 'Decision must be Success or Rejected' });
      return;
    }

    const proof = store.proofs.find((p) => p.id === req.params.id);
    if (!proof) {
      res.status(404).json({ error: 'Proof submission not found' });
      return;
    }
    if (role === 'sub' && proof.category !== 'Payment Deposit') {
      res.status(403).json({
        error: 'Third Admin can only approve/reject QR Top-Up (Payment Deposit) proofs. Match Winning payouts are restricted to Main Admin.',
      });
      return;
    }
    if (proof.status !== 'Pending Review') {
      res.status(409).json({ error: `Proof already marked as ${proof.status}` });
      return;
    }

    const customAmt = Number(overrideAmount);
    if (!Number.isNaN(customAmt) && customAmt > 0) {
      proof.amountValue = customAmt;
      proof.amountLabel = `₹${customAmt.toFixed(2)}`;
    }

    const parsedKills = Math.max(0, Math.floor(Number(killsCount) || 0));

    proof.status = decision;
    proof.adminNote =
      String(adminNote || '').trim() ||
      (decision === 'Success'
        ? role === 'sub'
          ? `Top-Up verified by Third Admin (${authUser.username})`
          : 'Verified by admin'
        : 'Payment screenshot not valid');
    proof.reviewedAt = formatNow();

    const targetUser = store.users.find((u) => u.id === proof.userId);
    if (targetUser && decision === 'Success') {
      const credit = proof.amountValue > 0 ? proof.amountValue : 110;
      if (proof.category === 'Payment Deposit') {
        targetUser.depositBalance = Number((targetUser.depositBalance + credit).toFixed(2));
        store.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId: targetUser.id,
          type: 'deposit',
          title: `QR Deposit Success (${proof.referenceId})`,
          amount: credit,
          direction: 'credit',
          status: 'Completed',
          timestamp: formatNow(),
          detail: proof.adminNote || 'Screenshot verified',
        });
      } else {
        targetUser.winningBalance = Number((targetUser.winningBalance + credit).toFixed(2));
        targetUser.amountWon = Number((targetUser.amountWon + credit).toFixed(2));
        if (parsedKills > 0) {
          targetUser.totalKilled = (targetUser.totalKilled || 0) + parsedKills;
        }
        store.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId: targetUser.id,
          type: 'winning',
          title: `Match Win Success (${proof.referenceId})`,
          amount: credit,
          direction: 'credit',
          status: 'Completed',
          timestamp: formatNow(),
          detail:
            parsedKills > 0
              ? `${parsedKills} Kill(s) verified · ${proof.adminNote || 'Victory screenshot verified'}`
              : proof.adminNote || 'Victory screenshot verified',
        });
        pushMainAdminNotification(store, {
          category: 'win',
          title: `Match Win Credited (₹${credit.toFixed(0)})`,
          message: `@${targetUser.username} won ₹${credit.toFixed(2)} (${proof.referenceId})`,
          actorUsername: targetUser.username,
          actorUserId: targetUser.id,
          amountCoins: credit,
          referenceId: proof.id,
          targetSubView: 'proofs',
        });
      }
    } else if (targetUser && decision === 'Rejected') {
      if (
        proof.category === 'Match Winning' &&
        proof.matchId &&
        targetUser.matchOutcomes?.[proof.matchId] === 'win_submitted'
      ) {
        targetUser.matchOutcomes[proof.matchId] = 'active';
      }
      store.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        userId: targetUser.id,
        type: proof.category === 'Payment Deposit' ? 'deposit' : 'winning',
        title: `${proof.category} Rejected (${proof.referenceId})`,
        amount: proof.amountValue,
        direction: 'debit',
        status: 'Rejected',
        timestamp: formatNow(),
        detail: proof.adminNote || 'Screenshot rejected',
      });
    }

    saveStore(store);

    const refreshedAdmin = store.users.find((u) => u.id === authUser.id) || authUser;
    const filteredProofs =
      role === 'main'
        ? store.proofs
        : store.proofs.filter((p) => p.category === 'Payment Deposit');
    res.json({
      proof,
      proofs: filteredProofs,
      updatedAdminUser: sanitizeUser(refreshedAdmin, store),
      adminTransactions: store.transactions.filter((t) => t.userId === authUser.id),
      sealedVault: createUserVault(store, refreshedAdmin),
    });
  });

  // PUBLIC: List Available Official Android APK / App Releases
  app.get('/api/downloads', (_req, res) => {
    const store = loadStore();
    res.json(buildPublicDownloadsList(store));
  });

  // PUBLIC: Primary APK Download Endpoint (streams Main Admin uploaded .apk or redirects to HTTPS APK link)
  const servePrimaryApk = (_req: express.Request, res: express.Response) => {
    const store = loadStore();
    const customFiles = Array.isArray(store.downloadFiles) ? store.downloadFiles : [];
    const primaryCustom =
      customFiles.find((f) => f.isPrimaryApp) ||
      customFiles.find((f) => f.kind === 'apk') ||
      customFiles[0];

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    if (primaryCustom) {
      if (primaryCustom.externalUrl) {
        const safeUrl = validateExternalDownloadUrl(primaryCustom.externalUrl);
        if (safeUrl) {
          res.redirect(302, safeUrl);
          return;
        }
      }
      if (primaryCustom.storedDiskName) {
        const safeDisk = path.basename(primaryCustom.storedDiskName);
        const targetPath = path.join(DOWNLOADS_DIR, safeDisk);
        if (fs.existsSync(targetPath)) {
          res.download(targetPath, sanitizeDownloadFilename(primaryCustom.fileName));
          return;
        }
      }
    }

    res.status(404).json({
      apkAvailable: false,
      error:
        'Official Android APK has not been uploaded by Main Admin yet. Install directly via Mobile Browser (Chrome/Safari)!',
    });
  };

  app.get('/api/download/primary', servePrimaryApk);
  app.get('/api/download/apk', servePrimaryApk);

  // PUBLIC: Download Specific Uploaded APK / App Release as Attachment
  app.get('/api/downloads/:id/file', (req, res) => {
    const fileId = String(req.params.id || '').trim();

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    const store = loadStore();
    const record = (store.downloadFiles || []).find((f) => f.id === fileId);
    if (!record) {
      res.status(404).json({ error: 'Requested APK package not found.' });
      return;
    }

    if (record.externalUrl) {
      const safeUrl = validateExternalDownloadUrl(record.externalUrl);
      if (!safeUrl) {
        res.status(400).json({ error: 'Invalid external APK download URL.' });
        return;
      }
      res.redirect(302, safeUrl);
      return;
    }

    if (!record.storedDiskName) {
      res.status(404).json({ error: 'APK payload not found on server.' });
      return;
    }

    const safeDisk = path.basename(record.storedDiskName);
    const fullPath = path.join(DOWNLOADS_DIR, safeDisk);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'APK file missing from storage.' });
      return;
    }
    res.download(fullPath, sanitizeDownloadFilename(record.fileName));
  });

  // MAIN ADMIN ONLY: Upload APK / File or Add External HTTPS Download Link
  app.post(
    '/api/admin/downloads',
    express.json({ limit: '50mb' }),
    authenticate,
    (req, res) => {
      const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
      const store = loadStore();
      if (getUserAdminRole(store, authUser) !== 'main') {
        res.status(403).json({
          error: 'Only Main Admin (sagartmagar05@gmail.com) can upload or manage downloadable files.',
        });
        return;
      }
      const unlockHeader = req.headers['x-admin-unlock'];
      const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
      if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
        res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
        return;
      }

      const rawTitle = String(req.body?.title || '').trim().slice(0, 80);
      const rawDescription = String(req.body?.description || '').trim().slice(0, 180);
      const isPrimaryApp = Boolean(req.body?.isPrimaryApp);
      const rawExternalUrl = String(req.body?.externalUrl || '').trim();
      const rawFileName = String(req.body?.fileName || '').trim();
      const rawMimeType = String(req.body?.mimeType || 'application/octet-stream')
        .trim()
        .slice(0, 120);
      const rawData = String(req.body?.dataBase64 || req.body?.dataUrl || '').trim();

      if (!Array.isArray(store.downloadFiles)) {
        store.downloadFiles = [];
      }

      const fileId = `dl-${crypto.randomUUID().slice(0, 10)}`;

      if (rawExternalUrl) {
        const safeUrl = validateExternalDownloadUrl(rawExternalUrl);
        if (!safeUrl) {
          res.status(400).json({
            error: 'External download link must start with https:// (valid secure URL).',
          });
          return;
        }
        const derivedName = sanitizeDownloadFilename(
          rawFileName || safeUrl.split('/').pop() || 'NP-Gaming-App.apk'
        );
        const isApk = derivedName.toLowerCase().endsWith('.apk');
        if (isPrimaryApp) {
          store.downloadFiles.forEach((f) => {
            f.isPrimaryApp = false;
          });
        }
        const record: DownloadableFileRecord = {
          id: fileId,
          title: rawTitle || derivedName,
          fileName: derivedName,
          description:
            rawDescription ||
            (isApk ? 'Official Android APK installer package' : 'Direct HTTPS file download'),
          sizeBytes: 0,
          sizeLabel: isApk ? 'Direct APK Link' : 'HTTPS Link',
          mimeType: isApk ? 'application/vnd.android.package-archive' : rawMimeType,
          kind: isApk ? 'apk' : isPrimaryApp ? 'app' : 'file',
          isPrimaryApp,
          externalUrl: safeUrl,
          uploadedBy: authUser.email,
          createdAt: formatNow(),
        };
        store.downloadFiles.unshift(record);
        saveStore(store);

        const origin = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
        res.status(201).json({
          ok: true,
          ...buildPublicDownloadsList(store, origin),
        });
        return;
      }

      if (!rawFileName || !rawData) {
        res.status(400).json({
          error: 'Select a file to upload (.apk, .zip, .pdf, image, document) or enter an https:// download link.',
        });
        return;
      }

      const commaIdx = rawData.indexOf(',');
      const b64Payload = commaIdx >= 0 ? rawData.slice(commaIdx + 1).trim() : rawData;
      const fileBuffer = Buffer.from(b64Payload, 'base64');
      const MAX_BYTES = 34 * 1024 * 1024; // 34 MB limit
      if (!fileBuffer.length || fileBuffer.length > MAX_BYTES) {
        res.status(400).json({
          error: 'File must be between 1 byte and 34 MB. Use an HTTPS link for larger builds.',
        });
        return;
      }

      const safeFileName = sanitizeDownloadFilename(rawFileName);
      const isApk = safeFileName.toLowerCase().endsWith('.apk');
      if (!fs.existsSync(DOWNLOADS_DIR)) {
        fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
      }
      const storedDiskName = `${fileId}_${safeFileName}`;
      fs.writeFileSync(path.join(DOWNLOADS_DIR, storedDiskName), fileBuffer);

      if (isPrimaryApp) {
        store.downloadFiles.forEach((f) => {
          f.isPrimaryApp = false;
        });
      }

      const record: DownloadableFileRecord = {
        id: fileId,
        title: rawTitle || safeFileName,
        fileName: safeFileName,
        description:
          rawDescription ||
          (isApk ? 'Official Android APK installer package' : 'Downloadable tournament file'),
        sizeBytes: fileBuffer.length,
        sizeLabel: formatByteSize(fileBuffer.length),
        mimeType: isApk
          ? 'application/vnd.android.package-archive'
          : rawMimeType || 'application/octet-stream',
        kind: isApk ? 'apk' : isPrimaryApp ? 'app' : 'file',
        isPrimaryApp,
        storedDiskName,
        uploadedBy: authUser.email,
        createdAt: formatNow(),
      };
      store.downloadFiles.unshift(record);
      saveStore(store);

      const origin = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
      res.status(201).json({
        ok: true,
        ...buildPublicDownloadsList(store, origin),
      });
    }
  );

  // MAIN ADMIN ONLY: Delete an Uploaded Downloadable File
  app.delete('/api/admin/downloads/:id', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can delete downloadable files.',
      });
      return;
    }
    const unlockHeader = req.headers['x-admin-unlock'];
    const unlockToken = typeof unlockHeader === 'string' ? unlockHeader : undefined;
    if (!verifyAdminUnlockToken(unlockToken, authUser.id)) {
      res.status(403).json({ error: 'Admin unlock required.', requiresUnlock: true });
      return;
    }

    const targetId = String(req.params.id || '').trim();
    const list = Array.isArray(store.downloadFiles) ? store.downloadFiles : [];
    const target = list.find((f) => f.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Downloadable file not found.' });
      return;
    }

    if (target.storedDiskName) {
      const safeDisk = path.basename(target.storedDiskName);
      const targetPath = path.join(DOWNLOADS_DIR, safeDisk);
      try {
        if (fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
        }
      } catch {
        // Ignore cleanup failure
      }
    }

    store.downloadFiles = list.filter((f) => f.id !== targetId);
    saveStore(store);

    const origin = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
    res.json({
      ok: true,
      ...buildPublicDownloadsList(store, origin),
    });
  });

  // TAP-TAP LIKE 1v1 DUEL (30 Coins Entry · 2 Players · 20s Battle · Winner Auto-Credited 60 Coins)
  const tapTapClients = new Set<{ ws: WebSocket; userId: string }>();

  const broadcastTapTapState = (store?: DbStore) => {
    const activeStore = store || loadStore();
    syncTapTapState(activeStore);
    for (const client of tapTapClients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(
            JSON.stringify({
              type: 'taptap:state',
              payload: buildTapTapStateResponse(activeStore, client.userId),
            })
          );
        } catch {
          // Ignore send errors on closing sockets
        }
      }
    }
  };

  const scheduleTapTapGateTimeout = () => {
    setTimeout(() => {
      broadcastTapTapState();
    }, TAPTAP_START_GATE_TIMEOUT_MS + 250);
  };

  const scheduleTapTapBattleEnd = () => {
    setTimeout(() => {
      broadcastTapTapState();
    }, TAPTAP_DURATION_MS + 250);
  };

  app.get('/api/taptap', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    res.json(buildTapTapStateResponse(store, authUser.id));
  });

  app.post('/api/taptap/join', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    syncTapTapState(store);

    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const activeUserMatch = (store.tapTapMatches || []).find(
      (m) => m.status !== 'completed' && m.players.some((p) => p.userId === user.id)
    );
    if (activeUserMatch) {
      res.status(409).json({
        error: 'You are already in an active Tap-Tap Like match!',
      });
      return;
    }

    const requestedEntry =
      req.body?.entryCoins !== undefined ? Number(req.body.entryCoins) : 30;
    const tier = TAPTAP_TIERS.find((t) => t.entryCoins === requestedEntry);
    if (!tier) {
      res.status(400).json({
        error: 'Invalid Tap-Tap entry amount. Choose 30, 50, 70, or 100 Coins.',
      });
      return;
    }

    let openMatch = (store.tapTapMatches || []).find(
      (m) => m.entryCoins === tier.entryCoins && m.status === 'waiting' && m.players.length < 2
    );
    if (!openMatch) {
      openMatch = createTapTapLobbyMatch(tier.entryCoins);
      store.tapTapMatches!.unshift(openMatch);
    }

    openMatch.dateKey = getNepalNow().formattedDate;
    openMatch.tierIndex = tier.tierIndex;
    openMatch.entryCoins = tier.entryCoins;
    openMatch.prizeCoins = tier.prizeCoins;
    openMatch.durationSec = 60;

    const fee = openMatch.entryCoins;
    const total = user.depositBalance + user.winningBalance + user.earnedCoins;
    if (total < fee) {
      res.status(400).json({
        error: `Insufficient balance (${fee} Coins required for ₹${fee} → ₹${tier.prizeCoins} Tap-Tap Duel). Deposit via QR first.`,
      });
      return;
    }

    let remaining = fee;
    const fromEarned = Math.min(user.earnedCoins, remaining);
    user.earnedCoins = Number((user.earnedCoins - fromEarned).toFixed(2));
    remaining -= fromEarned;

    const fromDeposit = Math.min(user.depositBalance, remaining);
    user.depositBalance = Number((user.depositBalance - fromDeposit).toFixed(2));
    remaining -= fromDeposit;

    const fromWin = Math.min(user.winningBalance, remaining);
    user.winningBalance = Number((user.winningBalance - fromWin).toFixed(2));

    const slotNumber = (openMatch.players.length + 1) as 1 | 2;
    const joinedAt = formatNow();
    openMatch.players.push({
      slotNumber,
      userId: user.id,
      username: user.username,
      uid: user.uid || undefined,
      ign: user.ign || undefined,
      ready: false,
      hasStartedTapping: false,
      taps: 0,
      joinedAt,
      joinedAtMs: Date.now(),
    });

    store.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'taptap',
      title: `Joined ₹${fee} Tap-Tap Duel (Slot #${slotNumber})`,
      amount: fee,
      direction: 'debit',
      status: 'Completed',
      timestamp: joinedAt,
      detail: `Entry ${fee} Coins · 60s 1v1 Battle · Winner gets ${openMatch.prizeCoins} Coins`,
    });

    if (openMatch.players.length === 2) {
      openMatch.status = 'ready';
      store.tapTapMatches!.unshift(createTapTapLobbyMatch(tier.entryCoins));
    }

    pushMainAdminNotification(store, {
      category: 'join',
      title: `Joined ₹${fee} Tap-Tap Duel`,
      message: `@${user.username} joined ₹${fee} → ₹${tier.prizeCoins} Tap-Tap Duel (Slot #${slotNumber}/2${openMatch.status === 'ready' ? ' · 2/2 READY!' : ''})`,
      actorUsername: user.username,
      actorUserId: user.id,
      amountCoins: fee,
      referenceId: openMatch.id,
      targetSubView: 'taptap',
    });

    saveStore(store);
    broadcastTapTapState(store);

    res.json({
      tapTap: buildTapTapStateResponse(store, user.id),
      user: sanitizeUser(user, store),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      sealedVault: createUserVault(store, user),
    });
  });

  // PLAYER: Mark Ready / Unready once 2/2 joined (Main Admin can Start ONLY when BOTH players are Ready)
  app.post('/api/taptap/ready', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    syncTapTapState(store);

    const requestedMatchId = String(req.body?.matchId || '').trim();
    const match = (store.tapTapMatches || []).find(
      (m) =>
        m.status === 'ready' &&
        (!requestedMatchId || m.id === requestedMatchId) &&
        m.players.some((p) => p.userId === authUser.id)
    );
    if (!match) {
      res.status(404).json({
        error: 'Waiting for opponent to join (2/2 required) before clicking Ready.',
      });
      return;
    }

    const player = match.players.find((p) => p.userId === authUser.id);
    if (!player) {
      res.status(403).json({ error: 'Not a participant in this match.' });
      return;
    }

    player.ready = req.body?.ready !== false;
    saveStore(store);
    broadcastTapTapState(store);

    res.json({
      ok: true,
      tapTap: buildTapTapStateResponse(store, authUser.id),
    });
  });

  // MAIN ADMIN ONLY: Start a 2/2 Ready Tap-Tap 1v1 Duel (requires BOTH players Ready)
  app.post('/api/admin/taptap/start', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin (sagartmagar05@gmail.com) can start the Tap-Tap 1v1 Duel.',
      });
      return;
    }

    syncTapTapState(store);
    const requestedMatchId = String(req.body?.matchId || '').trim();
    const requestedEntry =
      req.body?.entryCoins !== undefined ? Number(req.body.entryCoins) : undefined;
    const match = requestedMatchId
      ? (store.tapTapMatches || []).find((m) => m.id === requestedMatchId)
      : requestedEntry !== undefined
      ? (store.tapTapMatches || []).find(
          (m) => m.status === 'ready' && m.entryCoins === requestedEntry
        )
      : (store.tapTapMatches || []).find((m) => m.status === 'ready');

    if (!match) {
      res.status(404).json({
        error: requestedEntry
          ? `No 2/2 ready ₹${requestedEntry} Tap-Tap match found to start.`
          : 'No 2/2 ready Tap-Tap match found to start. Wait for 2 players to join.',
      });
      return;
    }

    if (match.status !== 'ready' || match.players.length < 2) {
      res.status(400).json({
        error: 'Both 2 players must join before Main Admin can start Tap-Tap Duel.',
      });
      return;
    }

    const bothReady = match.players.every((p) => Boolean(p.ready));
    if (!bothReady) {
      res.status(400).json({
        error: 'Both players must click READY before Main Admin can start the Tap-Tap Duel!',
      });
      return;
    }

    const tier = resolveTapTapTier(match.entryCoins);
    const nowMs = Date.now();
    match.players.forEach((p) => {
      p.taps = 0;
      p.hasStartedTapping = false;
    });
    match.tierIndex = tier.tierIndex;
    match.entryCoins = tier.entryCoins;
    match.prizeCoins = tier.prizeCoins;
    match.durationSec = 60;
    match.status = 'awaiting_taps';
    match.startedByAdmin = authUser.email;
    match.tapGateEndsAtMs = nowMs + TAPTAP_START_GATE_TIMEOUT_MS;
    match.countdownEndsAtMs = undefined;
    match.battleStartsAtMs = undefined;
    match.battleEndsAtMs = undefined;

    saveStore(store);
    scheduleTapTapGateTimeout();
    broadcastTapTapState(store);

    res.json({
      ok: true,
      tapTap: buildTapTapStateResponse(store, authUser.id),
    });
  });

  // MAIN ADMIN ONLY: Cancel & Refund a Waiting/Ready/Awaiting Tap-Tap Lobby before Battle Starts
  app.post('/api/admin/taptap/cancel', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Only Main Admin can cancel a Tap-Tap lobby.',
      });
      return;
    }

    syncTapTapState(store);
    const matchId = String(req.body?.matchId || '').trim();
    const match = (store.tapTapMatches || []).find(
      (m) =>
        m.id === matchId &&
        (m.status === 'ready' || m.status === 'waiting' || m.status === 'awaiting_taps')
    );
    if (!match) {
      res.status(404).json({ error: 'Waiting or ready Tap-Tap lobby not found.' });
      return;
    }

    for (const p of match.players) {
      const u = store.users.find((cand) => cand.id === p.userId);
      if (u) {
        u.depositBalance = Number((u.depositBalance + match.entryCoins).toFixed(2));
        store.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          userId: u.id,
          type: 'taptap',
          title: `Tap-Tap Lobby Cancelled (+₹${match.entryCoins.toFixed(2)} Refund)`,
          amount: match.entryCoins,
          direction: 'credit',
          status: 'Completed',
          timestamp: formatNow(),
          detail: 'Refunded by Main Admin before battle start',
        });
      }
    }

    store.tapTapMatches = (store.tapTapMatches || []).filter((m) => m.id !== match.id);
    syncTapTapState(store);
    saveStore(store);
    broadcastTapTapState(store);

    res.json({
      ok: true,
      tapTap: buildTapTapStateResponse(store, authUser.id),
    });
  });

  app.post('/api/taptap/leave', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    syncTapTapState(store);

    const user = store.users.find((u) => u.id === authUser.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const match = (store.tapTapMatches || []).find(
      (m) => m.status === 'waiting' && m.players.some((p) => p.userId === user.id)
    );
    if (!match) {
      res.status(409).json({
        error: 'Cannot leave after an opponent has joined.',
      });
      return;
    }

    match.players = match.players.filter((p) => p.userId !== user.id);
    user.depositBalance = Number((user.depositBalance + match.entryCoins).toFixed(2));
    store.transactions.unshift({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: 'taptap',
      title: `Tap-Tap Lobby Left (+₹${match.entryCoins.toFixed(2)} Refund)`,
      amount: match.entryCoins,
      direction: 'credit',
      status: 'Completed',
      timestamp: formatNow(),
      detail: 'Refunded before 2nd player joined',
    });

    saveStore(store);
    broadcastTapTapState(store);

    res.json({
      tapTap: buildTapTapStateResponse(store, user.id),
      user: sanitizeUser(user, store),
      transactions: store.transactions.filter((t) => t.userId === user.id),
      sealedVault: createUserVault(store, user),
    });
  });

  app.post('/api/taptap/tap', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const matchId = String(req.body?.matchId || '').trim();
    const delta = Number(req.body?.delta || 0);
    const store = loadStore();

    const result = applyTapTapTapDelta(store, authUser.id, matchId, delta);
    if (!result.ok) {
      res.status(409).json({
        error: result.error,
        tapTap: buildTapTapStateResponse(store, authUser.id),
      });
      return;
    }

    if (result.startedBattleNow) {
      scheduleTapTapBattleEnd();
    }
    broadcastTapTapState(store);
    res.json({
      tapTap: buildTapTapStateResponse(store, authUser.id),
    });
  });

  const tapTapWss = new WebSocketServer({ noServer: true });
  tapTapWss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, userId: string) => {
    const entry = { ws, userId };
    tapTapClients.add(entry);

    const store = loadStore();
    try {
      ws.send(
        JSON.stringify({
          type: 'taptap:state',
          payload: buildTapTapStateResponse(store, userId),
        })
      );
    } catch {
      // ignore initial send failure
    }

    ws.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
      try {
        const text = Array.isArray(raw)
          ? Buffer.concat(raw).toString('utf-8')
          : raw instanceof ArrayBuffer
          ? Buffer.from(raw).toString('utf-8')
          : raw.toString('utf-8');
        const msg = JSON.parse(text) as {
          type?: string;
          matchId?: string;
          delta?: number;
          toUserId?: string;
          signalType?: 'offer' | 'answer' | 'ice' | 'mic-state';
          data?: unknown;
          sampleRate?: number;
          pcmB64?: string;
        };
        if (msg.type === 'taptap:tap' && msg.matchId) {
          const currentStore = loadStore();
          const res = applyTapTapTapDelta(currentStore, userId, msg.matchId, Number(msg.delta || 0));
          if (res.ok) {
            if (res.startedBattleNow) {
              scheduleTapTapBattleEnd();
            }
            broadcastTapTapState(currentStore);
          }
        } else if (msg.type === 'taptap:rtc' && msg.matchId && msg.toUserId && msg.signalType) {
          const currentStore = loadStore();
          const activeMatch = (currentStore.tapTapMatches || []).find(
            (m) =>
              m.id === msg.matchId &&
              m.status !== 'completed' &&
              m.players.some((p) => p.userId === userId) &&
              m.players.some((p) => p.userId === msg.toUserId)
          );
          if (activeMatch) {
            const forwardPayload = JSON.stringify({
              type: 'taptap:rtc',
              matchId: msg.matchId,
              fromUserId: userId,
              signalType: msg.signalType,
              data: msg.data,
            });
            for (const client of tapTapClients) {
              if (client.userId === msg.toUserId && client.ws.readyState === WebSocket.OPEN) {
                try {
                  client.ws.send(forwardPayload);
                } catch {
                  // ignore stale send
                }
              }
            }
          }
        } else if (
          msg.type === 'taptap:voice' &&
          msg.matchId &&
          msg.toUserId &&
          typeof msg.pcmB64 === 'string' &&
          msg.pcmB64.length > 0 &&
          msg.pcmB64.length <= 32768
        ) {
          const currentStore = loadStore();
          const activeMatch = (currentStore.tapTapMatches || []).find(
            (m) =>
              m.id === msg.matchId &&
              m.status !== 'completed' &&
              m.players.some((p) => p.userId === userId) &&
              m.players.some((p) => p.userId === msg.toUserId)
          );
          if (activeMatch) {
            const safeRate = Math.min(48000, Math.max(8000, Math.floor(Number(msg.sampleRate) || 16000)));
            const forwardVoice = JSON.stringify({
              type: 'taptap:voice',
              matchId: msg.matchId,
              fromUserId: userId,
              sampleRate: safeRate,
              pcmB64: msg.pcmB64,
            });
            for (const client of tapTapClients) {
              if (client.userId === msg.toUserId && client.ws.readyState === WebSocket.OPEN) {
                try {
                  client.ws.send(forwardVoice);
                } catch {
                  // ignore stale send
                }
              }
            }
          }
        } else if (msg.type === 'taptap:sync') {
          const currentStore = loadStore();
          syncTapTapState(currentStore);
          ws.send(
            JSON.stringify({
              type: 'taptap:state',
              payload: buildTapTapStateResponse(currentStore, userId),
            })
          );
        }
      } catch {
        // ignore malformed WS frames
      }
    });

    ws.on('close', () => {
      tapTapClients.delete(entry);
    });
  });

  // MAIN ADMIN ONLY (sagartmagar05@gmail.com): Fetch Owner Real-Time Notifications
  app.get('/api/admin/notifications', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Notifications are restricted strictly to Main Admin (sagartmagar05@gmail.com).',
      });
      return;
    }
    res.json(getMainAdminNotificationsPayload(store));
  });

  // MAIN ADMIN ONLY (sagartmagar05@gmail.com): Mark Notification(s) Read
  app.post('/api/admin/notifications/read', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    if (getUserAdminRole(store, authUser) !== 'main') {
      res.status(403).json({
        error: 'Notifications are restricted strictly to Main Admin (sagartmagar05@gmail.com).',
      });
      return;
    }
    const notificationId = String(req.body?.notificationId || '').trim();
    const markAll = Boolean(req.body?.all);
    if (!Array.isArray(store.adminNotifications)) {
      store.adminNotifications = [];
    }
    let changed = false;
    for (const item of store.adminNotifications) {
      if ((markAll || (notificationId && item.id === notificationId)) && !item.read) {
        item.read = true;
        changed = true;
      }
    }
    if (changed) {
      saveStore(store);
    }
    res.json({ ok: true, ...getMainAdminNotificationsPayload(store) });
  });

  const adminNotifWss = new WebSocketServer({ noServer: true });
  adminNotifWss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, userId: string) => {
    const entry = { ws, userId };
    mainAdminNotificationClients.add(entry);
    const store = loadStore();
    try {
      ws.send(
        JSON.stringify({
          type: 'admin:notifications:init',
          payload: getMainAdminNotificationsPayload(store),
        })
      );
    } catch {
      // ignore initial send errors
    }
    ws.on('close', () => {
      mainAdminNotificationClients.delete(entry);
    });
  });

  const tournamentWss = new WebSocketServer({ noServer: true });
  tournamentWss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, userId: string) => {
    const entry = { ws, userId };
    tournamentClients.add(entry);

    const store = loadStore();
    try {
      ws.send(
        JSON.stringify({
          type: 'tournament:init',
          payload: {
            screens: getActiveTournamentScreenFeeds(),
            events: (store.tournamentLiveEvents || []).slice(0, 30),
          },
        })
      );
    } catch {
      // ignore initial send error
    }

    ws.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
      try {
        const text = Array.isArray(raw)
          ? Buffer.concat(raw).toString('utf-8')
          : raw instanceof ArrayBuffer
          ? Buffer.from(raw).toString('utf-8')
          : raw.toString('utf-8');
        const msg = JSON.parse(text) as {
          type?: string;
          matchId?: string;
          frameDataUrl?: string;
        };

        if (
          msg.type === 'screen:frame' &&
          typeof msg.matchId === 'string' &&
          msg.matchId.trim() &&
          typeof msg.frameDataUrl === 'string' &&
          msg.frameDataUrl.length <= 220_000 &&
          /^data:image\/(jpeg|jpg|webp|png);base64,[A-Za-z0-9+/=]+$/i.test(msg.frameDataUrl)
        ) {
          const currentStore = loadStore();
          const sender = currentStore.users.find((u) => u.id === userId);
          if (!sender) return;
          const cleanMatchId = msg.matchId.trim();
          const rosterEntry = currentStore.matchRosters.find(
            (r) => r.matchId === cleanMatchId && r.userId === userId
          );
          const isJoined =
            Boolean(rosterEntry) ||
            sender.joinedMatchIds.includes(cleanMatchId) ||
            getUserAdminRole(currentStore, sender) === 'main';
          if (!isJoined) return;

          const feed: TournamentScreenFeedEntry = {
            matchId: cleanMatchId,
            userId: sender.id,
            username: sender.username,
            playerIgn: rosterEntry?.playerIgn || sender.ign || sender.username,
            frameDataUrl: msg.frameDataUrl,
            updatedAtMs: Date.now(),
          };
          tournamentScreenFeeds.set(`${cleanMatchId}:${sender.id}`, feed);
          broadcastTournamentPayload({
            type: 'tournament:screens',
            payload: {
              screens: getActiveTournamentScreenFeeds(),
            },
          });
        } else if (msg.type === 'screen:stop') {
          let removed = false;
          for (const [key, entryFeed] of tournamentScreenFeeds.entries()) {
            if (
              entryFeed.userId === userId &&
              (!msg.matchId || entryFeed.matchId === msg.matchId.trim())
            ) {
              tournamentScreenFeeds.delete(key);
              removed = true;
            }
          }
          if (removed) {
            broadcastTournamentPayload({
              type: 'tournament:screens',
              payload: {
                screens: getActiveTournamentScreenFeeds(),
              },
            });
          }
        }
      } catch {
        // ignore malformed tournament WS messages
      }
    });

    ws.on('close', () => {
      tournamentClients.delete(entry);
      let removed = false;
      for (const [key, entryFeed] of tournamentScreenFeeds.entries()) {
        if (entryFeed.userId === userId) {
          tournamentScreenFeeds.delete(key);
          removed = true;
        }
      }
      if (removed) {
        broadcastTournamentPayload({
          type: 'tournament:screens',
          payload: {
            screens: getActiveTournamentScreenFeeds(),
          },
        });
      }
    });
  });

  // MESSENGER & DIRECT VOICE CALLING STRICTLY FOR NON-ADMIN PLAYERS (ADMINS COMPLETELY EXCLUDED)
  const isMessengerEligibleUser = (store: DbStore, u?: ServerUser | null): boolean => {
    if (!u) return false;
    return getUserAdminRole(store, u) === 'none';
  };

  const isUserOnlineForMessenger = (u: ServerUser): boolean => {
    const presence = onlineUsersMap.get(u.id);
    const wsSet = messengerClients.get(u.id);
    const hasLiveWs = Boolean(wsSet && [...wsSet].some((s) => s.readyState === WebSocket.OPEN));
    const lastSeenMs = presence?.lastSeenMs || u.lastActiveMs || 0;
    const lastSeenAgoSec =
      lastSeenMs > 0 ? Math.max(0, Math.round((Date.now() - lastSeenMs) / 1000)) : null;
    return hasLiveWs || (lastSeenAgoSec !== null && lastSeenAgoSec <= 120);
  };

  const markMessagesDeliveredForRecipient = (store: DbStore, recipientId: string) => {
    const msgs = Array.isArray(store.messengerMessages) ? store.messengerMessages : [];
    const upgradedBySender = new Map<string, string[]>();
    let changed = false;

    for (const m of msgs) {
      if (m.toUserId === recipientId && !m.deliveredToRecipient && !m.deletedForEveryone) {
        m.deliveredToRecipient = true;
        changed = true;
        const list = upgradedBySender.get(m.fromUserId) || [];
        list.push(m.id);
        upgradedBySender.set(m.fromUserId, list);
      }
    }

    if (changed) {
      saveStore(store);
      for (const [senderId, messageIds] of upgradedBySender.entries()) {
        sendToMessengerUser(senderId, {
          type: 'messenger:status',
          payload: {
            peerId: recipientId,
            status: 'delivered',
            messageIds,
          },
        });
      }
    }
  };

  const buildMessengerDirectoryPayload = (store: DbStore, selfUserId: string) => {
    const nowMs = Date.now();
    const selfUser = store.users.find((u) => u.id === selfUserId);
    if (!isMessengerEligibleUser(store, selfUser)) {
      return {
        contacts: [],
        totalUnread: 0,
        unreadCount: 0,
        totalRegisteredUsers: 0,
        onlineCount: 0,
        incomingCall: null,
        adminExcluded: true,
      };
    }

    markMessagesDeliveredForRecipient(store, selfUserId);

    const msgs = Array.isArray(store.messengerMessages) ? store.messengerMessages : [];
    let totalUnread = 0;
    let onlineCount = 0;

    pruneExpiredPendingCalls();

    const eligiblePeers = store.users.filter(
      (u) => u.id !== selfUserId && isMessengerEligibleUser(store, u)
    );

    const contacts = eligiblePeers
      .map((u) => {
        const presence = onlineUsersMap.get(u.id);
        const wsSet = messengerClients.get(u.id);
        const hasLiveWs = Boolean(wsSet && [...wsSet].some((s) => s.readyState === WebSocket.OPEN));
        const lastSeenMs = presence?.lastSeenMs || u.lastActiveMs || 0;
        const lastSeenAgoSec =
          lastSeenMs > 0 ? Math.max(0, Math.round((nowMs - lastSeenMs) / 1000)) : null;
        const isOnline = hasLiveWs || (lastSeenAgoSec !== null && lastSeenAgoSec <= 120);
        if (isOnline) onlineCount += 1;

        const thread = msgs.filter(
          (m) =>
            !m.deletedForUserIds?.includes(selfUserId) &&
            ((m.fromUserId === selfUserId && m.toUserId === u.id) ||
              (m.fromUserId === u.id && m.toUserId === selfUserId))
        );
        const lastMsg = thread.length > 0 ? thread[thread.length - 1] : null;
        const unreadCount = thread.filter(
          (m) =>
            m.fromUserId === u.id &&
            m.toUserId === selfUserId &&
            !m.readByRecipient &&
            !m.deletedForEveryone
        ).length;
        totalUnread += unreadCount;

        const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username;

        return {
          id: u.id,
          username: u.username,
          firstName: u.firstName || '',
          lastName: u.lastName || '',
          fullName,
          ign: u.ign || '',
          mobile: u.mobile || '',
          avatarUrl: u.avatarUrl || '',
          isOnline,
          lastSeenAgoSec,
          isMainAdmin: false,
          lastMessage: lastMsg
            ? {
                id: lastMsg.id,
                text: lastMsg.deletedForEveryone
                  ? '🚫 Message deleted'
                  : lastMsg.kind === 'voice'
                  ? `🎤 Voice message${lastMsg.audioDurationSec ? ` (${Math.floor(lastMsg.audioDurationSec / 60)}:${String(Math.floor(lastMsg.audioDurationSec % 60)).padStart(2, '0')})` : ''}`
                  : lastMsg.text,
                fromUserId: lastMsg.fromUserId,
                timestamp: lastMsg.timestamp,
                createdAtMs: lastMsg.createdAtMs,
                kind: lastMsg.kind || 'text',
              }
            : null,
          unreadCount,
        };
      })
      .sort((a, b) => {
        const aTime = a.lastMessage?.createdAtMs || 0;
        const bTime = b.lastMessage?.createdAtMs || 0;
        if (bTime !== aTime) return bTime - aTime;
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.fullName.localeCompare(b.fullName);
      });

    let incomingCall: PendingVoiceCallRecord | null = null;
    for (const c of pendingVoiceCalls.values()) {
      if (c.toUserId === selfUserId) {
        const callerUser = store.users.find((u) => u.id === c.fromUserId);
        if (isMessengerEligibleUser(store, callerUser)) {
          incomingCall = c;
          break;
        }
      }
    }

    return {
      contacts,
      totalUnread,
      unreadCount: totalUnread,
      totalRegisteredUsers: eligiblePeers.length,
      onlineCount,
      incomingCall,
      adminExcluded: false,
    };
  };

  app.get('/api/messenger/directory', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const store = loadStore();
    res.json(buildMessengerDirectoryPayload(store, authUser.id));
  });

  app.get('/api/messenger/messages/:peerId', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const peerId = String(req.params.peerId || '').trim();
    const store = loadStore();
    if (!isMessengerEligibleUser(store, authUser)) {
      res.status(403).json({ error: 'Admins are excluded from NP Messenger.' });
      return;
    }
    const peerUser = store.users.find((u) => u.id === peerId);
    if (!peerUser || !isMessengerEligibleUser(store, peerUser)) {
      res.status(403).json({ error: 'This user is not available in NP Messenger.' });
      return;
    }
    if (!Array.isArray(store.messengerMessages)) {
      store.messengerMessages = [];
    }
    let changed = false;
    const readIds: string[] = [];
    const thread = store.messengerMessages.filter((m) => {
      if (m.deletedForUserIds?.includes(authUser.id)) return false;
      const inThread =
        (m.fromUserId === authUser.id && m.toUserId === peerId) ||
        (m.fromUserId === peerId && m.toUserId === authUser.id);
      if (inThread && m.fromUserId === peerId && m.toUserId === authUser.id) {
        if (!m.deliveredToRecipient) {
          m.deliveredToRecipient = true;
          changed = true;
        }
        if (!m.readByRecipient) {
          m.readByRecipient = true;
          changed = true;
          readIds.push(m.id);
        }
      }
      return inThread;
    });
    if (changed) {
      saveStore(store);
      if (readIds.length > 0) {
        sendToMessengerUser(peerId, {
          type: 'messenger:status',
          payload: {
            peerId: authUser.id,
            status: 'read',
            messageIds: readIds,
          },
        });
      }
    }
    // Never truncate messages: all messages remain saved permanently until deleted by user
    res.json({ messages: thread });
  });

  const buildReplyQuote = (
    store: DbStore,
    senderId: string,
    recipientId: string,
    replyToId?: string
  ): DirectMessageRecord['replyTo'] | undefined => {
    const cleanReplyId = String(replyToId || '').trim();
    if (!cleanReplyId) return undefined;
    const parent = (store.messengerMessages || []).find(
      (m) =>
        m.id === cleanReplyId &&
        !m.deletedForEveryone &&
        !m.deletedForUserIds?.includes(senderId) &&
        ((m.fromUserId === senderId && m.toUserId === recipientId) ||
          (m.fromUserId === recipientId && m.toUserId === senderId))
    );
    if (!parent) return undefined;
    const parentSender = store.users.find((u) => u.id === parent.fromUserId);
    const senderName = parentSender
      ? `${parentSender.firstName || ''} ${parentSender.lastName || ''}`.trim() ||
        parentSender.username
      : 'Player';
    return {
      id: parent.id,
      fromUserId: parent.fromUserId,
      senderName,
      text:
        parent.kind === 'voice'
          ? `🎤 Voice message${parent.audioDurationSec ? ` (${parent.audioDurationSec}s)` : ''}`
          : parent.text.slice(0, 140),
    };
  };

  const sanitizeVoiceAudioPayload = (
    rawAudio: unknown,
    rawDuration: unknown
  ): { audioDataUrl?: string; audioDurationSec?: number } => {
    if (typeof rawAudio !== 'string') return {};
    const trimmed = rawAudio.trim();
    if (
      !trimmed ||
      trimmed.length > 4_800_000 ||
      !/^data:audio\/[a-z0-9.+-]+(?:;[a-z0-9.=+-]+)*;base64,[a-z0-9+/=]+$/i.test(trimmed)
    ) {
      return {};
    }
    const dur = Math.max(1, Math.min(300, Math.round(Number(rawDuration) || 1)));
    return { audioDataUrl: trimmed, audioDurationSec: dur };
  };

  app.post('/api/messenger/messages', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const toUserId = String(req.body?.toUserId || '').trim();
    const cleanTextRaw = String(req.body?.text || '').trim().slice(0, 1000);
    const reqKind = req.body?.kind === 'voice' ? 'voice' : 'text';
    const voicePayload =
      reqKind === 'voice'
        ? sanitizeVoiceAudioPayload(req.body?.audioDataUrl, req.body?.audioDurationSec)
        : {};
    const replyToId = typeof req.body?.replyToId === 'string' ? req.body.replyToId : undefined;
    const clientNonce =
      typeof req.body?.clientNonce === 'string' ? req.body.clientNonce.slice(0, 64) : undefined;

    if (!toUserId) {
      res.status(400).json({ error: 'Recipient is required.' });
      return;
    }
    if (reqKind === 'voice' && !voicePayload.audioDataUrl) {
      res.status(400).json({ error: 'Valid voice audio recording is required.' });
      return;
    }
    if (reqKind !== 'voice' && !cleanTextRaw) {
      res.status(400).json({ error: 'Recipient and message text are required.' });
      return;
    }

    const store = loadStore();
    if (!isMessengerEligibleUser(store, authUser)) {
      res.status(403).json({ error: 'Admins cannot send or appear in NP Messenger.' });
      return;
    }
    const recipient = store.users.find((u) => u.id === toUserId);
    if (!recipient || recipient.id === authUser.id || !isMessengerEligibleUser(store, recipient)) {
      res.status(403).json({ error: 'Valid non-admin recipient not found.' });
      return;
    }
    if (!Array.isArray(store.messengerMessages)) {
      store.messengerMessages = [];
    }

    const recipientOnline = isUserOnlineForMessenger(recipient);
    const replyQuote = buildReplyQuote(store, authUser.id, recipient.id, replyToId);
    const finalText =
      reqKind === 'voice'
        ? cleanTextRaw || `Voice message (${voicePayload.audioDurationSec || 1}s)`
        : cleanTextRaw;

    // Strictly stored & delivered only between sender and recipient (2-person privacy)
    const record: DirectMessageRecord = {
      id: `msg-${crypto.randomUUID().slice(0, 10)}`,
      fromUserId: authUser.id,
      toUserId: recipient.id,
      text: finalText,
      kind: reqKind,
      audioDataUrl: voicePayload.audioDataUrl,
      audioDurationSec: voicePayload.audioDurationSec,
      replyTo: replyQuote,
      deliveredToRecipient: recipientOnline,
      readByRecipient: false,
      clientNonce,
      timestamp: formatNow(),
      createdAtMs: Date.now(),
    };
    store.messengerMessages.push(record);
    saveStore(store);

    sendToMessengerUser(recipient.id, {
      type: 'messenger:message',
      payload: record,
    });
    sendToMessengerUser(authUser.id, {
      type: 'messenger:message',
      payload: record,
    });

    res.status(201).json({ message: record });
  });

  // Delete Message: "me" (Delete for Me) or "everyone" (Delete for Everyone)
  app.post('/api/messenger/messages/:msgId/delete', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const msgId = String(req.params.msgId || '').trim();
    const scope = req.body?.scope === 'everyone' ? 'everyone' : 'me';

    const store = loadStore();
    if (!isMessengerEligibleUser(store, authUser)) {
      res.status(403).json({ error: 'Admins are excluded from NP Messenger.' });
      return;
    }
    const msg = (store.messengerMessages || []).find((m) => m.id === msgId);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    if (msg.fromUserId !== authUser.id && msg.toUserId !== authUser.id) {
      res.status(403).json({ error: 'Not allowed to delete this message.' });
      return;
    }

    const peerId = msg.fromUserId === authUser.id ? msg.toUserId : msg.fromUserId;

    if (scope === 'everyone') {
      if (msg.fromUserId !== authUser.id) {
        res.status(403).json({ error: 'Only the sender can delete a message for everyone.' });
        return;
      }
      msg.deletedForEveryone = true;
      msg.text = '';
      msg.audioDataUrl = undefined;
      msg.audioDurationSec = undefined;
      msg.replyTo = undefined;
      saveStore(store);

      const evt = {
        type: 'messenger:deleted',
        payload: { messageId: msg.id, scope: 'everyone', peerId, fromUserId: msg.fromUserId, toUserId: msg.toUserId },
      };
      sendToMessengerUser(msg.fromUserId, evt);
      sendToMessengerUser(msg.toUserId, evt);
      res.json({ ok: true, scope: 'everyone', messageId: msg.id });
      return;
    }

    if (!Array.isArray(msg.deletedForUserIds)) {
      msg.deletedForUserIds = [];
    }
    if (!msg.deletedForUserIds.includes(authUser.id)) {
      msg.deletedForUserIds.push(authUser.id);
      saveStore(store);
    }
    sendToMessengerUser(authUser.id, {
      type: 'messenger:deleted',
      payload: { messageId: msg.id, scope: 'me', peerId, userId: authUser.id },
    });
    res.json({ ok: true, scope: 'me', messageId: msg.id });
  });

  app.post('/api/messenger/call/invite', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const toUserId = String(req.body?.toUserId || '').trim();
    const callId =
      String(req.body?.callId || '').trim() ||
      `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    if (!toUserId || toUserId === authUser.id) {
      res.status(400).json({ error: 'Valid recipient is required.' });
      return;
    }
    const store = loadStore();
    if (!isMessengerEligibleUser(store, authUser)) {
      res.status(403).json({ error: 'Admins cannot place calls in NP Messenger.' });
      return;
    }
    const callee = store.users.find((u) => u.id === toUserId);
    if (!callee || !isMessengerEligibleUser(store, callee)) {
      res.status(403).json({ error: 'This user cannot be called in NP Messenger.' });
      return;
    }
    pruneExpiredPendingCalls();

    const wsSet = messengerClients.get(toUserId);
    const hasLiveWs = Boolean(wsSet && [...wsSet].some((s) => s.readyState === WebSocket.OPEN));
    const presence = onlineUsersMap.get(toUserId);
    const lastSeenMs = presence?.lastSeenMs || callee.lastActiveMs || 0;
    const isRecentlyOnline = lastSeenMs > 0 && Date.now() - lastSeenMs <= 120_000;

    if (!hasLiveWs && !isRecentlyOnline) {
      if (!Array.isArray(store.messengerMessages)) {
        store.messengerMessages = [];
      }
      const missedRecord: DirectMessageRecord = {
        id: `msg-${crypto.randomUUID().slice(0, 10)}`,
        fromUserId: authUser.id,
        toUserId: callee.id,
        text: 'Missed voice call (user offline)',
        kind: 'call',
        deliveredToRecipient: false,
        timestamp: formatNow(),
        createdAtMs: Date.now(),
        readByRecipient: false,
      };
      store.messengerMessages.push(missedRecord);
      saveStore(store);
      res.status(409).json({
        offline: true,
        error: `@${callee.username} is offline right now — missed call logged in Messenger.`,
        missedRecord,
      });
      return;
    }

    const pendingRecord: PendingVoiceCallRecord = {
      callId,
      fromUserId: authUser.id,
      fromUsername: `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() || authUser.username,
      fromAvatarUrl: authUser.avatarUrl || '',
      toUserId: callee.id,
      createdAtMs: Date.now(),
    };
    pendingVoiceCalls.set(callId, pendingRecord);

    sendToMessengerUser(callee.id, {
      type: 'call:incoming',
      payload: {
        callId,
        fromUserId: authUser.id,
        fromUsername: pendingRecord.fromUsername,
        fromAvatarUrl: authUser.avatarUrl || '',
      },
    });

    res.json({ ok: true, callId, deliveredViaWs: hasLiveWs });
  });

  app.post('/api/messenger/call/respond', authenticate, (req, res) => {
    const authUser = (req as express.Request & { authUser: ServerUser }).authUser;
    const callId = String(req.body?.callId || '').trim();
    const toUserId = String(req.body?.toUserId || '').trim();
    const action = String(req.body?.action || '').trim();
    if (!callId || !toUserId) {
      res.status(400).json({ error: 'callId and toUserId are required.' });
      return;
    }
    const store = loadStore();
    if (!isMessengerEligibleUser(store, authUser)) {
      res.status(403).json({ error: 'Admins are excluded from NP Messenger calls.' });
      return;
    }
    pendingVoiceCalls.delete(callId);

    if (action === 'accept') {
      sendToMessengerUser(toUserId, {
        type: 'call:accepted',
        payload: { callId, byUserId: authUser.id },
      });
      res.json({ ok: true });
      return;
    }

    if (!Array.isArray(store.messengerMessages)) {
      store.messengerMessages = [];
    }
    const callNote =
      action === 'reject'
        ? 'Voice call declined'
        : action === 'cancel'
        ? 'Voice call cancelled'
        : 'Voice call ended';
    const recipientUser = store.users.find((u) => u.id === toUserId);
    const logRecord: DirectMessageRecord = {
      id: `msg-${crypto.randomUUID().slice(0, 10)}`,
      fromUserId: authUser.id,
      toUserId,
      text: callNote,
      kind: 'call',
      deliveredToRecipient: recipientUser ? isUserOnlineForMessenger(recipientUser) : false,
      timestamp: formatNow(),
      createdAtMs: Date.now(),
      readByRecipient: false,
    };
    store.messengerMessages.push(logRecord);
    saveStore(store);

    sendToMessengerUser(toUserId, {
      type: 'call:ended',
      payload: { callId, reason: callNote },
    });
    sendToMessengerUser(toUserId, { type: 'messenger:message', payload: logRecord });
    sendToMessengerUser(authUser.id, { type: 'messenger:message', payload: logRecord });
    res.json({ ok: true });
  });

  const messengerWss = new WebSocketServer({ noServer: true });
  messengerWss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, userId: string) => {
    let set = messengerClients.get(userId);
    if (!set) {
      set = new Set<WebSocket>();
      messengerClients.set(userId, set);
    }
    set.add(ws);

    const store = loadStore();
    const me = store.users.find((u) => u.id === userId);
    if (me) {
      onlineUsersMap.set(userId, {
        userId: me.id,
        username: me.username,
        email: me.email,
        currentTab: onlineUsersMap.get(userId)?.currentTab || 'messenger',
        lastSeenMs: Date.now(),
      });
    }

    try {
      ws.send(
        JSON.stringify({
          type: 'messenger:init',
          payload: buildMessengerDirectoryPayload(store, userId),
        })
      );
    } catch {
      // Ignore init frame send error
    }

    if (isMessengerEligibleUser(store, me)) {
      for (const otherUid of messengerClients.keys()) {
        if (otherUid !== userId) {
          sendToMessengerUser(otherUid, { type: 'messenger:directory:dirty' });
        }
      }
    }

    ws.on('message', (raw: Buffer | ArrayBuffer | Buffer[]) => {
      try {
        const text = Array.isArray(raw)
          ? Buffer.concat(raw).toString('utf-8')
          : raw instanceof ArrayBuffer
          ? Buffer.from(raw).toString('utf-8')
          : raw.toString('utf-8');
        const msg = JSON.parse(text) as {
          type?: string;
          toUserId?: string;
          text?: string;
          kind?: string;
          audioDataUrl?: string;
          audioDurationSec?: number;
          replyToId?: string;
          clientNonce?: string;
          messageId?: string;
          scope?: string;
          peerId?: string;
          callId?: string;
          signalType?: string;
          data?: unknown;
          sampleRate?: number;
          pcmB64?: string;
          reason?: string;
        };

        if (msg.type === 'messenger:send' && typeof msg.toUserId === 'string') {
          const toUserId = msg.toUserId.trim();
          const reqKind = msg.kind === 'voice' ? 'voice' : 'text';
          const cleanTextRaw = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1000) : '';
          const voicePayload =
            reqKind === 'voice'
              ? sanitizeVoiceAudioPayload(msg.audioDataUrl, msg.audioDurationSec)
              : {};
          if (!toUserId || toUserId === userId) return;
          if (reqKind === 'voice' && !voicePayload.audioDataUrl) return;
          if (reqKind !== 'voice' && !cleanTextRaw) return;

          const currentStore = loadStore();
          const sender = currentStore.users.find((u) => u.id === userId);
          const recipient = currentStore.users.find((u) => u.id === toUserId);
          if (
            !isMessengerEligibleUser(currentStore, sender) ||
            !isMessengerEligibleUser(currentStore, recipient) ||
            !recipient
          ) {
            return;
          }
          if (!Array.isArray(currentStore.messengerMessages)) {
            currentStore.messengerMessages = [];
          }
          const replyQuote = buildReplyQuote(
            currentStore,
            userId,
            toUserId,
            typeof msg.replyToId === 'string' ? msg.replyToId : undefined
          );
          const finalText =
            reqKind === 'voice'
              ? cleanTextRaw || `Voice message (${voicePayload.audioDurationSec || 1}s)`
              : cleanTextRaw;
          const record: DirectMessageRecord = {
            id: `msg-${crypto.randomUUID().slice(0, 10)}`,
            fromUserId: userId,
            toUserId,
            text: finalText,
            kind: reqKind,
            audioDataUrl: voicePayload.audioDataUrl,
            audioDurationSec: voicePayload.audioDurationSec,
            replyTo: replyQuote,
            deliveredToRecipient: isUserOnlineForMessenger(recipient),
            readByRecipient: false,
            clientNonce:
              typeof msg.clientNonce === 'string' ? msg.clientNonce.slice(0, 64) : undefined,
            timestamp: formatNow(),
            createdAtMs: Date.now(),
          };
          currentStore.messengerMessages.push(record);
          saveStore(currentStore);
          // Strictly 2-person private: emit ONLY to sender and recipient
          sendToMessengerUser(toUserId, { type: 'messenger:message', payload: record });
          sendToMessengerUser(userId, { type: 'messenger:message', payload: record });
          return;
        }

        if (msg.type === 'messenger:delete' && typeof msg.messageId === 'string') {
          const currentStore = loadStore();
          const selfUser = currentStore.users.find((u) => u.id === userId);
          if (!isMessengerEligibleUser(currentStore, selfUser)) return;
          const target = (currentStore.messengerMessages || []).find(
            (m) => m.id === msg.messageId
          );
          if (!target || (target.fromUserId !== userId && target.toUserId !== userId)) return;
          const scope = msg.scope === 'everyone' ? 'everyone' : 'me';
          const peerId = target.fromUserId === userId ? target.toUserId : target.fromUserId;

          if (scope === 'everyone' && target.fromUserId === userId) {
            target.deletedForEveryone = true;
            target.text = '';
            target.audioDataUrl = undefined;
            target.audioDurationSec = undefined;
            target.replyTo = undefined;
            saveStore(currentStore);
            const evt = {
              type: 'messenger:deleted',
              payload: {
                messageId: target.id,
                scope: 'everyone',
                peerId,
                fromUserId: target.fromUserId,
                toUserId: target.toUserId,
              },
            };
            sendToMessengerUser(target.fromUserId, evt);
            sendToMessengerUser(target.toUserId, evt);
          } else if (scope === 'me') {
            if (!Array.isArray(target.deletedForUserIds)) {
              target.deletedForUserIds = [];
            }
            if (!target.deletedForUserIds.includes(userId)) {
              target.deletedForUserIds.push(userId);
              saveStore(currentStore);
            }
            sendToMessengerUser(userId, {
              type: 'messenger:deleted',
              payload: { messageId: target.id, scope: 'me', peerId, userId },
            });
          }
          return;
        }

        if (msg.type === 'messenger:read' && typeof msg.peerId === 'string') {
          const peerId = msg.peerId.trim();
          const currentStore = loadStore();
          const selfUser = currentStore.users.find((u) => u.id === userId);
          if (!isMessengerEligibleUser(currentStore, selfUser)) return;
          let changed = false;
          const readIds: string[] = [];
          for (const m of currentStore.messengerMessages || []) {
            if (m.fromUserId === peerId && m.toUserId === userId && !m.deletedForUserIds?.includes(userId)) {
              if (!m.deliveredToRecipient) {
                m.deliveredToRecipient = true;
                changed = true;
              }
              if (!m.readByRecipient) {
                m.readByRecipient = true;
                changed = true;
                readIds.push(m.id);
              }
            }
          }
          if (changed) {
            saveStore(currentStore);
            if (readIds.length > 0) {
              sendToMessengerUser(peerId, {
                type: 'messenger:status',
                payload: { peerId: userId, status: 'read', messageIds: readIds },
              });
            }
          }
          return;
        }

        if (msg.type === 'messenger:typing' && typeof msg.toUserId === 'string') {
          const currentStore = loadStore();
          const sender = currentStore.users.find((u) => u.id === userId);
          const recipient = currentStore.users.find((u) => u.id === msg.toUserId?.trim());
          if (!isMessengerEligibleUser(currentStore, sender) || !isMessengerEligibleUser(currentStore, recipient)) {
            return;
          }
          sendToMessengerUser(msg.toUserId.trim(), {
            type: 'messenger:typing',
            fromUserId: userId,
          });
          return;
        }

        if (msg.type === 'call:invite' && typeof msg.toUserId === 'string' && typeof msg.callId === 'string') {
          const toUserId = msg.toUserId.trim();
          const callId = msg.callId.trim();
          if (!toUserId || !callId || toUserId === userId) return;
          const currentStore = loadStore();
          const caller = currentStore.users.find((u) => u.id === userId);
          const callee = currentStore.users.find((u) => u.id === toUserId);
          if (
            !caller ||
            !callee ||
            !isMessengerEligibleUser(currentStore, caller) ||
            !isMessengerEligibleUser(currentStore, callee)
          ) {
            sendToMessengerUser(userId, {
              type: 'call:unavailable',
              payload: {
                callId,
                toUserId,
                reason: 'Admin accounts cannot be called in NP Messenger.',
              },
            });
            return;
          }

          pruneExpiredPendingCalls();
          const wsSet = messengerClients.get(toUserId);
          const hasLiveWs = Boolean(wsSet && [...wsSet].some((s) => s.readyState === WebSocket.OPEN));
          const presence = onlineUsersMap.get(toUserId);
          const lastSeenMs = presence?.lastSeenMs || callee.lastActiveMs || 0;
          const isRecentlyOnline = lastSeenMs > 0 && Date.now() - lastSeenMs <= 120_000;

          if (!hasLiveWs && !isRecentlyOnline) {
            if (!Array.isArray(currentStore.messengerMessages)) {
              currentStore.messengerMessages = [];
            }
            const missedRecord: DirectMessageRecord = {
              id: `msg-${crypto.randomUUID().slice(0, 10)}`,
              fromUserId: caller.id,
              toUserId: callee.id,
              text: 'Missed voice call (user offline)',
              kind: 'call',
              deliveredToRecipient: false,
              timestamp: formatNow(),
              createdAtMs: Date.now(),
              readByRecipient: false,
            };
            currentStore.messengerMessages.push(missedRecord);
            saveStore(currentStore);
            sendToMessengerUser(userId, {
              type: 'call:unavailable',
              payload: {
                callId,
                toUserId,
                reason: `@${callee.username} is offline right now — missed call logged in Messenger.`,
              },
            });
            sendToMessengerUser(userId, { type: 'messenger:message', payload: missedRecord });
          } else {
            const callerDisplay =
              `${caller.firstName || ''} ${caller.lastName || ''}`.trim() || caller.username;
            pendingVoiceCalls.set(callId, {
              callId,
              fromUserId: caller.id,
              fromUsername: callerDisplay,
              fromAvatarUrl: caller.avatarUrl || '',
              toUserId: callee.id,
              createdAtMs: Date.now(),
            });
            sendToMessengerUser(toUserId, {
              type: 'call:incoming',
              payload: {
                callId,
                fromUserId: caller.id,
                fromUsername: callerDisplay,
                fromAvatarUrl: caller.avatarUrl || '',
              },
            });
            sendToMessengerUser(userId, {
              type: 'call:ringing',
              payload: { callId, toUserId },
            });
          }
          return;
        }

        if (msg.type === 'call:accept' && typeof msg.toUserId === 'string' && typeof msg.callId === 'string') {
          const cid = msg.callId.trim();
          pendingVoiceCalls.delete(cid);
          sendToMessengerUser(msg.toUserId.trim(), {
            type: 'call:accepted',
            payload: { callId: cid, byUserId: userId },
          });
          return;
        }

        if (
          (msg.type === 'call:reject' || msg.type === 'call:cancel' || msg.type === 'call:end') &&
          typeof msg.toUserId === 'string' &&
          typeof msg.callId === 'string'
        ) {
          const cid = msg.callId.trim();
          pendingVoiceCalls.delete(cid);
          const toUserId = msg.toUserId.trim();
          const currentStore = loadStore();
          const caller = currentStore.users.find((u) => u.id === userId);
          const callee = currentStore.users.find((u) => u.id === toUserId);
          if (!isMessengerEligibleUser(currentStore, caller) || !isMessengerEligibleUser(currentStore, callee)) {
            return;
          }
          if (!Array.isArray(currentStore.messengerMessages)) {
            currentStore.messengerMessages = [];
          }
          const callNote =
            msg.type === 'call:reject'
              ? 'Voice call declined'
              : msg.type === 'call:cancel'
              ? 'Voice call cancelled'
              : 'Voice call ended';
          const logRecord: DirectMessageRecord = {
            id: `msg-${crypto.randomUUID().slice(0, 10)}`,
            fromUserId: userId,
            toUserId,
            text: callNote,
            kind: 'call',
            deliveredToRecipient: callee ? isUserOnlineForMessenger(callee) : false,
            timestamp: formatNow(),
            createdAtMs: Date.now(),
            readByRecipient: false,
          };
          currentStore.messengerMessages.push(logRecord);
          saveStore(currentStore);

          sendToMessengerUser(toUserId, {
            type: 'call:ended',
            payload: { callId: cid, reason: msg.reason || callNote },
          });
          sendToMessengerUser(toUserId, { type: 'messenger:message', payload: logRecord });
          sendToMessengerUser(userId, { type: 'messenger:message', payload: logRecord });
          return;
        }

        if (
          msg.type === 'call:rtc' &&
          typeof msg.toUserId === 'string' &&
          typeof msg.callId === 'string' &&
          typeof msg.signalType === 'string'
        ) {
          sendToMessengerUser(msg.toUserId.trim(), {
            type: 'call:rtc',
            callId: msg.callId.trim(),
            fromUserId: userId,
            signalType: msg.signalType,
            data: msg.data,
          });
          return;
        }

        if (
          msg.type === 'call:voice' &&
          typeof msg.toUserId === 'string' &&
          typeof msg.callId === 'string' &&
          typeof msg.pcmB64 === 'string' &&
          msg.pcmB64.length <= 24_000
        ) {
          sendToMessengerUser(msg.toUserId.trim(), {
            type: 'call:voice',
            callId: msg.callId.trim(),
            fromUserId: userId,
            sampleRate: Number(msg.sampleRate) || 16000,
            pcmB64: msg.pcmB64,
          });
          return;
        }
      } catch {
        // Ignore malformed messenger WS frame
      }
    });

    ws.on('close', () => {
      const userSockets = messengerClients.get(userId);
      if (userSockets) {
        userSockets.delete(ws);
        if (userSockets.size === 0) {
          messengerClients.delete(userId);
        }
      }
      for (const otherUid of messengerClients.keys()) {
        if (otherUid !== userId) {
          sendToMessengerUser(otherUid, { type: 'messenger:directory:dirty' });
        }
      }
    });
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname === '/ws/taptap') {
        const token = parsedUrl.searchParams.get('token') || '';
        const verified = verifyToken(token);
        if (!verified || isTokenRevoked(loadStore(), token)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        tapTapWss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
          tapTapWss.emit('connection', ws, request, verified.uid);
        });
        return;
      }

      if (parsedUrl.pathname === '/ws/messenger') {
        const token = parsedUrl.searchParams.get('token') || '';
        const verified = verifyToken(token);
        if (!verified || isTokenRevoked(loadStore(), token)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        messengerWss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
          messengerWss.emit('connection', ws, request, verified.uid);
        });
        return;
      }

      if (parsedUrl.pathname === '/ws/tournament') {
        const token = parsedUrl.searchParams.get('token') || '';
        const verified = verifyToken(token);
        if (!verified || isTokenRevoked(loadStore(), token)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        tournamentWss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
          tournamentWss.emit('connection', ws, request, verified.uid);
        });
        return;
      }

      if (parsedUrl.pathname === '/ws/admin-notifications') {
        const token = parsedUrl.searchParams.get('token') || '';
        const verified = verifyToken(token);
        if (!verified || isTokenRevoked(loadStore(), token)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        const store = loadStore();
        const wsUser = store.users.find((u) => u.id === verified.uid);
        if (!wsUser || getUserAdminRole(store, wsUser) !== 'main') {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
        adminNotifWss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
          adminNotifWss.emit('connection', ws, request, verified.uid);
        });
        return;
      }
    } catch {
      socket.destroy();
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
