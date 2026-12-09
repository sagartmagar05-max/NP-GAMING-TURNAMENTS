import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Crown,
  Download,
  Eye,
  FileCheck2,
  Heart,
  KeyRound,
  Lock,
  Mail,
  Play,
  PlayCircle,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Skull,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { APP_ASSETS, INITIAL_MATCHES } from '../data/appData';
import {
  AdminOverviewData,
  MessengerContact,
  ProofCategory,
  ScreenshotProof,
  WalletTransaction,
} from '../types';
import { LuckyDrawReel } from './LuckyDrawReel';
import { ResilientImage } from './ResilientImage';
import { ProofSubmissionPayload } from './ProofModal';

interface WalletProofViewProps {
  depositBalance: number;
  winningBalance: number;
  earnedCoins: number;
  transactions: WalletTransaction[];
  proofs: ScreenshotProof[];
  adminProofs: ScreenshotProof[];
  adminOverview: AdminOverviewData | null;
  isAdmin: boolean;
  isMainAdmin: boolean;
  isAdminUnlocked: boolean;
  initialSubView?: 'overview' | 'add' | 'withdraw' | 'transfer' | 'proofs' | 'admin';
  messengerContacts?: MessengerContact[];
  onCancelQrDeposit: () => void;
  onWithdraw: (mobile: string, amount: number, method: 'Esewa' | 'Khalti') => Promise<boolean>;
  onTransferBalance: (payload: {
    toUserId?: string;
    toIdentifier?: string;
    amount: number;
    walletSource: 'deposit' | 'winning';
    note?: string;
  }) => Promise<boolean>;
  onWatchAdCoin: () => void;
  onSubmitProof: (proof: ProofSubmissionPayload) => Promise<boolean>;
  onAdminDecision: (
    proofId: string,
    decision: 'Success' | 'Rejected',
    adminNote?: string,
    overrideAmount?: number,
    killsCount?: number
  ) => Promise<void>;
  onVerifyPlayerUid: (payload: {
    uid: string;
    ign: string;
    level: number;
    likes: number;
    avatarUrl?: string;
    bannerUrl?: string;
  }) => Promise<boolean>;
  onSaveMatchRoom: (payload: {
    matchId: string;
    roomId: string;
    roomPassword: string;
    roomType: string;
    note?: string;
  }) => Promise<boolean>;
  onDeleteMatchRoom: (matchId: string) => Promise<boolean>;
  onSaveSupportWhatsapp: (whatsappInput: string) => Promise<boolean>;
  onAddSubAdmin: (email: string, note?: string) => Promise<boolean>;
  onRemoveSubAdmin: (email: string, reason?: string) => Promise<boolean>;
  onAdminTopUpUser: (payload: {
    identifier: string;
    amount: number;
    note?: string;
  }) => Promise<boolean>;
  onFulfillTopupOrder: (orderId: string) => Promise<boolean>;
  onLuckyDrawSelectWinner: (winnerUserId: string, roundId?: string) => Promise<boolean>;
  onLuckyDrawRemoveWinner: (roundId?: string, reason?: string) => Promise<boolean>;
  onLuckyDrawStartSpin: (roundId?: string) => Promise<boolean>;
  onAdminStartTapTap?: (matchId?: string, entryCoins?: number) => Promise<boolean>;
  onAdminCancelTapTap?: (matchId: string) => Promise<boolean>;
  onAdminEliminatePlayer?: (payload: {
    matchId: string;
    eliminatedUserId: string;
    killerUserId?: string;
    killsDelta?: number;
  }) => Promise<boolean>;
  onUnlockAdmin: (password: string) => Promise<boolean>;
  onLockAdmin: () => void;
  onRefreshAdminProofs?: () => void;
  onOpenProofModal?: (category: ProofCategory, defaultRef?: string, defaultAmount?: string) => void;
}

export const WalletProofView: React.FC<WalletProofViewProps> = ({
  depositBalance,
  winningBalance,
  earnedCoins,
  transactions,
  proofs,
  adminProofs,
  adminOverview,
  isAdmin,
  isMainAdmin,
  isAdminUnlocked,
  initialSubView = 'overview',
  messengerContacts = [],
  onCancelQrDeposit,
  onWithdraw,
  onTransferBalance,
  onWatchAdCoin,
  onSubmitProof,
  onAdminDecision,
  onVerifyPlayerUid,
  onSaveMatchRoom,
  onDeleteMatchRoom,
  onSaveSupportWhatsapp,
  onAddSubAdmin,
  onRemoveSubAdmin,
  onAdminTopUpUser,
  onFulfillTopupOrder,
  onLuckyDrawSelectWinner,
  onLuckyDrawRemoveWinner,
  onLuckyDrawStartSpin,
  onAdminStartTapTap,
  onAdminCancelTapTap,
  onAdminEliminatePlayer,
  onUnlockAdmin,
  onLockAdmin,
  onRefreshAdminProofs,
  onOpenProofModal,
}) => {
  const [subView, setSubView] = useState<'overview' | 'add' | 'withdraw' | 'transfer' | 'proofs' | 'admin'>(
    initialSubView
  );

  // Add Coins / QR State
  const [depositAmount, setDepositAmount] = useState('110');
  const [activeQrAmount, setActiveQrAmount] = useState<number | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(300);

  // Inline QR Screenshot Proof State
  const [qrProofFile, setQrProofFile] = useState<{ dataUrl: string; name: string } | null>(null);
  const [qrSubmitting, setQrSubmitting] = useState(false);

  // Withdraw State
  const [withdrawMobile, setWithdrawMobile] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'Esewa' | 'Khalti'>('Esewa');

  // Balance Transfer State
  const [transferRecipientId, setTransferRecipientId] = useState('');
  const [transferIdentifier, setTransferIdentifier] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferSource, setTransferSource] = useState<'deposit' | 'winning'>('deposit');
  const [transferNote, setTransferNote] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);

  // Standalone Proof Upload State
  const [proofCategory, setProofCategory] = useState<ProofCategory>('Payment Deposit');
  const [proofPreview, setProofPreview] = useState<{ dataUrl: string; name: string } | null>(null);
  const [proofSubmitting, setProofSubmitting] = useState(false);

  // Admin Unlock + Credit Override + Per-Kill Calculator + Note + Lightbox + Admin UID & Room Publisher
  const [unlockPw, setUnlockPw] = useState('');
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [adminNotesMap, setAdminNotesMap] = useState<Record<string, string>>({});
  const [adminAmountMap, setAdminAmountMap] = useState<Record<string, string>>({});
  const [adminKillsMap, setAdminKillsMap] = useState<Record<string, number>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [lightboxProof, setLightboxProof] = useState<ScreenshotProof | null>(null);

  const [verifyUid, setVerifyUid] = useState('');
  const [verifyIgn, setVerifyIgn] = useState('');
  const [verifyLevel, setVerifyLevel] = useState('');
  const [verifyLikes, setVerifyLikes] = useState('0');
  const [verifyAvatarUrl, setVerifyAvatarUrl] = useState('');
  const [verifyBannerUrl, setVerifyBannerUrl] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [roomMatchId, setRoomMatchId] = useState(INITIAL_MATCHES[0]?.id || '9486');
  const [roomType, setRoomType] = useState('Battle Royale');
  const [roomIdInput, setRoomIdInput] = useState('');
  const [roomPasswordInput, setRoomPasswordInput] = useState('');
  const [roomNoteInput, setRoomNoteInput] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);

  const [whatsappInput, setWhatsappInput] = useState('');
  const [whatsappBusy, setWhatsappBusy] = useState(false);

  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);
  const [removeReasonInput, setRemoveReasonInput] = useState('');
  const [removeAdminBusy, setRemoveAdminBusy] = useState<string | null>(null);
  const [directRemoveEmail, setDirectRemoveEmail] = useState('');
  const [directRemoveReason, setDirectRemoveReason] = useState('');
  const [directRemoveBusy, setDirectRemoveBusy] = useState(false);

  const [subAdminEmail, setSubAdminEmail] = useState('');
  const [subAdminNote, setSubAdminNote] = useState('');
  const [subAdminBusy, setSubAdminBusy] = useState(false);

  const [referralSearch, setReferralSearch] = useState('');
  const [showAllReferralAccounts, setShowAllReferralAccounts] = useState(false);
  const [expandedReferrerIds, setExpandedReferrerIds] = useState<Record<string, boolean>>({});

  const [topUpTarget, setTopUpTarget] = useState('');
  const [topUpAmount, setTopUpAmount] = useState('110');
  const [topUpNote, setTopUpNote] = useState('');
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [fulfillingOrderId, setFulfillingOrderId] = useState<string | null>(null);
  const [luckyDrawBusy, setLuckyDrawBusy] = useState(false);
  const [tapTapBusy, setTapTapBusy] = useState(false);
  const [elimMatchId, setElimMatchId] = useState('');
  const [elimPlayerId, setElimPlayerId] = useState('');
  const [elimKillerId, setElimKillerId] = useState('');
  const [elimKillsDelta, setElimKillsDelta] = useState('1');
  const [elimBusy, setElimBusy] = useState(false);

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  useEffect(() => {
    if (adminOverview?.supportConfig?.whatsappUrl) {
      setWhatsappInput(adminOverview.supportConfig.whatsappUrl);
    }
  }, [adminOverview?.supportConfig?.whatsappUrl]);

  useEffect(() => {
    if (subView === 'admin' && isAdmin && isAdminUnlocked && onRefreshAdminProofs) {
      onRefreshAdminProofs();
    }
  }, [subView, isAdmin, isAdminUnlocked]);

  useEffect(() => {
    if (activeQrAmount === null) return;
    const timer = setInterval(() => {
      setQrSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeQrAmount]);

  const totalBalance = depositBalance + winningBalance + earnedCoins;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleFileRead = (
    file: File | undefined,
    setter: React.Dispatch<React.SetStateAction<{ dataUrl: string; name: string } | null>>
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setter({ dataUrl: reader.result, name: file.name });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateQr = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(depositAmount);
    if (Number.isNaN(num) || num < 30 || num > 9999) return;
    setActiveQrAmount(num);
    setQrSecondsLeft(300);
    setQrProofFile(null);
  };

  const handleSubmitQrProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrProofFile || activeQrAmount === null) return;
    setQrSubmitting(true);
    const ok = await onSubmitProof({
      category: 'Payment Deposit',
      referenceId: `QR-${Date.now().toString().slice(-6)}`,
      amountValue: activeQrAmount,
      amountLabel: `₹${activeQrAmount.toFixed(2)}`,
      notes: 'Instant QR payment screenshot proof',
      imageDataUrl: qrProofFile.dataUrl,
      fileName: qrProofFile.name,
    });
    setQrSubmitting(false);
    if (ok) {
      setActiveQrAmount(null);
      setSubView('proofs');
    }
  };

  const handleStandaloneProofSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofPreview) return;
    setProofSubmitting(true);
    const ok = await onSubmitProof({
      category: proofCategory,
      referenceId: `REF-${Date.now().toString().slice(-6)}`,
      amountValue: 0,
      amountLabel: 'Screenshot Proof',
      notes: `${proofCategory} screenshot`,
      imageDataUrl: proofPreview.dataUrl,
      fileName: proofPreview.name,
    });
    setProofSubmitting(false);
    if (ok) {
      setProofPreview(null);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(withdrawAmount);
    if (
      withdrawMobile.trim().length !== 10 ||
      Number.isNaN(amt) ||
      amt < 100 ||
      amt > winningBalance
    ) {
      return;
    }
    const ok = await onWithdraw(withdrawMobile.trim(), amt, withdrawMethod);
    if (ok) {
      setWithdrawAmount('');
      setSubView('overview');
    }
  };

  const resolvePerKillRate = (proof: ScreenshotProof): number => {
    if (proof.perKillRate && proof.perKillRate > 0) return proof.perKillRate;
    const matchId = proof.matchId || proof.referenceId.match(/(\d{3,6})/)?.[1];
    if (!matchId) return 0;
    const found = INITIAL_MATCHES.find((m) => m.id === matchId);
    return found?.perKill ?? 0;
  };

  const applyKillsForProof = (proof: ScreenshotProof, kills: number) => {
    const safeKills = Math.max(0, Math.floor(kills));
    const rate = resolvePerKillRate(proof);
    setAdminKillsMap((prev) => ({ ...prev, [proof.id]: safeKills }));
    if (rate > 0 && safeKills > 0) {
      const calcCoins = (safeKills * rate).toFixed(2);
      setAdminAmountMap((prev) => ({ ...prev, [proof.id]: calcCoins }));
    }
  };

  const handleAdminAction = async (proofId: string, decision: 'Success' | 'Rejected') => {
    setDecidingId(proofId);
    const rawOverride = adminAmountMap[proofId];
    const parsedOverride = rawOverride ? parseFloat(rawOverride) : undefined;
    const validOverride =
      parsedOverride !== undefined && !Number.isNaN(parsedOverride) && parsedOverride > 0
        ? parsedOverride
        : undefined;
    const killsCount = adminKillsMap[proofId] || 0;
    await onAdminDecision(
      proofId,
      decision,
      adminNotesMap[proofId],
      validOverride,
      killsCount > 0 ? killsCount : undefined
    );
    setDecidingId(null);
  };

  const visibleAdminProofs = isMainAdmin
    ? adminProofs
    : adminProofs.filter((p) => p.category === 'Payment Deposit');
  const pendingTopupOrdersCount =
    adminOverview?.topupOrders?.filter((o) => o.fulfillmentStatus !== 'Delivered').length ?? 0;

  const tabs = [
    { id: 'overview' as const, label: 'Wallet' },
    { id: 'add' as const, label: 'Add QR' },
    { id: 'withdraw' as const, label: 'Withdraw' },
    { id: 'transfer' as const, label: 'Transfer' },
    { id: 'proofs' as const, label: 'Proofs' },
    ...(isAdmin
      ? [{ id: 'admin' as const, label: isMainAdmin ? 'Admin Review' : 'TopUp & Room' }]
      : []),
  ];

  const pendingAdminCount =
    visibleAdminProofs.filter((p) => p.status === 'Pending Review').length +
    pendingTopupOrdersCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">My Wallet &amp; QR Deposit</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Scan merchant QR, upload screenshot proof, and withdraw winnings
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-[#131629] border border-white/8 rounded-xl w-full sm:w-auto">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubView(item.id)}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex-1 sm:flex-initial ${
                subView === item.id
                  ? item.id === 'admin'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#6D5DF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.id === 'admin' && pendingAdminCount > 0
                ? `${item.label} (${pendingAdminCount})`
                : item.label}
            </button>
          ))}
        </div>
      </div>

      {/* OVERVIEW VIEW */}
      {subView === 'overview' && (
        <div className="space-y-5">
          <div className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Total Balance
                </p>
                <div className="flex items-center gap-2.5 mt-1">
                  <Coins className="w-7 h-7 text-amber-400" />
                  <span className="text-3xl font-bold text-white tabular-nums">
                    {totalBalance.toFixed(2)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenProofModal && (
                  <button
                    type="button"
                    onClick={() => onOpenProofModal('Payment Deposit', '', '110')}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Upload Screenshot Proof</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubView('transfer')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/35 text-emerald-200 text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>Transfer Coins</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('proofs')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>My Proofs ({proofs.length})</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400">Deposit</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {depositBalance.toFixed(2)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('add')}
                  className="min-h-[42px] px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold whitespace-nowrap"
                >
                  + ADD
                </button>
              </div>

              <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400">Winning Balance (Min 100)</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {winningBalance.toFixed(2)}
                  </p>
                  <p className="text-[10px] text-emerald-300/90 mt-0.5">
                    Lucky Draw · Tap-Tap · FF Tournament
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubView('withdraw')}
                  className="min-h-[42px] px-4 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white text-xs font-bold whitespace-nowrap"
                >
                  WITHDRAW
                </button>
              </div>

              <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-400">Earned Coins From Ads</p>
                  <p className="text-xl font-bold text-white tabular-nums mt-0.5">
                    {earnedCoins.toFixed(2)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onWatchAdCoin}
                  className="min-h-[42px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>Earn Coins</span>
                </button>
              </div>
            </div>

            <p className="text-xs font-medium text-rose-400 text-center">
              Only coins won from playing matches can be withdrawn (Minimum 100 Coins).
            </p>
          </div>

          {/* Wallet History */}
          <section className="bg-[#131629] border border-white/8 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">WALLET HISTORY</h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {transactions.length} entries
              </span>
            </div>

            {transactions.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No transactions yet. Deposit via QR or join a match to get started.
              </div>
            ) : (
              <div className="divide-y divide-white/6">
                {transactions.map((tx) => (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          tx.status === 'Rejected'
                            ? 'bg-rose-500/15 text-rose-400'
                            : tx.direction === 'credit'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {tx.direction === 'credit' && tx.status !== 'Rejected' ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{tx.title}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {tx.detail} · {tx.timestamp}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          tx.status === 'Rejected'
                            ? 'text-rose-400'
                            : tx.direction === 'credit'
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {tx.status === 'Rejected'
                          ? 'Rejected'
                          : `${tx.direction === 'credit' ? '+' : '-'}₹${tx.amount.toFixed(2)}`}
                      </p>
                      <p className="text-[11px] text-slate-400">{tx.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ADD COINS / CUSTOM QR DEPOSIT (matches Screenshot 11:17 AM) */}
      {subView === 'add' && (
        <div className="space-y-5">
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-rose-200 leading-relaxed">
              <strong className="font-semibold">IMPORTANT:</strong> Do NOT pay with NMB Bank. Use other banks (NIC Asia, Global IME, Prabhu, Nabil, etc.) or your payment will not be received.
            </p>
          </div>

          {activeQrAmount === null ? (
            <form
              onSubmit={handleGenerateQr}
              className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-5 max-w-xl mx-auto"
            >
              <div className="flex items-center justify-center gap-2">
                <QrCode className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-bold text-white">Instant QR Top Up</h2>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Amount (Top Up Coins)
                </label>
                <input
                  type="number"
                  min={30}
                  max={9999}
                  step="1"
                  required
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="Minimum 110 (Max 9999)"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0D0F20] border border-white/10 text-base font-bold text-white tabular-nums focus:outline-none focus:border-emerald-400"
                />
                <div className="flex flex-wrap gap-2 mt-3">
                  {[30, 110, 240, 430, 840, 1050].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDepositAmount(String(preset))}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold tabular-nums border transition-colors ${
                        depositAmount === String(preset)
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-[#0D0F20] border-white/8 text-slate-300 hover:bg-[#1A1E36]'
                      }`}
                    >
                      {preset} Coins
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
              >
                Generate QR Code
              </button>
            </form>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: User's Exact QR Code + 5-Minute Logo Countdown Ring */}
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="lg:col-span-6 bg-[#131629] border border-white/10 rounded-3xl p-5 sm:p-6 flex flex-col items-center text-center space-y-4"
              >
                {/* 5-Minute Circular Logo Countdown Timer */}
                {(() => {
                  const totalSec = 300;
                  const radius = 34;
                  const circumference = 2 * Math.PI * radius;
                  const ratio = Math.max(0, Math.min(1, qrSecondsLeft / totalSec));
                  const dashOffset = circumference * (1 - ratio);
                  const isExpired = qrSecondsLeft === 0;
                  const isLow = qrSecondsLeft > 0 && qrSecondsLeft <= 60;
                  const ringColor = isExpired
                    ? '#F43F5E'
                    : isLow
                    ? '#F59E0B'
                    : '#10B981';

                  return (
                    <div className="w-full bg-[#0D0F20] border border-white/10 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                          <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                            <circle
                              cx="40"
                              cy="40"
                              r={radius}
                              fill="none"
                              stroke="rgba(255,255,255,0.08)"
                              strokeWidth="5"
                            />
                            <circle
                              cx="40"
                              cy="40"
                              r={radius}
                              fill="none"
                              stroke={ringColor}
                              strokeWidth="5"
                              strokeLinecap="round"
                              strokeDasharray={circumference}
                              strokeDashoffset={dashOffset}
                              style={{ transition: 'stroke-dashoffset 0.85s linear, stroke 0.3s ease' }}
                            />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="w-12 h-12 rounded-full overflow-hidden border border-white/15">
                              <ResilientImage
                                src={APP_ASSETS.logo}
                                alt="NP Gaming Tournament Logo Timer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="text-left">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            5-Minute Deposit Timer
                          </p>
                          <p
                            className={`text-2xl font-bold font-mono tabular-nums ${
                              isExpired
                                ? 'text-rose-400'
                                : isLow
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                            }`}
                          >
                            {formatTimer(qrSecondsLeft).padStart(5, '0')}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {isExpired
                              ? 'QR session expired'
                              : 'Pay & upload screenshot before timer ends'}
                          </p>
                        </div>
                      </div>

                      {isExpired && (
                        <button
                          type="button"
                          onClick={() => setQrSecondsLeft(300)}
                          className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Reset 5:00</span>
                        </button>
                      )}
                    </div>
                  );
                })()}

                <p className="text-base font-bold text-white">Scan to Pay</p>

                <div className="relative bg-white p-3.5 rounded-2xl shadow-lg max-w-[260px] w-full">
                  <ResilientImage
                    src={APP_ASSETS.userQrCode}
                    alt="Merchant Payment QR Code"
                    fallbackTitle="Merchant Payment QR"
                    className={`w-full aspect-square object-contain rounded-lg transition-opacity ${
                      qrSecondsLeft === 0 ? 'opacity-25' : 'opacity-100'
                    }`}
                  />
                  {qrSecondsLeft === 0 && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-black/60 rounded-2xl">
                      <p className="text-sm font-bold text-rose-300">5:00 Timer Expired</p>
                      <button
                        type="button"
                        onClick={() => setQrSecondsLeft(300)}
                        className="mt-2 min-h-[38px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                      >
                        Restart 5:00 QR
                      </button>
                    </div>
                  )}
                </div>

                <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-xl px-4 py-2">
                  <span className="text-sm font-bold text-emerald-300 tabular-nums">
                    Amount: Rs. {activeQrAmount.toFixed(2)}
                  </span>
                </div>

                <p className="text-xs text-slate-300 max-w-sm">
                  Scan using any FonePay / Mobile Banking app, then upload your payment screenshot on the right for admin approval.
                </p>

                <div className="w-full bg-[#0D0F20] border border-white/8 rounded-2xl p-3.5 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Status:</span>
                  <span className="font-semibold text-amber-300">
                    {qrSecondsLeft === 0 ? 'TIMER EXPIRED' : 'WAITING FOR PROOF'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveQrAmount(null);
                    onCancelQrDeposit();
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-sm font-semibold"
                >
                  Cancel Payment
                </button>
              </motion.div>

              {/* Right: Upload Screenshot Proof */}
              <form
                onSubmit={handleSubmitQrProof}
                className="lg:col-span-6 bg-[#131629] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center gap-2.5">
                  <Camera className="w-5 h-5 text-indigo-400" />
                  <div>
                    <h3 className="text-base font-bold text-white">Upload Payment Screenshot Proof</h3>
                    <p className="text-xs text-slate-400">
                      Admin will inspect your screenshot and mark it Success or Rejected
                    </p>
                  </div>
                </div>

                <label className="block border-2 border-dashed border-white/15 hover:border-indigo-400/60 rounded-2xl p-4 text-center cursor-pointer bg-[#0D0F20]">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileRead(e.target.files?.[0], setQrProofFile)}
                  />
                  {qrProofFile ? (
                    <div className="space-y-2">
                      <img
                        src={qrProofFile.dataUrl}
                        alt="Uploaded payment proof preview"
                        className="max-h-48 mx-auto rounded-xl object-contain"
                      />
                      <p className="text-xs text-emerald-300 font-medium truncate">
                        {qrProofFile.name} (Tap to replace)
                      </p>
                    </div>
                  ) : (
                    <div className="py-5 space-y-2">
                      <Upload className="w-7 h-7 text-indigo-400 mx-auto" />
                      <p className="text-sm font-medium text-white">
                        Select payment screenshot
                      </p>
                      <p className="text-xs text-slate-400">PNG, JPG, WebP supported</p>
                    </div>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={!qrProofFile || qrSubmitting || qrSecondsLeft === 0}
                  className={`w-full min-h-[48px] rounded-xl font-semibold text-sm transition-colors ${
                    qrProofFile && !qrSubmitting && qrSecondsLeft > 0
                      ? 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
                      : 'bg-white/5 text-slate-500 border border-white/8 cursor-not-allowed'
                  }`}
                >
                  {qrSecondsLeft === 0
                    ? 'Timer Expired — Restart 5:00 QR'
                    : qrSubmitting
                    ? 'Submitting...'
                    : 'Submit Payment Proof'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* WITHDRAW VIEW (Minimum 100 Coins · Strictly Game Winnings Only) */}
      {subView === 'withdraw' && (() => {
        const parsedWithdraw = parseFloat(withdrawAmount || '0');
        const isBelowMin = withdrawAmount !== '' && (Number.isNaN(parsedWithdraw) || parsedWithdraw < 100);
        const isAboveWinning = withdrawAmount !== '' && !Number.isNaN(parsedWithdraw) && parsedWithdraw > winningBalance;
        const canSubmitWithdraw =
          withdrawMobile.trim().length === 10 &&
          !Number.isNaN(parsedWithdraw) &&
          parsedWithdraw >= 100 &&
          parsedWithdraw <= winningBalance;

        return (
          <form
            onSubmit={handleWithdrawSubmit}
            className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-5 max-w-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Wallet className="w-5 h-5 text-indigo-400" />
                <h2 className="text-lg font-bold text-white">Withdraw</h2>
              </div>
              <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-bold text-emerald-300 tabular-nums">
                Winning Balance: ₹{winningBalance.toFixed(2)}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Mobile No * (Must be exactly 10 digits)
              </label>
              <input
                type="tel"
                maxLength={10}
                required
                value={withdrawMobile}
                onChange={(e) => setWithdrawMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 10 digit mobile number"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-400">
                  Withdrawal Amount (Minimum 100 Coins)
                </label>
                {winningBalance >= 100 && (
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(winningBalance.toFixed(2))}
                    className="text-[11px] font-bold text-indigo-300 hover:text-white"
                  >
                    Use All Winning (₹{winningBalance.toFixed(2)})
                  </button>
                )}
              </div>
              <input
                type="number"
                min={100}
                step="0.01"
                required
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="Minimum 100 Coins (Lucky Draw · Tap-Tap · FF)"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white tabular-nums"
              />
              {isBelowMin && (
                <p className="text-xs text-rose-400 mt-1.5">
                  Minimum withdrawal is 100 Coins.
                </p>
              )}
              {isAboveWinning && (
                <p className="text-xs text-rose-400 mt-1.5">
                  Exceeds your Winning balance (₹{winningBalance.toFixed(2)}). Only coins earned from Lucky Draw, Tap-Tap, and FF Tournament can be withdrawn.
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-slate-400 mb-2">Withdraw to</p>
              <div className="grid grid-cols-2 gap-3">
                {(['Esewa', 'Khalti'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setWithdrawMethod(method)}
                    className={`min-h-[48px] px-4 rounded-xl border text-sm font-semibold transition-colors ${
                      withdrawMethod === method
                        ? 'bg-[#211E4D] border-[#6D5DF6] text-white'
                        : 'bg-[#0D0F20] border-white/8 text-slate-300'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!canSubmitWithdraw}
              className={`w-full min-h-[48px] rounded-xl font-semibold text-sm transition-colors ${
                canSubmitWithdraw
                  ? 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
                  : 'bg-white/5 text-slate-500 border border-white/8 cursor-not-allowed'
              }`}
            >
              Withdraw
            </button>

            <div className="bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-3 text-xs text-rose-300 leading-relaxed">
              NOTE: Minimum withdrawal is <strong>100 Coins</strong>. Only coins earned from{' '}
              <strong>Lucky Draw, Tap-Tap, and FF Tournament</strong> can be withdrawn — Deposit
              coins cannot be withdrawn.
            </div>
          </form>
        );
      })()}

      {/* BALANCE TRANSFER VIEW (Send coins to another joined player) */}
      {subView === 'transfer' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const parsedAmt = Number(transferAmount);
            if (!Number.isFinite(parsedAmt) || parsedAmt < 1) return;
            setTransferBusy(true);
            const ok = await onTransferBalance({
              toUserId: transferRecipientId || undefined,
              toIdentifier: transferRecipientId ? undefined : transferIdentifier.trim(),
              amount: parsedAmt,
              walletSource: transferSource,
              note: transferNote.trim() || undefined,
            });
            setTransferBusy(false);
            if (ok) {
              setTransferAmount('');
              setTransferNote('');
              setSubView('overview');
            }
          }}
          className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-5 max-w-xl mx-auto"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Send className="w-5 h-5 text-emerald-400" />
                <span>Transfer Balance to Player</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Send coins instantly to any joined player&apos;s wallet
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-400">Available ({transferSource})</p>
              <p className="text-sm font-bold text-amber-300 tabular-nums">
                ₹{(transferSource === 'winning' ? winningBalance : depositBalance).toFixed(2)}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Select Joined Player (Optional quick pick)
            </label>
            <select
              value={transferRecipientId}
              onChange={(e) => {
                setTransferRecipientId(e.target.value);
                if (e.target.value) {
                  setTransferIdentifier('');
                }
              }}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
            >
              <option value="">-- Choose joined user or type below --</option>
              {messengerContacts.map((c) => (
                <option key={c.id} value={c.id}>
                  @{c.username} {c.ign ? `(${c.ign})` : ''} · {c.isOnline ? 'Online' : 'Offline'}
                </option>
              ))}
            </select>
          </div>

          {!transferRecipientId && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Or Enter Recipient Username / Mobile / Email *
              </label>
              <input
                type="text"
                required={!transferRecipientId}
                value={transferIdentifier}
                onChange={(e) => setTransferIdentifier(e.target.value)}
                placeholder="e.g. player_name or 98XXXXXXXX"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
              />
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-slate-300 mb-2">Send From Wallet</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTransferSource('deposit')}
                className={`min-h-[48px] px-3 rounded-xl border text-xs font-bold flex flex-col items-center justify-center ${
                  transferSource === 'deposit'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#0D0F20] border-white/10 text-slate-300'
                }`}
              >
                <span>Deposit Balance</span>
                <span className="font-mono text-[11px] tabular-nums">₹{depositBalance.toFixed(2)}</span>
              </button>
              <button
                type="button"
                onClick={() => setTransferSource('winning')}
                className={`min-h-[48px] px-3 rounded-xl border text-xs font-bold flex flex-col items-center justify-center ${
                  transferSource === 'winning'
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-100'
                    : 'bg-[#0D0F20] border-white/10 text-slate-300'
                }`}
              >
                <span>Winning Balance</span>
                <span className="font-mono text-[11px] tabular-nums">₹{winningBalance.toFixed(2)}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Amount to Transfer (Min ₹1.00) *
            </label>
            <input
              type="number"
              min={1}
              max={transferSource === 'winning' ? winningBalance : depositBalance}
              step="0.01"
              required
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              placeholder="Enter coins amount"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-base font-bold text-white tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Note (Optional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="e.g. Duo match entry coins"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={
              transferBusy ||
              (!transferRecipientId && !transferIdentifier.trim()) ||
              !transferAmount ||
              Number(transferAmount) < 1 ||
              Number(transferAmount) > (transferSource === 'winning' ? winningBalance : depositBalance)
            }
            className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{transferBusy ? 'TRANSFERRING...' : 'SEND COINS NOW'}</span>
          </button>

          <p className="text-[11px] text-slate-400 text-center">
            Coins transfer instantly and are credited to the recipient&apos;s Deposit Balance for matches &amp; top-ups.
          </p>
        </form>
      )}

      {/* USER PROOFS VIEW */}
      {subView === 'proofs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleStandaloneProofSubmit}
            className="lg:col-span-5 bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <Camera className="w-5 h-5 text-indigo-400" />
              <h2 className="text-base font-bold text-white">Upload Screenshot Proof</h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['Payment Deposit', 'Match Winning'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setProofCategory(cat)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    proofCategory === cat
                      ? 'bg-[#6D5DF6] border-[#8375FF] text-white'
                      : 'bg-[#0D0F20] border-white/8 text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <label className="block border-2 border-dashed border-white/15 hover:border-indigo-400/60 rounded-2xl p-4 text-center cursor-pointer bg-[#0D0F20]">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileRead(e.target.files?.[0], setProofPreview)}
              />
              {proofPreview ? (
                <div className="space-y-2">
                  <img
                    src={proofPreview.dataUrl}
                    alt="Proof upload preview"
                    className="max-h-44 mx-auto rounded-xl object-contain"
                  />
                  <p className="text-xs text-emerald-300 truncate">{proofPreview.name}</p>
                </div>
              ) : (
                <div className="py-5 space-y-2">
                  <Upload className="w-7 h-7 text-indigo-400 mx-auto" />
                  <p className="text-sm font-medium text-white">Select Screenshot Image</p>
                  <p className="text-xs text-slate-400">JPG, PNG, or WebP from your device</p>
                </div>
              )}
            </label>

            <button
              type="submit"
              disabled={!proofPreview || proofSubmitting}
              className={`w-full min-h-[46px] rounded-xl font-semibold text-sm ${
                proofPreview && !proofSubmitting
                  ? 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
                  : 'bg-white/5 text-slate-500 border border-white/8 cursor-not-allowed'
              }`}
            >
              {proofSubmitting ? 'Submitting...' : 'Submit Screenshot Proof'}
            </button>
          </form>

          {/* Submitted Proofs Status List */}
          <div className="lg:col-span-7 bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">My Submitted Proofs</h2>
              <span className="text-xs text-slate-400 tabular-nums">{proofs.length} total</span>
            </div>

            {proofs.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No screenshot proofs submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {proofs.map((proof) => (
                  <div
                    key={proof.id}
                    className="bg-[#0D0F20] border border-white/8 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxProof(proof)}
                      className="relative w-full sm:w-20 h-28 sm:h-20 rounded-xl overflow-hidden border border-white/10 shrink-0 group"
                    >
                      <img
                        src={proof.imageDataUrl}
                        alt={proof.fileName}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Eye className="w-5 h-5 text-white" />
                      </div>
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-indigo-300">
                          {proof.category}
                        </span>
                        <span
                          className={`text-xs font-bold flex items-center gap-1 ${
                            proof.status === 'Success'
                              ? 'text-emerald-400'
                              : proof.status === 'Rejected'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {proof.status === 'Success' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : proof.status === 'Rejected' ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {proof.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-white truncate">
                        {proof.referenceId} · {proof.amountLabel}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {proof.notes} · {proof.submittedAt}
                      </p>
                      {proof.adminNote && (
                        <p className="text-xs text-slate-300">Note: {proof.adminNote}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADMIN / THIRD ADMIN PANEL */}
      {subView === 'admin' && isAdmin && (
        <div className="bg-[#131629] border border-emerald-500/25 rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/8">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-emerald-400" />
              <div>
                <h2 className="text-base font-bold text-white">
                  {isMainAdmin
                    ? 'Main Admin Panel (Monitor, Third Admins, Proofs & Rooms)'
                    : 'Third Admin Panel (Top-Up & FreeFire Room ID/PW Only)'}
                </h2>
                <p className="text-xs text-slate-400">
                  {isMainAdmin
                    ? 'Main Owner: sagartmagar05@gmail.com · Full administrative access'
                    : 'Restricted Third Admin · Permitted ONLY for Top-Up & Room ID/Password publishing'}
                </p>
              </div>
            </div>
            {isAdminUnlocked && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRefreshAdminProofs}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                >
                  Refresh Queue
                </button>
                <button
                  type="button"
                  onClick={onLockAdmin}
                  className="min-h-[40px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-200 flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Panel</span>
                </button>
              </div>
            )}
          </div>

          {!isAdminUnlocked ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUnlockLoading(true);
                const ok = await onUnlockAdmin(unlockPw);
                setUnlockLoading(false);
                if (ok) {
                  setUnlockPw('');
                }
              }}
              className="max-w-md mx-auto bg-[#0D0F20] border border-amber-400/25 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {isMainAdmin
                      ? 'Enter Admin Password to Unlock'
                      : 'Third Admin Unlock (Top-Up & Room Only)'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isMainAdmin
                      ? 'Required before managing Third Admins, proofs, rooms, or settings'
                      : 'Enter your account password to unlock Top-Up tools & FreeFire Room ID/PW'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  {isMainAdmin ? 'Admin Password *' : 'Your Account Password *'}
                </label>
                <input
                  type="password"
                  required
                  value={unlockPw}
                  onChange={(e) => setUnlockPw(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#131629] border border-white/10 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={unlockLoading}
                className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
              >
                {unlockLoading
                  ? 'VERIFYING...'
                  : isMainAdmin
                  ? 'UNLOCK MAIN ADMIN PANEL'
                  : 'UNLOCK TOP-UP & ROOM PANEL'}
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              {!isMainAdmin && (
                <div className="bg-amber-500/10 border border-amber-400/35 rounded-2xl p-4 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs text-amber-100">
                    <p className="font-bold text-amber-200">
                      Third Admin (Limited Access Active)
                    </p>
                    <p className="text-amber-100/85 leading-relaxed">
                      You can ONLY perform <strong>Top-Up</strong> (credit Deposit Coins, deliver Diamond Top-Up Orders, review QR Deposit proofs) and publish <strong>FreeFire Room ID &amp; Password</strong>. Match Winning payouts, user monitoring, UID verification, WhatsApp support link, and admin roles are strictly locked to Main Admin.
                    </p>
                  </div>
                </div>
              )}

              {/* MAIN ADMIN ONLY: App Joined, Online, Offline & Match Joined Monitor */}
              {isMainAdmin && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-[#0D0F20] border border-sky-400/35 rounded-2xl p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-sky-300 uppercase">
                          Joined in App
                        </span>
                        <Users className="w-4 h-4 text-sky-300" />
                      </div>
                    <p className="text-2xl font-bold text-white tabular-nums mt-1">
                      {adminOverview?.totalRegisteredUsers ?? 1}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Total registered accounts
                    </p>
                  </div>

                  <div className="bg-[#0D0F20] border border-emerald-500/35 rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-300 uppercase">
                        Online Now
                      </span>
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    </div>
                    <p className="text-2xl font-bold text-white tabular-nums mt-1">
                      {adminOverview?.onlineCount ?? 1}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Active in app right now
                    </p>
                  </div>

                  <div className="bg-[#0D0F20] border border-rose-400/35 rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-rose-300 uppercase">
                        Offline Now
                      </span>
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                    </div>
                    <p className="text-2xl font-bold text-white tabular-nums mt-1">
                      {adminOverview?.offlineCount ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Inactive / logged out
                    </p>
                  </div>

                  <div className="bg-[#0D0F20] border border-indigo-400/35 rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-300 uppercase">
                        Match Joined
                      </span>
                      <UserCheck className="w-4 h-4 text-indigo-300" />
                    </div>
                    <p className="text-2xl font-bold text-white tabular-nums mt-1">
                      {adminOverview?.totalJoinedEntries ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Unique Players: {adminOverview?.uniqueJoinedUsers ?? 0} · UIDs:{' '}
                      {adminOverview?.verifiedProfiles?.length ?? 0}
                    </p>
                  </div>
                </div>

                {/* Live Online Users, Offline Users & Joined Players Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="bg-[#0D0F20] border border-white/10 rounded-2xl p-4 space-y-3">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>Online Users ({adminOverview?.onlineCount ?? 0})</span>
                    </h3>
                    {!adminOverview?.onlineUsers || adminOverview.onlineUsers.length === 0 ? (
                      <p className="text-xs text-slate-400">No active sessions detected right now.</p>
                    ) : (
                      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                        {adminOverview.onlineUsers.map((u) => (
                          <div
                            key={u.userId}
                            className="flex items-center justify-between gap-2 bg-[#131629] border border-white/8 rounded-xl px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-white truncate">@{u.username}</p>
                                {u.isSubAdmin && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[9px] font-bold shrink-0">
                                    THIRD ADMIN
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                            </div>
                            <div className="text-right shrink-0 flex flex-col items-end gap-1">
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-bold uppercase">
                                {u.currentTab}
                              </span>
                              {u.isSubAdmin ? (
                                <button
                                  type="button"
                                  disabled={removeAdminBusy === u.email}
                                  onClick={async () => {
                                    setRemoveAdminBusy(u.email);
                                    await onRemoveSubAdmin(u.email, 'Removed from Online Monitor');
                                    setRemoveAdminBusy(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[10px] font-bold"
                                >
                                  {removeAdminBusy === u.email ? 'Removing...' : 'Remove Admin'}
                                </button>
                              ) : (
                                <p className="text-[10px] text-slate-500 tabular-nums">
                                  {u.lastSeenAgoSec}s ago
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-[#0D0F20] border border-white/10 rounded-2xl p-4 space-y-3">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-slate-500" />
                      <span>Offline Users ({adminOverview?.offlineCount ?? 0})</span>
                    </h3>
                      {!adminOverview?.offlineUsers || adminOverview.offlineUsers.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          All registered users are currently online.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                          {adminOverview.offlineUsers.map((u) => (
                            <div
                              key={u.userId}
                              className="flex items-center justify-between gap-2 bg-[#131629] border border-white/8 rounded-xl px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-bold text-slate-200 truncate">@{u.username}</p>
                                  {u.isSubAdmin && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[9px] font-bold shrink-0">
                                      THIRD ADMIN
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                              </div>
                              <div className="text-right shrink-0 flex flex-col items-end gap-1">
                                <span className="px-2 py-0.5 rounded-lg bg-slate-500/20 text-slate-300 text-[10px] font-bold">
                                  {u.lastActiveLabel}
                                </span>
                                {u.isSubAdmin ? (
                                  <button
                                    type="button"
                                    disabled={removeAdminBusy === u.email}
                                    onClick={async () => {
                                      setRemoveAdminBusy(u.email);
                                      await onRemoveSubAdmin(u.email, 'Removed from Offline Monitor');
                                      setRemoveAdminBusy(null);
                                    }}
                                    className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[10px] font-bold"
                                  >
                                    {removeAdminBusy === u.email ? 'Removing...' : 'Remove Admin'}
                                  </button>
                                ) : (
                                  <p className="text-[10px] text-slate-500 tabular-nums">
                                    {u.joinedMatchesCount} match(es)
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-[#0D0F20] border border-white/10 rounded-2xl p-4 space-y-3">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-indigo-400" />
                        <span>
                          Joined Players by Match ({adminOverview?.totalJoinedEntries ?? 0})
                        </span>
                      </h3>
                      {!adminOverview?.joinedByMatch || adminOverview.joinedByMatch.length === 0 ? (
                        <p className="text-xs text-slate-400">No players have joined any match yet.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                        {adminOverview.joinedByMatch.map((group) => (
                          <div
                            key={group.matchId}
                            className="bg-[#131629] border border-white/8 rounded-xl p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs font-bold text-indigo-300">
                              <span>Match #{group.matchId}</span>
                              <span className="tabular-nums">{group.count} joined</span>
                            </div>
                            <div className="space-y-1">
                              {group.players.map((p) => (
                                <div
                                  key={`${p.matchId}-${p.userId}`}
                                  className="flex items-center justify-between text-[11px] text-slate-300 border-t border-white/5 pt-1"
                                >
                                  <span className="truncate">
                                    <strong className="text-white">#{p.slotNumber}</strong> {p.playerIgn} (UID {p.playerUid} · Lv.{p.playerLevel})
                                  </span>
                                  <span className="text-slate-400 shrink-0 ml-2">
                                    @{p.username}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                  {/* MAIN ADMIN ONLY: Live Player Elimination + Auto Per-Kill Balance + Voice Broadcast */}
                  {onAdminEliminatePlayer && (
                    <div className="bg-[#0D0F20] border border-rose-500/35 rounded-2xl p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <Skull className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <h3 className="text-sm font-bold text-white">
                            Live Match Eliminations &amp; Auto Per-Kill Coins
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            Eliminate a player to remove them from the 1–48 match border, broadcast Voice + Sound Alert to all players, and optionally auto-credit Per-Kill balance to the Killer.
                          </p>
                        </div>
                      </div>

                      {!adminOverview?.joinedByMatch || adminOverview.joinedByMatch.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Players who join tournaments appear here for live elimination &amp; instant kill rewards.
                        </p>
                      ) : (() => {
                        const selectedGroup =
                          adminOverview.joinedByMatch.find((g) => g.matchId === elimMatchId) ||
                          adminOverview.joinedByMatch[0];
                        const activePlayers = selectedGroup?.players || [];
                        const effectiveElimId = activePlayers.some(
                          (p) => p.userId === elimPlayerId
                        )
                          ? elimPlayerId
                          : activePlayers[0]?.userId || '';
                        const matchDef = INITIAL_MATCHES.find(
                          (m) => m.id === selectedGroup.matchId
                        );
                        const perKillVal = matchDef?.perKill ?? 10;
                        const killsNum = Math.max(1, Math.floor(Number(elimKillsDelta) || 1));

                        return (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!selectedGroup || !effectiveElimId) return;
                              setElimBusy(true);
                              const ok = await onAdminEliminatePlayer({
                                matchId: selectedGroup.matchId,
                                eliminatedUserId: effectiveElimId,
                                killerUserId:
                                  elimKillerId && elimKillerId !== effectiveElimId
                                    ? elimKillerId
                                    : undefined,
                                killsDelta:
                                  elimKillerId && elimKillerId !== effectiveElimId
                                    ? killsNum
                                    : undefined,
                              });
                              setElimBusy(false);
                              if (ok) {
                                setElimPlayerId('');
                                setElimKillerId('');
                              }
                            }}
                            className="grid grid-cols-1 sm:grid-cols-4 gap-2"
                          >
                            <select
                              value={selectedGroup.matchId}
                              onChange={(e) => {
                                setElimMatchId(e.target.value);
                                setElimPlayerId('');
                                setElimKillerId('');
                              }}
                              className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                            >
                              {adminOverview.joinedByMatch.map((g) => (
                                <option key={g.matchId} value={g.matchId}>
                                  Match #{g.matchId} ({g.count} active)
                                </option>
                              ))}
                            </select>

                            <select
                              value={effectiveElimId}
                              onChange={(e) => setElimPlayerId(e.target.value)}
                              className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-rose-500/35 text-xs text-rose-200"
                            >
                              {activePlayers.map((p) => (
                                <option key={p.userId} value={p.userId}>
                                  Eliminate: #{p.slotNumber} {p.playerIgn} (@{p.username})
                                </option>
                              ))}
                            </select>

                            <select
                              value={elimKillerId}
                              onChange={(e) => setElimKillerId(e.target.value)}
                              className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-emerald-500/35 text-xs text-emerald-200"
                            >
                              <option value="">No Killer Credit (Out Only)</option>
                              {activePlayers
                                .filter((p) => p.userId !== effectiveElimId)
                                .map((p) => (
                                  <option key={p.userId} value={p.userId}>
                                    Killer: {p.playerIgn} (@{p.username})
                                  </option>
                                ))}
                            </select>

                            <div className="flex gap-2">
                              {elimKillerId && (
                                <input
                                  type="number"
                                  min={1}
                                  max={48}
                                  value={elimKillsDelta}
                                  onChange={(e) => setElimKillsDelta(e.target.value)}
                                  title="Kills count"
                                  className="w-16 min-h-[40px] px-2 rounded-xl bg-[#131629] border border-emerald-500/35 text-xs text-white font-mono text-center"
                                />
                              )}
                              <button
                                type="submit"
                                disabled={elimBusy || !effectiveElimId}
                                className="flex-1 min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold disabled:opacity-50"
                              >
                                {elimBusy
                                  ? 'Processing...'
                                  : elimKillerId
                                  ? `Eliminate (+₹${(killsNum * perKillVal).toFixed(0)})`
                                  : 'Eliminate Player'}
                              </button>
                            </div>
                          </form>
                        );
                      })()}
                    </div>
                  )}

                  {/* MAIN ADMIN ONLY: Third Admin (Add or Remove Admin by Gmail) Manager */}
                  <div className="bg-[#0D0F20] border border-emerald-400/30 rounded-2xl p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-emerald-400" />
                        <div>
                          <h3 className="text-sm font-bold text-white">
                            Third Admins — Add or Remove Admin (By Gmail)
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            Assigned Gmail accounts can ONLY handle Top-Ups &amp; FreeFire Room ID/PW. If any Third Admin makes a mistake, remove them immediately below to revoke all admin access.
                          </p>
                        </div>
                      </div>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!subAdminEmail.trim()) return;
                        setSubAdminBusy(true);
                        const ok = await onAddSubAdmin(subAdminEmail.trim(), subAdminNote.trim() || undefined);
                        setSubAdminBusy(false);
                        if (ok) {
                          setSubAdminEmail('');
                          setSubAdminNote('');
                        }
                      }}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                    >
                      <div className="relative">
                        <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          required
                          value={subAdminEmail}
                          onChange={(e) => setSubAdminEmail(e.target.value)}
                          placeholder="helper@gmail.com *"
                          className="w-full min-h-[40px] pl-8 pr-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                        />
                      </div>
                      <input
                        type="text"
                        value={subAdminNote}
                        onChange={(e) => setSubAdminNote(e.target.value)}
                        placeholder="Role note (optional, e.g. Room & TopUp Staff)"
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={subAdminBusy}
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{subAdminBusy ? 'Adding...' : 'Add Third Admin'}</span>
                      </button>
                    </form>

                    {adminOverview?.subAdmins && adminOverview.subAdmins.length > 0 ? (
                      <div className="space-y-2.5 pt-2 border-t border-white/8">
                        <p className="text-[11px] font-semibold text-emerald-300">
                          Active Third Admins ({adminOverview.subAdmins.length}) — Click Remove Admin if they made a mistake:
                        </p>
                        {adminOverview.subAdmins.map((sa) => {
                          const isConfirming = confirmRemoveEmail === sa.email;
                          const isBusy = removeAdminBusy === sa.email;
                          return (
                            <div
                              key={sa.normalizedEmail}
                              className="bg-[#131629] border border-white/10 rounded-xl p-3 space-y-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-white">{sa.email}</span>
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                        sa.registered
                                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                                          : 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                                      }`}
                                    >
                                      {sa.registered
                                        ? `Active (@${sa.username || 'user'})`
                                        : 'Pending Signup'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-400">
                                    {sa.note || 'Top-Up & Room ID/PW Only'} · Added {sa.addedAt}
                                  </p>
                                </div>

                                {!isConfirming && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmRemoveEmail(sa.email);
                                      setRemoveReasonInput('');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-[11px] font-bold flex items-center gap-1.5 shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove Admin</span>
                                  </button>
                                )}
                              </div>

                              {isConfirming && (
                                <div className="bg-[#0D0F20] border border-rose-500/35 rounded-xl p-3 space-y-2">
                                  <p className="text-[11px] font-bold text-rose-200">
                                    Confirm removing Third Admin ({sa.email})? They will immediately lose Top-Up &amp; Room ID/PW access.
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {['Made a mistake', 'Wrong Room ID/PW', 'Misuse / Violation'].map((preset) => (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setRemoveReasonInput(preset)}
                                        className={`px-2 py-1 rounded-md text-[10px] font-semibold border ${
                                          removeReasonInput === preset
                                            ? 'bg-rose-500/30 border-rose-400 text-white'
                                            : 'bg-[#131629] border-white/10 text-slate-300 hover:text-white'
                                        }`}
                                      >
                                        {preset}
                                      </button>
                                    ))}
                                  </div>
                                  <input
                                    type="text"
                                    value={removeReasonInput}
                                    onChange={(e) => setRemoveReasonInput(e.target.value)}
                                    placeholder="Reason for removing (optional, e.g. Mistake in Room/Top-Up)"
                                    className="w-full min-h-[36px] px-3 rounded-lg bg-[#131629] border border-white/10 text-xs text-white"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={async () => {
                                        setRemoveAdminBusy(sa.email);
                                        const ok = await onRemoveSubAdmin(
                                          sa.email,
                                          removeReasonInput.trim() || undefined
                                        );
                                        setRemoveAdminBusy(null);
                                        if (ok) {
                                          setConfirmRemoveEmail(null);
                                          setRemoveReasonInput('');
                                        }
                                      }}
                                      className="flex-1 min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                                    >
                                      {isBusy ? 'Removing...' : 'Confirm Remove Admin'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => {
                                        setConfirmRemoveEmail(null);
                                        setRemoveReasonInput('');
                                      }}
                                      className="px-3 min-h-[36px] rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Quick Remove Admin by Gmail */}
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!directRemoveEmail.trim()) return;
                            setDirectRemoveBusy(true);
                            const ok = await onRemoveSubAdmin(
                              directRemoveEmail.trim(),
                              directRemoveReason.trim() || undefined
                            );
                            setDirectRemoveBusy(false);
                            if (ok) {
                              setDirectRemoveEmail('');
                              setDirectRemoveReason('');
                            }
                          }}
                          className="bg-rose-500/8 border border-rose-500/25 rounded-xl p-3 space-y-2"
                        >
                          <p className="text-[11px] font-bold text-rose-200 flex items-center gap-1.5">
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove Admin by Gmail</span>
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="email"
                              required
                              value={directRemoveEmail}
                              onChange={(e) => setDirectRemoveEmail(e.target.value)}
                              placeholder="Enter Third Admin Gmail *"
                              className="w-full min-h-[38px] px-3 rounded-lg bg-[#131629] border border-white/10 text-xs text-white"
                            />
                            <input
                              type="text"
                              value={directRemoveReason}
                              onChange={(e) => setDirectRemoveReason(e.target.value)}
                              placeholder="Reason (optional, e.g. Made mistake)"
                              className="w-full min-h-[38px] px-3 rounded-lg bg-[#131629] border border-white/10 text-xs text-white"
                            />
                            <button
                              type="submit"
                              disabled={directRemoveBusy}
                              className="min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{directRemoveBusy ? 'Removing...' : 'Remove Admin'}</span>
                            </button>
                          </div>
                        </form>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 pt-1">
                        No Third Admins assigned yet. Add a staff Gmail above to grant Top-Up &amp; Room ID/PW access only.
                      </p>
                    )}

                    {/* Revoked / Removed Admins History */}
                    {adminOverview?.revokedSubAdmins && adminOverview.revokedSubAdmins.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-white/8">
                        <p className="text-[11px] font-semibold text-rose-300">
                          Removed / Revoked Admin History ({adminOverview.revokedSubAdmins.length})
                        </p>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {adminOverview.revokedSubAdmins.map((ra, idx) => {
                            const isActiveNow = adminOverview.subAdmins?.some(
                              (s) => s.normalizedEmail === ra.normalizedEmail
                            );
                            return (
                              <div
                                key={`${ra.normalizedEmail}-${ra.removedAt}-${idx}`}
                                className="bg-[#131629]/70 border border-rose-500/20 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-200 truncate">
                                    {ra.email} {ra.username ? `(@${ra.username})` : ''}
                                  </p>
                                  <p className="text-[10px] text-slate-400">
                                    Reason: {ra.reason || 'Removed by Main Admin'} · {ra.removedAt}
                                  </p>
                                </div>
                                {!isActiveNow && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onAddSubAdmin(ra.email, 'Re-added by Main Admin')
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/30 text-emerald-200 text-[10px] font-bold shrink-0"
                                  >
                                    Re-Add Admin
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* MAIN ADMIN ONLY: Per-Account Referral Tracking & Joined Users List */}
                  {(() => {
                    const report = adminOverview?.referralReport;
                    const query = referralSearch.trim().toLowerCase();
                    const allAccounts = report?.accounts || [];
                    const filteredAccounts = allAccounts.filter((acc) => {
                      if (!showAllReferralAccounts && !query && acc.referredCount === 0) {
                        return false;
                      }
                      if (!query) return true;
                      const accMatch =
                        acc.username.toLowerCase().includes(query) ||
                        acc.email.toLowerCase().includes(query) ||
                        acc.ownReferralCode.toLowerCase().includes(query);
                      const childMatch = acc.referredUsers.some(
                        (u) =>
                          u.username.toLowerCase().includes(query) ||
                          u.email.toLowerCase().includes(query) ||
                          u.uid.toLowerCase().includes(query) ||
                          u.ign.toLowerCase().includes(query) ||
                          u.referredByCode.toLowerCase().includes(query)
                      );
                      return accMatch || childMatch;
                    });
                    const unmatched = (report?.unmatchedCodes || []).filter((grp) => {
                      if (!query) return true;
                      return (
                        grp.code.toLowerCase().includes(query) ||
                        grp.referredUsers.some(
                          (u) =>
                            u.username.toLowerCase().includes(query) ||
                            u.email.toLowerCase().includes(query) ||
                            u.uid.toLowerCase().includes(query)
                        )
                      );
                    });

                    return (
                      <div className="bg-[#0D0F20] border border-cyan-400/30 rounded-2xl p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Share2 className="w-4 h-4 text-cyan-400 shrink-0" />
                            <div>
                              <h3 className="text-sm font-bold text-white">
                                Referral Tracking by Account (Main Admin Only)
                              </h3>
                              <p className="text-[11px] text-slate-400">
                                See how many users joined from each account&apos;s referral code and inspect every referred player. Hidden from players &amp; Third Admins.
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Summary Stats */}
                        <div className="grid grid-cols-3 gap-2">
                          <div className="bg-[#131629] border border-white/10 rounded-xl p-2.5 text-center">
                            <p className="text-lg font-bold text-white tabular-nums">
                              {report?.totalAccounts ?? 0}
                            </p>
                            <p className="text-[10px] text-slate-400">Total Accounts</p>
                          </div>
                          <div className="bg-[#131629] border border-cyan-500/25 rounded-xl p-2.5 text-center">
                            <p className="text-lg font-bold text-cyan-300 tabular-nums">
                              {report?.totalReferredUsers ?? 0}
                            </p>
                            <p className="text-[10px] text-slate-400">Joined via Referral</p>
                          </div>
                          <div className="bg-[#131629] border border-emerald-500/25 rounded-xl p-2.5 text-center">
                            <p className="text-lg font-bold text-emerald-300 tabular-nums">
                              {report?.activeReferrerAccounts ?? 0}
                            </p>
                            <p className="text-[10px] text-slate-400">Referring Accounts</p>
                          </div>
                        </div>

                        {/* Search & Filter */}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={referralSearch}
                              onChange={(e) => setReferralSearch(e.target.value)}
                              placeholder="Search account, Gmail, code, or joined user..."
                              className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                            />
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setShowAllReferralAccounts(false)}
                              className={`px-3 min-h-[38px] rounded-xl text-xs font-bold border ${
                                !showAllReferralAccounts
                                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                                  : 'bg-[#131629] border-white/10 text-slate-400 hover:text-white'
                              }`}
                            >
                              With Referrals ({report?.activeReferrerAccounts ?? 0})
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowAllReferralAccounts(true)}
                              className={`px-3 min-h-[38px] rounded-xl text-xs font-bold border ${
                                showAllReferralAccounts
                                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                                  : 'bg-[#131629] border-white/10 text-slate-400 hover:text-white'
                              }`}
                            >
                              All Accounts ({allAccounts.length})
                            </button>
                          </div>
                        </div>

                        {/* Account Referral Cards */}
                        {filteredAccounts.length === 0 ? (
                          <p className="text-xs text-slate-400 bg-[#131629] border border-white/8 rounded-xl p-3">
                            {query
                              ? 'No matching account or referred user found.'
                              : 'No accounts have referred joined users yet. Switch to "All Accounts" to view every user’s shareable referral code.'}
                          </p>
                        ) : (
                          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                            {filteredAccounts.map((acc) => {
                              const isExpanded =
                                expandedReferrerIds[acc.userId] ?? acc.referredCount > 0;
                              return (
                                <div
                                  key={acc.userId}
                                  className="bg-[#131629] border border-white/10 rounded-xl p-3 space-y-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedReferrerIds((prev) => ({
                                        ...prev,
                                        [acc.userId]: !isExpanded,
                                      }))
                                    }
                                    className="w-full flex flex-wrap items-center justify-between gap-2 text-left"
                                  >
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-xs font-bold text-white">
                                          @{acc.username}
                                        </span>
                                        {acc.isMainAdmin && (
                                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold">
                                            MAIN OWNER
                                          </span>
                                        )}
                                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[10px] font-mono font-bold">
                                          Code: {acc.ownReferralCode}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-400 truncate">
                                        {acc.email}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums ${
                                          acc.referredCount > 0
                                            ? 'bg-emerald-500/20 border border-emerald-400/35 text-emerald-200'
                                            : 'bg-white/5 border border-white/10 text-slate-400'
                                        }`}
                                      >
                                        {acc.referredCount} Joined
                                      </span>
                                      {isExpanded ? (
                                        <ChevronUp className="w-4 h-4 text-slate-400" />
                                      ) : (
                                        <ChevronDown className="w-4 h-4 text-slate-400" />
                                      )}
                                    </div>
                                  </button>

                                  {isExpanded && (
                                    <div className="pt-2 border-t border-white/8 space-y-1.5">
                                      {acc.referredUsers.length === 0 ? (
                                        <p className="text-[11px] text-slate-400">
                                          0 users have registered using this account&apos;s code yet.
                                        </p>
                                      ) : (
                                        acc.referredUsers.map((u) => (
                                          <div
                                            key={u.id}
                                            className="bg-[#0D0F20] border border-white/8 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                          >
                                            <div className="min-w-0 space-y-0.5">
                                              <p className="font-bold text-white truncate">
                                                @{u.username}{' '}
                                                <span className="font-normal text-slate-400">
                                                  ({u.email})
                                                </span>
                                              </p>
                                              <p className="text-[10px] text-slate-400">
                                                {u.uid ? `UID ${u.uid}` : 'No UID yet'}
                                                {u.ign ? ` · IGN ${u.ign}` : ''} · Code used:{' '}
                                                <span className="font-mono text-cyan-300">
                                                  {u.referredByCode}
                                                </span>
                                              </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                              <p className="font-bold text-indigo-300 tabular-nums">
                                                {u.joinedMatchesCount} matches
                                              </p>
                                              <p className="text-[10px] text-slate-500">
                                                {u.createdAt}
                                              </p>
                                            </div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Unmatched / Custom Referral Codes */}
                        {unmatched.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-white/8">
                            <p className="text-[11px] font-semibold text-amber-300">
                              Other / Unmatched Referral Codes ({unmatched.length})
                            </p>
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {unmatched.map((grp) => (
                                <div
                                  key={grp.code}
                                  className="bg-[#131629] border border-amber-500/25 rounded-xl p-2.5 space-y-1.5 text-[11px]"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-mono font-bold text-amber-200">
                                      Code: {grp.code}
                                    </span>
                                    <span className="text-amber-300 font-bold tabular-nums">
                                      {grp.referredCount} Joined
                                    </span>
                                  </div>
                                  {grp.referredUsers.map((u) => (
                                    <div
                                      key={u.id}
                                      className="flex items-center justify-between text-[10px] text-slate-300 border-t border-white/5 pt-1"
                                    >
                                      <span className="truncate">
                                        @{u.username} ({u.email})
                                      </span>
                                      <span className="text-slate-400 shrink-0 ml-2">
                                        {u.joinedMatchesCount} matches · {u.createdAt}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* MAIN ADMIN ONLY: Lucky Draw Live Spin & Winner Select/Remove Manager */}
                  {(() => {
                    const ld = adminOverview?.luckyDraw;
                    const activeRound = ld?.activeRound || null;
                    const serverOffsetMs = ld ? ld.serverNowMs - Date.now() : 0;
                    const completedRounds = (ld?.rounds || []).filter(
                      (r) => r.status === 'completed'
                    );

                    return (
                      <div className="bg-[#0D0F20] border border-amber-400/35 rounded-2xl p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                            <div>
                              <h3 className="text-sm font-bold text-white">
                                Lucky Draw Control — Select / Remove Winner &amp; Live Spin (Main Admin Only)
                              </h3>
                              <p className="text-[11px] text-slate-400">
                                Sequential daily draws: #1 (20→900), #2 (10→400), #3 (5→200) · Max 48 members · 10s fast + 4s slow top-to-bottom spin.
                              </p>
                            </div>
                          </div>
                          {activeRound && (
                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-bold tabular-nums">
                              {activeRound.participants.length} / {activeRound.maxPlayers} Joined
                            </span>
                          )}
                        </div>

                        {activeRound && (
                          <div className="space-y-3 bg-[#131629] border border-white/10 rounded-xl p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-white">
                                  Active: {activeRound.title} (Entry ₹{activeRound.entryCoins} · Win ₹{activeRound.prizeCoins})
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  Preset Winner:{' '}
                                  {activeRound.presetWinnerUsername ? (
                                    <span className="text-emerald-300 font-bold">
                                      @{activeRound.presetWinnerUsername}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">Random Fair Pick</span>
                                  )}
                                </p>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {activeRound.status === 'open' &&
                                  activeRound.presetWinnerUserId && (
                                    <button
                                      type="button"
                                      disabled={luckyDrawBusy}
                                      onClick={async () => {
                                        setLuckyDrawBusy(true);
                                        await onLuckyDrawRemoveWinner(
                                          activeRound.id,
                                          'Cleared preset winner'
                                        );
                                        setLuckyDrawBusy(false);
                                      }}
                                      className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Remove Winner</span>
                                    </button>
                                  )}

                                {activeRound.status === 'open' && (
                                  <button
                                    type="button"
                                    disabled={
                                      luckyDrawBusy || activeRound.participants.length === 0
                                    }
                                    onClick={async () => {
                                      setLuckyDrawBusy(true);
                                      await onLuckyDrawStartSpin(activeRound.id);
                                      setLuckyDrawBusy(false);
                                    }}
                                    className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
                                  >
                                    <PlayCircle className="w-4 h-4" />
                                    <span>
                                      {luckyDrawBusy
                                        ? 'Starting...'
                                        : 'Start Live Lucky Draw (14s Spin)'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Live Admin Reel Preview */}
                            <LuckyDrawReel
                              round={activeRound}
                              serverOffsetMs={serverOffsetMs}
                              onSpinFinished={() => onRefreshAdminProofs?.()}
                            />

                            {/* Joined Members with Select Winner buttons */}
                            {activeRound.participants.length > 0 && (
                              <div className="space-y-1.5 pt-2 border-t border-white/8">
                                <p className="text-[11px] font-semibold text-slate-300">
                                  Joined Members ({activeRound.participants.length}/48) — Click &quot;Select Winner&quot; to choose or change winner:
                                </p>
                                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                                  {activeRound.participants.map((p) => {
                                    const isPreset =
                                      activeRound.presetWinnerUserId === p.userId;
                                    const isCompletedWinner =
                                      activeRound.status === 'completed' &&
                                      !activeRound.winnerRemoved &&
                                      activeRound.winnerUserId === p.userId;
                                    return (
                                      <div
                                        key={`${p.userId}-${p.slotNumber}`}
                                        className="bg-[#0D0F20] border border-white/8 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                                      >
                                        <span className="truncate text-white">
                                          <strong className="text-amber-300 font-mono mr-1">
                                            #{p.slotNumber}
                                          </strong>
                                          @{p.username}
                                          {p.ign ? ` (${p.ign})` : ''}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {isPreset || isCompletedWinner ? (
                                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold flex items-center gap-1">
                                              <Crown className="w-3 h-3 text-amber-300" />
                                              <span>Winner Selected</span>
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              disabled={
                                                luckyDrawBusy ||
                                                activeRound.status === 'spinning'
                                              }
                                              onClick={async () => {
                                                setLuckyDrawBusy(true);
                                                await onLuckyDrawSelectWinner(
                                                  p.userId,
                                                  activeRound.id
                                                );
                                                setLuckyDrawBusy(false);
                                              }}
                                              className="px-2.5 py-1 rounded-md bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-400/40 text-indigo-100 text-[10px] font-bold disabled:opacity-50"
                                            >
                                              Select Winner
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Completed Draws Today (with Remove Winner control) */}
                        {completedRounds.length > 0 && (
                          <div className="space-y-2 pt-2 border-t border-white/8">
                            <p className="text-[11px] font-semibold text-amber-300">
                              Completed Lucky Draws Today ({completedRounds.length}) — Remove or Change Winner:
                            </p>
                            {completedRounds.map((r) => (
                              <div
                                key={r.id}
                                className="bg-[#131629] border border-white/10 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-white">
                                    {r.title} (Entry ₹{r.entryCoins} → Win ₹{r.prizeCoins})
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    {r.winnerUsername && !r.winnerRemoved
                                      ? `Winner: @${r.winnerUsername} (Slot #${r.winnerSlotNumber}) · ₹${r.prizeCoins} Credited`
                                      : `Winner Removed (${r.removedWinnerReason || 'Removed by Main Admin'})`}
                                  </p>
                                </div>
                                {r.winnerUserId && !r.winnerRemoved && (
                                  <button
                                    type="button"
                                    disabled={luckyDrawBusy}
                                    onClick={async () => {
                                      setLuckyDrawBusy(true);
                                      await onLuckyDrawRemoveWinner(
                                        r.id,
                                        'Removed by Main Admin'
                                      );
                                      setLuckyDrawBusy(false);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove Winner</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* MAIN ADMIN ONLY: Tap-Tap Like 1v1 Duel Separate Start & Lobby Control */}
                  {(() => {
                    const tt = adminOverview?.tapTap;
                    const tiers = tt?.tiers || [
                      { tierIndex: 1 as const, entryCoins: 30, prizeCoins: 50, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
                      { tierIndex: 2 as const, entryCoins: 50, prizeCoins: 90, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
                      { tierIndex: 3 as const, entryCoins: 70, prizeCoins: 130, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
                      { tierIndex: 4 as const, entryCoins: 100, prizeCoins: 190, durationSec: 60, openMatch: null, readyMatch: null, liveMatch: null },
                    ];
                    const readyCount = tt?.readyMatches?.length ?? 0;
                    const liveCount = tt?.liveMatches?.length ?? (tt?.liveMatch ? 1 : 0);

                    return (
                      <div className="bg-[#0D0F20] border border-rose-500/35 rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Heart className="w-4 h-4 text-rose-400 fill-rose-400 shrink-0" />
                            <div>
                              <h3 className="text-sm font-bold text-white">
                                Tap-Tap Like 1v1 Duel — Separate Start by Tier (Main Admin Only)
                              </h3>
                              <p className="text-[11px] text-slate-400">
                                Both Ready Gate → 60s Both-Tap Battle · ₹30→₹50, ₹50→₹90, ₹70→₹130, ₹100→₹190
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-200 text-[11px] font-bold">
                            {liveCount > 0
                              ? `${liveCount} Live`
                              : readyCount > 0
                              ? `${readyCount} Lobby 2/2`
                              : 'All Lobbies Open'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {tiers.map((t) => {
                            const readyMatch =
                              (tt?.readyMatches || []).find(
                                (m) => m.entryCoins === t.entryCoins
                              ) || t.readyMatch;
                            const bothReady = Boolean(
                              readyMatch &&
                                readyMatch.players.length === 2 &&
                                readyMatch.players.every((p) => Boolean(p.ready))
                            );
                            const liveMatch =
                              (tt?.liveMatches || []).find(
                                (m) => m.entryCoins === t.entryCoins
                              ) || t.liveMatch;
                            const openMatch = t.openMatch;
                            const waitingCount = openMatch?.players.length ?? 0;

                            return (
                              <div
                                key={t.entryCoins}
                                className={`bg-[#131629] border rounded-xl p-3 space-y-2 text-xs ${
                                  bothReady
                                    ? 'border-emerald-400/50'
                                    : readyMatch
                                    ? 'border-amber-400/45'
                                    : liveMatch
                                    ? 'border-rose-400/45'
                                    : 'border-white/10'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-extrabold text-white">
                                    ₹{t.entryCoins} Entry → Win ₹{t.prizeCoins}
                                  </span>
                                  <span className="text-[10px] font-bold text-amber-300">
                                    {liveMatch
                                      ? liveMatch.status === 'awaiting_taps'
                                        ? 'Awaiting Taps (5m)'
                                        : 'LIVE 60s'
                                      : bothReady
                                      ? 'BOTH READY ✓'
                                      : readyMatch
                                      ? '2/2 (Need Ready)'
                                      : `${waitingCount}/2 Joined`}
                                  </span>
                                </div>

                                {readyMatch && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8">
                                    <span className="text-[11px] text-emerald-300 truncate">
                                      @{readyMatch.players[0]?.username} (
                                      {readyMatch.players[0]?.ready ? 'Ready✓' : 'Wait'}) VS @
                                      {readyMatch.players[1]?.username} (
                                      {readyMatch.players[1]?.ready ? 'Ready✓' : 'Wait'})
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {onAdminStartTapTap && (
                                        <button
                                          type="button"
                                          disabled={tapTapBusy || !bothReady}
                                          onClick={async () => {
                                            if (!bothReady) return;
                                            setTapTapBusy(true);
                                            await onAdminStartTapTap(readyMatch.id, t.entryCoins);
                                            setTapTapBusy(false);
                                          }}
                                          className={`min-h-[32px] px-3 rounded-lg font-extrabold text-[11px] flex items-center gap-1 ${
                                            bothReady
                                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                              : 'bg-white/10 text-slate-400 cursor-not-allowed'
                                          } disabled:opacity-50`}
                                        >
                                          <Play className="w-3 h-3 fill-current" />
                                          <span>
                                            {bothReady ? `Start ₹${t.entryCoins}` : 'Need Ready'}
                                          </span>
                                        </button>
                                      )}
                                      {onAdminCancelTapTap && (
                                        <button
                                          type="button"
                                          disabled={tapTapBusy}
                                          onClick={async () => {
                                            setTapTapBusy(true);
                                            await onAdminCancelTapTap(readyMatch.id);
                                            setTapTapBusy(false);
                                          }}
                                          className="min-h-[32px] px-2 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-200 font-bold text-[10px]"
                                        >
                                          Refund
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {liveMatch && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-200 pt-1 border-t border-white/8">
                                    <span>
                                      {liveMatch.status === 'awaiting_taps'
                                        ? `@${liveMatch.players[0]?.username} vs @${liveMatch.players[1]?.username} (0 VS 0 Hidden Gate)`
                                        : `@${liveMatch.players[0]?.username} (${
                                            liveMatch.players[0]?.taps || 0
                                          }) VS @${liveMatch.players[1]?.username} (${
                                            liveMatch.players[1]?.taps || 0
                                          })`}
                                    </span>
                                    {liveMatch.status === 'awaiting_taps' && onAdminCancelTapTap && (
                                      <button
                                        type="button"
                                        disabled={tapTapBusy}
                                        onClick={async () => {
                                          setTapTapBusy(true);
                                          await onAdminCancelTapTap(liveMatch.id);
                                          setTapTapBusy(false);
                                        }}
                                        className="px-2 py-0.5 rounded bg-rose-600/20 border border-rose-500/40 text-rose-200 text-[10px] font-bold shrink-0"
                                      >
                                        Refund
                                      </button>
                                    )}
                                  </div>
                                )}

                                {!readyMatch && !liveMatch && (
                                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1 border-t border-white/8">
                                    <span className="truncate">
                                      {openMatch?.players[0]
                                        ? `@${openMatch.players[0].username} waiting...`
                                        : 'Empty lobby (0/2)'}
                                    </span>
                                    {openMatch && waitingCount > 0 && onAdminCancelTapTap && (
                                      <button
                                        type="button"
                                        disabled={tapTapBusy}
                                        onClick={async () => {
                                          setTapTapBusy(true);
                                          await onAdminCancelTapTap(openMatch.id);
                                          setTapTapBusy(false);
                                        }}
                                        className="px-2 py-0.5 rounded bg-rose-600/20 border border-rose-500/40 text-rose-200 text-[10px] font-bold shrink-0"
                                      >
                                        Refund
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* MAIN ADMIN-ONLY: BD Server FreeFire UID, Avatar & Banner Verification Registry */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const lvl = parseInt(verifyLevel, 10);
                      const lk = parseInt(verifyLikes || '0', 10) || 0;
                      if (verifyUid.replace(/\D/g, '').length < 5 || !verifyIgn.trim() || Number.isNaN(lvl)) {
                        return;
                      }
                      setVerifyBusy(true);
                      const ok = await onVerifyPlayerUid({
                        uid: verifyUid.replace(/\D/g, ''),
                        ign: verifyIgn.trim(),
                        level: lvl,
                        likes: lk,
                        avatarUrl: verifyAvatarUrl || undefined,
                        bannerUrl: verifyBannerUrl || undefined,
                      });
                      setVerifyBusy(false);
                      if (ok) {
                        setVerifyUid('');
                        setVerifyIgn('');
                        setVerifyLevel('');
                        setVerifyLikes('0');
                        setVerifyAvatarUrl('');
                        setVerifyBannerUrl('');
                      }
                    }}
                    className="bg-[#0D0F20] border border-amber-400/25 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <span>Verify BD FreeFire UID</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                            BD SERVER ONLY
                          </span>
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Auto-loads Avatar, Banner, Level &amp; Likes on Join (Lv.40+ auto-joins, &lt;40 blocks)
                        </p>
                      </div>
                    </div>

                    {adminOverview?.pendingUidLookups && adminOverview.pendingUidLookups.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {adminOverview.pendingUidLookups.map((pending) => (
                        <button
                          key={pending.uid}
                          type="button"
                          onClick={() => {
                            setVerifyUid(pending.uid);
                            setVerifyIgn(
                              pending.ign !== 'Unknown IGN' && pending.ign !== 'BD Player Lookup'
                                ? pending.ign
                                : ''
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-mono"
                        >
                          Pending BD: {pending.uid} ({pending.ign})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={verifyUid}
                      onChange={(e) => setVerifyUid(e.target.value.replace(/\D/g, ''))}
                      placeholder="BD FF UID *"
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white font-mono"
                    />
                    <input
                      type="text"
                      required
                      value={verifyIgn}
                      onChange={(e) => setVerifyIgn(e.target.value)}
                      placeholder="FF Name (IGN) *"
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={120}
                      required
                      value={verifyLevel}
                      onChange={(e) => setVerifyLevel(e.target.value)}
                      placeholder="Level (e.g. 58) *"
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={verifyLikes}
                      onChange={(e) => setVerifyLikes(e.target.value)}
                      placeholder="Likes"
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white tabular-nums"
                    />
                    <button
                      type="submit"
                      disabled={verifyBusy}
                      className="col-span-2 sm:col-span-1 min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                    >
                      {verifyBusy ? 'Saving...' : 'Save BD UID'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-2 min-h-[38px] px-3 rounded-xl bg-[#131629] border border-white/10 text-[11px] text-slate-300 cursor-pointer">
                      <span className="truncate">
                        {verifyAvatarUrl ? 'Avatar Selected ✓' : 'Attach FF Avatar (optional)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => setVerifyAvatarUrl(String(reader.result || ''));
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 min-h-[38px] px-3 rounded-xl bg-[#131629] border border-white/10 text-[11px] text-slate-300 cursor-pointer">
                      <span className="truncate">
                        {verifyBannerUrl ? 'Banner Selected ✓' : 'Attach FF Banner (optional)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => setVerifyBannerUrl(String(reader.result || ''));
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                  </form>
                </div>
              )}

              {/* MAIN ADMIN & THIRD ADMIN: Top-Up Coins Credit + Diamond Top-Up Orders */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const amt = parseFloat(topUpAmount);
                    if (!topUpTarget.trim() || Number.isNaN(amt) || amt < 1 || amt > 10000) {
                      return;
                    }
                    setTopUpBusy(true);
                    const ok = await onAdminTopUpUser({
                      identifier: topUpTarget.trim(),
                      amount: amt,
                      note: topUpNote.trim() || undefined,
                    });
                    setTopUpBusy(false);
                    if (ok) {
                      setTopUpTarget('');
                      setTopUpNote('');
                    }
                  }}
                  className="lg:col-span-5 bg-[#0D0F20] border border-amber-400/30 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-amber-400" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Direct Player Coin Top-Up
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Credit Deposit Coins directly to a player account (1–10,000)
                      </p>
                    </div>
                  </div>

                  <input
                    type="text"
                    required
                    value={topUpTarget}
                    onChange={(e) => setTopUpTarget(e.target.value)}
                    placeholder="Player Email, Username, or Mobile *"
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      step="0.01"
                      required
                      value={topUpAmount}
                      onChange={(e) => setTopUpAmount(e.target.value)}
                      placeholder="Coins *"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white tabular-nums"
                    />
                    <input
                      type="text"
                      value={topUpNote}
                      onChange={(e) => setTopUpNote(e.target.value)}
                      placeholder="Optional note"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={topUpBusy}
                    className="w-full min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                  >
                    {topUpBusy ? 'Crediting...' : 'Credit Top-Up Coins'}
                  </button>
                </form>

                <div className="lg:col-span-7 bg-[#0D0F20] border border-sky-400/25 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-sky-400" />
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          FreeFire Diamond Top-Up Orders ({adminOverview?.topupOrders?.length ?? 0})
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Deliver diamonds to player UID and mark order Delivered
                        </p>
                      </div>
                    </div>
                  </div>

                  {!adminOverview?.topupOrders || adminOverview.topupOrders.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      No FreeFire Diamond Top-Up orders placed yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {adminOverview.topupOrders.map((ord) => {
                        const isDelivered = ord.fulfillmentStatus === 'Delivered';
                        return (
                          <div
                            key={ord.id}
                            className="bg-[#131629] border border-white/8 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="font-bold text-white truncate">
                                {ord.packageTitle} · ₹{ord.coins}
                              </p>
                              <p className="text-[11px] text-sky-300 font-mono truncate">
                                FF UID: {ord.uid} · {ord.ign} (@{ord.username || 'Player'})
                              </p>
                              <p className="text-[10px] text-slate-400">
                                Ordered {ord.timestamp}
                                {isDelivered && ord.fulfilledBy
                                  ? ` · Delivered by ${ord.fulfilledBy}`
                                  : ''}
                              </p>
                            </div>
                            {isDelivered ? (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold shrink-0">
                                Delivered ✓
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={fulfillingOrderId === ord.id}
                                onClick={async () => {
                                  setFulfillingOrderId(ord.id);
                                  await onFulfillTopupOrder(ord.id);
                                  setFulfillingOrderId(null);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold shrink-0"
                              >
                                {fulfillingOrderId === ord.id ? 'Saving...' : 'Mark Delivered'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* MAIN ADMIN & THIRD ADMIN: Publish Room ID & Password (Visible ONLY to Joined Players of That Tournament) */}
              <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!roomMatchId || !roomIdInput.trim() || !roomPasswordInput.trim()) return;
                    setRoomBusy(true);
                    const ok = await onSaveMatchRoom({
                      matchId: roomMatchId,
                      roomId: roomIdInput.trim(),
                      roomPassword: roomPasswordInput.trim(),
                      roomType,
                      note: roomNoteInput.trim() || undefined,
                    });
                    setRoomBusy(false);
                    if (ok) {
                      setRoomIdInput('');
                      setRoomPasswordInput('');
                      setRoomNoteInput('');
                    }
                  }}
                  className="bg-[#0D0F20] border border-indigo-400/30 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-indigo-400" />
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Publish Tournament Room ID &amp; Password
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Battle Royale, Classic 4v4, Clash Squad &amp; Per-Kill rooms — automatically unlocks 15 minutes before match start ONLY for joined players
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    <select
                      value={roomMatchId}
                      onChange={(e) => setRoomMatchId(e.target.value)}
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                    >
                      {INITIAL_MATCHES.map((m) => (
                        <option key={m.id} value={m.id}>
                          #{m.id} · {m.title.replace('FreeFire ', '')} ({m.time.toUpperCase()} NPT)
                        </option>
                      ))}
                    </select>

                    <select
                      value={roomType}
                      onChange={(e) => setRoomType(e.target.value)}
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                    >
                      <option value="Battle Royale">Battle Royale</option>
                      <option value="Classic 4v4">Classic 4v4</option>
                      <option value="Clash Squad 4v4">Clash Squad 4v4</option>
                      <option value="Per Kill Solo">Per Kill Solo</option>
                      <option value="Duo Full Map">Duo Full Map</option>
                    </select>

                    <input
                      type="text"
                      required
                      value={roomIdInput}
                      onChange={(e) => setRoomIdInput(e.target.value)}
                      placeholder="Room ID Number *"
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white font-mono"
                    />

                    <input
                      type="text"
                      required
                      value={roomPasswordInput}
                      onChange={(e) => setRoomPasswordInput(e.target.value)}
                      placeholder="Room Password *"
                      className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white font-mono"
                    />

                    <button
                      type="submit"
                      disabled={roomBusy}
                      className="min-h-[40px] px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white text-xs font-bold"
                    >
                      {roomBusy ? 'Publishing...' : 'Publish Room ID & PW'}
                    </button>
                  </div>

                  {adminOverview?.adminRooms && Object.keys(adminOverview.adminRooms).length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-white/8">
                      <p className="text-[11px] font-semibold text-indigo-300">
                        Active Published Rooms (Unlocks 15m before start for joined players):
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {Object.values(adminOverview.adminRooms).map((room) => {
                          const mInfo = INITIAL_MATCHES.find((m) => m.id === room.matchId);
                          const joinedCount =
                            adminOverview.joinedByMatch?.find((g) => g.matchId === room.matchId)?.count ?? 0;
                          return (
                            <div
                              key={room.matchId}
                              className="bg-[#131629] border border-indigo-400/25 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">
                                  Match #{room.matchId} · {room.roomType || mInfo?.mode || 'Battle Royale'}
                                </p>
                                <p className="text-[11px] text-emerald-300 font-mono truncate">
                                  ID: {room.roomId} · PW: {room.roomPassword}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {isMainAdmin
                                    ? `${room.updatedBy ? `By ${room.updatedBy} · ` : ''}Visible to ${joinedCount} joined player(s) · `
                                    : ''}
                                  {room.updatedAt}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void onDeleteMatchRoom(room.matchId)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-200 text-[11px] font-semibold shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </form>

              {/* MAIN ADMIN-ONLY: Customer Support WhatsApp Link / Number */}
              {isMainAdmin && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setWhatsappBusy(true);
                    await onSaveSupportWhatsapp(whatsappInput.trim());
                    setWhatsappBusy(false);
                  }}
                  className="bg-[#0D0F20] border border-emerald-500/30 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={APP_ASSETS.whatsappLogo}
                      alt="WhatsApp Support Logo"
                      className="w-9 h-9 rounded-xl object-cover border border-emerald-400/50 shrink-0"
                    />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        WhatsApp Customer Support Link
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Enter your 10-digit WhatsApp mobile (e.g. 98XXXXXXXX) or full link (https://wa.me/... or https://chat.whatsapp.com/...)
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={whatsappInput}
                      onChange={(e) => setWhatsappInput(e.target.value)}
                      placeholder="https://chat.whatsapp.com/... or 98XXXXXXXX"
                      className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#131629] border border-white/10 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="submit"
                      disabled={whatsappBusy}
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0"
                    >
                      {whatsappBusy ? 'Saving...' : 'Save WhatsApp Link'}
                    </button>
                  </div>
                </form>
              )}

              {/* Screenshot Proofs Review Queue (Main Admin: All Proofs; Third Admin: Payment Deposit Top-Up ONLY) */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">
                  {isMainAdmin
                    ? `All Screenshot Proofs (${visibleAdminProofs.length})`
                    : `QR Top-Up Screenshot Proofs Only (${visibleAdminProofs.length})`}
                </h3>
              </div>
              {visibleAdminProofs.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">
                  {isMainAdmin
                    ? 'No payment or match screenshots submitted by users yet.'
                    : 'No QR Top-Up payment deposit screenshots pending review.'}
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleAdminProofs.map((proof) => {
                    const perKillRate =
                      proof.category === 'Match Winning' ? resolvePerKillRate(proof) : 0;
                    const killsCount = adminKillsMap[proof.id] ?? 0;
                    const computedKillCoins =
                      perKillRate > 0 && killsCount > 0
                        ? Number((killsCount * perKillRate).toFixed(2))
                        : null;

                    return (
                      <div
                        key={proof.id}
                        className="bg-[#0D0F20] border border-white/10 rounded-2xl p-4 flex flex-col md:flex-row gap-4"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxProof(proof)}
                          className="relative w-full md:w-36 h-44 md:h-36 rounded-xl overflow-hidden border border-white/10 shrink-0 group bg-black"
                        >
                          <img
                            src={proof.imageDataUrl}
                            alt={proof.fileName}
                            className="w-full h-full object-contain"
                          />
                          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye className="w-6 h-6 text-white" />
                          </div>
                        </button>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-semibold text-indigo-300">
                                {proof.category}
                              </span>
                              <span className="text-xs text-slate-400 ml-2">
                                @{proof.username} ({proof.userEmail})
                              </span>
                            </div>
                            <span
                              className={`text-xs font-bold ${
                                proof.status === 'Success'
                                  ? 'text-emerald-400'
                                  : proof.status === 'Rejected'
                                  ? 'text-rose-400'
                                  : 'text-amber-300'
                              }`}
                            >
                              {proof.status}
                            </span>
                          </div>

                          <p className="text-base font-bold text-white tabular-nums">
                            {proof.referenceId} · {proof.amountLabel}
                          </p>
                          <p className="text-xs text-slate-400">
                            {proof.notes} · Submitted {proof.submittedAt}
                          </p>

                          {proof.status === 'Pending Review' ? (
                            <div className="pt-2 space-y-2.5">
                              {/* Per-Kill Coin Calculator for Per-Kill Match Winning Proofs (e.g., 1 kill = 24.48) */}
                              {perKillRate > 0 && (
                                <div className="bg-[#131629] border border-amber-400/30 rounded-xl p-3 space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="font-bold text-amber-300">
                                      Per-Kill Coin Calculator (₹{perKillRate.toFixed(2)} / kill)
                                    </span>
                                    <span className="font-mono font-bold text-emerald-300 tabular-nums">
                                      {killsCount > 0
                                        ? `${killsCount} Kill(s) = ${computedKillCoins?.toFixed(2)} Coins`
                                        : `1 Kill = ${perKillRate.toFixed(2)} Coins`}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <div className="flex items-center gap-1 bg-[#0D0F20] border border-white/10 rounded-lg px-2 py-1">
                                      <button
                                        type="button"
                                        onClick={() => applyKillsForProof(proof, Math.max(0, killsCount - 1))}
                                        className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 text-white font-bold text-xs"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="number"
                                        min={0}
                                        max={50}
                                        value={killsCount}
                                        onChange={(e) =>
                                          applyKillsForProof(proof, parseInt(e.target.value || '0', 10) || 0)
                                        }
                                        className="w-12 text-center bg-transparent text-xs font-bold text-white tabular-nums focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => applyKillsForProof(proof, killsCount + 1)}
                                        className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 text-white font-bold text-xs"
                                      >
                                        +
                                      </button>
                                    </div>

                                    {[1, 2, 3, 5].map((k) => (
                                      <button
                                        key={k}
                                        type="button"
                                        onClick={() => applyKillsForProof(proof, k)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums border transition-colors ${
                                          killsCount === k
                                            ? 'bg-emerald-600 border-emerald-400 text-white'
                                            : 'bg-[#0D0F20] border-white/10 text-slate-300 hover:text-white'
                                        }`}
                                      >
                                        {k} Kill ({(k * perKillRate).toFixed(2)})
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  step="0.01"
                                  value={
                                    adminAmountMap[proof.id] ??
                                    (perKillRate > 0
                                      ? perKillRate.toFixed(2)
                                      : proof.amountValue > 0
                                      ? String(proof.amountValue)
                                      : '')
                                  }
                                  onChange={(e) =>
                                    setAdminAmountMap((m) => ({ ...m, [proof.id]: e.target.value }))
                                  }
                                  placeholder={`Approve Coins (default ${
                                    perKillRate > 0
                                      ? perKillRate.toFixed(2)
                                      : proof.amountValue > 0
                                      ? proof.amountValue
                                      : 110
                                  })`}
                                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#131629] border border-emerald-500/25 text-xs text-white tabular-nums"
                                />
                                <input
                                  type="text"
                                  value={adminNotesMap[proof.id] || ''}
                                  onChange={(e) =>
                                    setAdminNotesMap((m) => ({ ...m, [proof.id]: e.target.value }))
                                  }
                                  placeholder="Optional verification note..."
                                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs text-white"
                                />
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={decidingId === proof.id}
                                  onClick={() => handleAdminAction(proof.id, 'Success')}
                                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>
                                    Success
                                    {computedKillCoins !== null
                                      ? ` (+${computedKillCoins.toFixed(2)})`
                                      : ''}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={decidingId === proof.id}
                                  onClick={() => handleAdminAction(proof.id, 'Rejected')}
                                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                                >
                                  <XCircle className="w-4 h-4" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-300 pt-1">
                              Reviewed {proof.reviewedAt || ''} · {proof.adminNote || proof.status}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal for Screenshot Inspection */}
      {lightboxProof && (() => {
        const lbPerKillRate =
          lightboxProof.category === 'Match Winning' ? resolvePerKillRate(lightboxProof) : 0;
        const lbKillsCount = adminKillsMap[lightboxProof.id] ?? 0;

        return (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#131629] border border-white/10 rounded-3xl max-w-lg w-full p-4 space-y-3 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-white">
                    {lightboxProof.referenceId} · {lightboxProof.amountLabel}
                  </p>
                  <p className="text-xs text-slate-400">
                    @{lightboxProof.username} · {lightboxProof.category} · {lightboxProof.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxProof(null)}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={lightboxProof.imageDataUrl}
                alt={lightboxProof.fileName}
                className="w-full max-h-[55vh] object-contain rounded-2xl bg-black"
              />
              {isAdmin &&
                lightboxProof.status === 'Pending Review' &&
                (isMainAdmin || lightboxProof.category === 'Payment Deposit') && (
                <div className="space-y-2.5 pt-1">
                  {lbPerKillRate > 0 && (
                    <div className="bg-[#0D0F20] border border-amber-400/30 rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-300">
                          Per-Kill: ₹{lbPerKillRate.toFixed(2)}
                        </span>
                        <span className="font-mono font-bold text-emerald-300">
                          {lbKillsCount > 0
                            ? `${lbKillsCount} Kill(s) = ${(lbKillsCount * lbPerKillRate).toFixed(2)} Coins`
                            : `1 Kill = ${lbPerKillRate.toFixed(2)} Coins`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[1, 2, 3, 4, 5].map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => applyKillsForProof(lightboxProof, k)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                              lbKillsCount === k
                                ? 'bg-emerald-600 border-emerald-400 text-white'
                                : 'bg-[#131629] border-white/10 text-slate-300'
                            }`}
                          >
                            {k}K ({(k * lbPerKillRate).toFixed(2)})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      value={
                        adminAmountMap[lightboxProof.id] ??
                        (lbPerKillRate > 0
                          ? lbPerKillRate.toFixed(2)
                          : lightboxProof.amountValue > 0
                          ? String(lightboxProof.amountValue)
                          : '')
                      }
                      onChange={(e) =>
                        setAdminAmountMap((m) => ({ ...m, [lightboxProof.id]: e.target.value }))
                      }
                      placeholder={`Credit Coins (default ${
                        lbPerKillRate > 0
                          ? lbPerKillRate.toFixed(2)
                          : lightboxProof.amountValue > 0
                          ? lightboxProof.amountValue
                          : 110
                      })`}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0F20] border border-emerald-500/30 text-xs text-white tabular-nums"
                    />
                    <input
                      type="text"
                      value={adminNotesMap[lightboxProof.id] || ''}
                      onChange={(e) =>
                        setAdminNotesMap((m) => ({ ...m, [lightboxProof.id]: e.target.value }))
                      }
                      placeholder="Optional note..."
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#0D0F20] border border-white/10 text-xs text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={decidingId === lightboxProof.id}
                      onClick={async () => {
                        await handleAdminAction(lightboxProof.id, 'Success');
                        setLightboxProof(null);
                      }}
                      className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
                    >
                      Success (Approve Coins)
                    </button>
                    <button
                      type="button"
                      disabled={decidingId === lightboxProof.id}
                      onClick={async () => {
                        await handleAdminAction(lightboxProof.id, 'Rejected');
                        setLightboxProof(null);
                      }}
                      className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
