import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Crown,
  Lock,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import { LuckyDrawState, UserProfile } from '../types';
import { LuckyDrawReel } from './LuckyDrawReel';

interface LuckyDrawArenaProps {
  luckyDraw: LuckyDrawState | null;
  currentUser: UserProfile;
  onBack: () => void;
  onJoinLuckyDraw: () => Promise<boolean>;
  onRefreshLuckyDraw: () => void;
  onGoToWithdraw: () => void;
}

export const LuckyDrawArena: React.FC<LuckyDrawArenaProps> = ({
  luckyDraw,
  currentUser,
  onBack,
  onJoinLuckyDraw,
  onRefreshLuckyDraw,
  onGoToWithdraw,
}) => {
  const [joining, setJoining] = useState(false);

  const serverOffsetMs = luckyDraw ? luckyDraw.serverNowMs - Date.now() : 0;
  const activeRound = luckyDraw?.activeRound || null;
  const rounds = luckyDraw?.rounds || [];
  const tiers = luckyDraw?.tiers || [
    { tierIndex: 1 as const, title: 'Lucky Draw #1 · Mega 900', entryCoins: 20, prizeCoins: 900, maxPlayers: 48 },
    { tierIndex: 2 as const, title: 'Lucky Draw #2 · Super 400', entryCoins: 10, prizeCoins: 400, maxPlayers: 48 },
    { tierIndex: 3 as const, title: 'Lucky Draw #3 · Bonus 200', entryCoins: 5, prizeCoins: 200, maxPlayers: 48 },
  ];

  const totalBalance =
    currentUser.depositBalance + currentUser.winningBalance + currentUser.earnedCoins;
  const myActiveSlot = activeRound?.participants.find((p) => p.userId === currentUser.id);
  const joinedCount = activeRound?.participants.length ?? 0;
  const maxPlayers = Math.min(48, activeRound?.maxPlayers || 48);
  const isFull = joinedCount >= maxPlayers;
  const userJoinedToday = luckyDraw?.userJoinedTodayCount ?? 0;
  const canJoinActive =
    Boolean(activeRound) &&
    activeRound?.status === 'open' &&
    !myActiveSlot &&
    !isFull &&
    userJoinedToday < 3;

  const handleJoinClick = async () => {
    if (!canJoinActive || joining) return;
    setJoining(true);
    await onJoinLuckyDraw();
    setJoining(false);
  };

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
          <span className="px-3 py-1.5 rounded-xl bg-[#131629] border border-amber-400/30 text-xs font-bold text-amber-300 tabular-nums">
            Daily Joins: {userJoinedToday} / 3
          </span>
          <button
            type="button"
            onClick={onRefreshLuckyDraw}
            className="min-h-[40px] px-3 rounded-xl bg-[#131629] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 hover:border-white/25"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Exact User-Provided Lucky Draw Banner Logo (Unchanged) */}
      <div className="rounded-3xl overflow-hidden border border-amber-400/40 bg-[#0B0D1C] shadow-lg">
        <img
          src={APP_ASSETS.luckyDrawLogo}
          alt="Lucky Draw — Try Your Luck"
          className="w-full h-auto block object-contain"
        />
      </div>

      {/* 3 Sequential Daily Tiers (20 -> 10 -> 5 Coins) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {tiers.map((tier) => {
          const roundForTier = rounds.find((r) => r.tierIndex === tier.tierIndex);
          const isCompleted = roundForTier?.status === 'completed';
          const isSpinning = roundForTier?.status === 'spinning';
          const isOpen = roundForTier?.status === 'open';
          const isLocked = !roundForTier;

          return (
            <div
              key={tier.tierIndex}
              className={`rounded-2xl p-3.5 border space-y-1.5 ${
                isSpinning
                  ? 'bg-amber-500/15 border-amber-400/60'
                  : isOpen
                  ? 'bg-indigo-500/15 border-indigo-400/50'
                  : isCompleted
                  ? 'bg-emerald-500/10 border-emerald-400/35'
                  : 'bg-[#131629]/80 border-white/8 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Draw #{tier.tierIndex}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    isSpinning
                      ? 'bg-amber-400/25 text-amber-200'
                      : isOpen
                      ? 'bg-indigo-500/30 text-indigo-200'
                      : isCompleted
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {isSpinning
                    ? 'LIVE SPIN'
                    : isOpen
                    ? 'OPEN NOW'
                    : isCompleted
                    ? 'COMPLETED'
                    : 'LOCKED'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-extrabold text-white">
                  Entry: ₹{tier.entryCoins}
                </p>
                <p className="text-sm font-extrabold text-amber-300">
                  Win: ₹{tier.prizeCoins}
                </p>
              </div>
              <p className="text-[11px] text-slate-400">
                {roundForTier
                  ? `${roundForTier.participants.length}/48 joined${
                      roundForTier.winnerUsername && !roundForTier.winnerRemoved
                        ? ` · Winner: @${roundForTier.winnerUsername}`
                        : ''
                    }`
                  : isLocked
                  ? `Unlocks automatically after Draw #${tier.tierIndex - 1}`
                  : ''}
              </p>
            </div>
          );
        })}
      </div>

      {/* Active Lucky Draw Panel & Live Reel */}
      {activeRound ? (
        <div className="bg-[#131629] border border-white/10 rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {activeRound.dayKey} · Draw #{activeRound.tierIndex} of 3
              </span>
              <h2 className="text-lg font-extrabold text-white mt-0.5">
                {activeRound.title}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="px-3 py-1.5 rounded-xl bg-[#0D0F20] border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 tabular-nums">
                <Users className="w-3.5 h-3.5 text-cyan-300" />
                <span>
                  {joinedCount} / {maxPlayers} Members
                </span>
              </div>
              <button
                type="button"
                onClick={onGoToWithdraw}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 flex items-center gap-1.5"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Withdraw ₹{currentUser.winningBalance.toFixed(0)}</span>
              </button>
            </div>
          </div>

          {/* Prize & Entry Info Grid */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="bg-[#0D0F20] border border-white/8 rounded-2xl p-3">
              <p className="text-[11px] text-slate-400">ENTRY FEE</p>
              <p className="text-base font-extrabold text-white mt-0.5 tabular-nums">
                ₹{activeRound.entryCoins} Coins
              </p>
            </div>
            <div className="bg-[#0D0F20] border border-amber-400/25 rounded-2xl p-3">
              <p className="text-[11px] text-amber-300">WINNER PRIZE</p>
              <p className="text-base font-extrabold text-amber-300 mt-0.5 tabular-nums">
                ₹{activeRound.prizeCoins} Coins
              </p>
            </div>
            <div className="bg-[#0D0F20] border border-white/8 rounded-2xl p-3">
              <p className="text-[11px] text-slate-400">PAYOUT TYPE</p>
              <p className="text-xs font-bold text-emerald-300 mt-1">
                Auto Winning Wallet
              </p>
            </div>
          </div>

          {/* Live Top-to-Bottom 14-Second Spin Reel */}
          <LuckyDrawReel
            round={activeRound}
            serverOffsetMs={serverOffsetMs}
            onSpinFinished={onRefreshLuckyDraw}
          />

          {/* Join Action Bar */}
          {activeRound.status === 'open' && (
            <div className="space-y-2 pt-1">
              {myActiveSlot ? (
                <div className="w-full min-h-[48px] px-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-sm font-bold flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Joined {activeRound.title} (Slot #{myActiveSlot.slotNumber}) · Waiting for Admin Live Spin
                  </span>
                </div>
              ) : isFull ? (
                <div className="w-full min-h-[48px] px-4 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-sm font-bold flex items-center justify-center gap-2">
                  <Lock className="w-4 h-4" />
                  <span>48/48 Slots Full — Waiting for Admin Live Spin</span>
                </div>
              ) : userJoinedToday >= 3 ? (
                <div className="w-full min-h-[48px] px-4 rounded-2xl bg-slate-500/15 border border-white/10 text-slate-300 text-sm font-bold flex items-center justify-center gap-2">
                  <Lock className="w-4 h-4" />
                  <span>Daily 3/3 Lucky Draw limit reached today</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={joining}
                  onClick={handleJoinClick}
                  className="w-full min-h-[50px] px-5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {joining
                      ? 'Joining Lucky Draw...'
                      : `Join Lucky Draw · Pay ₹${activeRound.entryCoins} Coins (Win ₹${activeRound.prizeCoins})`}
                  </span>
                </button>
              )}

              {!myActiveSlot && totalBalance < activeRound.entryCoins && (
                <p className="text-[11px] text-rose-300 text-center">
                  Your balance is ₹{totalBalance.toFixed(2)}. Deposit coins in Earn / Wallet to join.
                </p>
              )}
            </div>
          )}

          {/* Joined Members Roster (up to 48) */}
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-300" />
                <span>Joined Members ({joinedCount} / {maxPlayers})</span>
              </span>
              <span className="text-[11px] text-slate-400">Max 48 slots</span>
            </div>

            {activeRound.participants.length === 0 ? (
              <p className="text-xs text-slate-400 bg-[#0D0F20] border border-white/8 rounded-xl p-3">
                No members joined yet. Be the first to join!
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                {activeRound.participants.map((p) => {
                  const isMe = p.userId === currentUser.id;
                  const isWinner =
                    activeRound.status === 'completed' &&
                    !activeRound.winnerRemoved &&
                    activeRound.winnerUserId === p.userId;
                  return (
                    <div
                      key={`${p.userId}-${p.slotNumber}`}
                      className={`px-2.5 py-2 rounded-xl border text-xs flex items-center justify-between gap-1.5 ${
                        isWinner
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : isMe
                          ? 'bg-indigo-500/20 border-indigo-400/50 text-white'
                          : 'bg-[#0D0F20] border-white/8 text-slate-200'
                      }`}
                    >
                      <span className="truncate font-semibold">
                        <span className="text-amber-300 font-mono mr-1">#{p.slotNumber}</span>
                        @{p.username}
                      </span>
                      {isWinner && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Today's Draw History & Winners */}
      {rounds.some((r) => r.status === 'completed') && (
        <div className="bg-[#131629] border border-white/10 rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>Today&apos;s Lucky Draw Results ({luckyDraw?.dayKey})</span>
            </h3>
            <button
              type="button"
              onClick={onGoToWithdraw}
              className="text-xs font-bold text-emerald-300 hover:underline flex items-center gap-1"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Withdraw Winnings</span>
            </button>
          </div>

          <div className="space-y-2">
            {rounds
              .filter((r) => r.status === 'completed')
              .map((r) => (
                <div
                  key={r.id}
                  className="bg-[#0D0F20] border border-white/8 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">
                      {r.title} (Entry ₹{r.entryCoins})
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {r.participants.length}/48 joined · Completed {r.completedAt}
                    </p>
                  </div>
                  {r.winnerUsername && !r.winnerRemoved ? (
                    <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-300" />
                      <span>
                        @{r.winnerUsername} (Slot #{r.winnerSlotNumber}) · +₹{r.prizeCoins}
                      </span>
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-[11px] font-semibold">
                      Winner Removed by Admin
                    </span>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
