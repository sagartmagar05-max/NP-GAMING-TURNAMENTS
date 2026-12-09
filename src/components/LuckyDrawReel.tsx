import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Sparkles, Timer } from 'lucide-react';
import { LuckyDrawParticipant, LuckyDrawRound } from '../types';

interface LuckyDrawReelProps {
  round: LuckyDrawRound;
  serverOffsetMs: number;
  onSpinFinished?: () => void;
}

const ROW_HEIGHT = 56;
const VIEWPORT_HEIGHT = 224; // 4 visible rows
const CENTER_OFFSET = VIEWPORT_HEIGHT / 2; // 112px
const TOTAL_ITEMS = 260;
const START_INDEX = 245;
const FAST_PHASE_MS = 10000;
const TOTAL_SPIN_MS = 14000;

export const LuckyDrawReel: React.FC<LuckyDrawReelProps> = ({
  round,
  serverOffsetMs,
  onSpinFinished,
}) => {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const finishedTriggeredRef = useRef<string>('');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [spinCompleteClient, setSpinCompleteClient] = useState<boolean>(false);

  const participants: LuckyDrawParticipant[] = useMemo(
    () => (round.participants && round.participants.length > 0 ? round.participants : []),
    [round.participants]
  );

  // Build deterministic strip so row indices match participants modulo length
  const reelItems = useMemo(() => {
    if (participants.length === 0) return [];
    const list: LuckyDrawParticipant[] = [];
    for (let i = 0; i < TOTAL_ITEMS; i++) {
      list.push(participants[i % participants.length]);
    }
    return list;
  }, [participants]);

  // Compute exact landing index matching the authoritative target winner
  const { endIndex, travelRows, v0 } = useMemo(() => {
    if (participants.length === 0) {
      return { endIndex: START_INDEX, travelRows: 0, v0: 0 };
    }
    const targetId = round.spinTargetUserId || round.winnerUserId;
    const foundIdx = targetId
      ? participants.findIndex((p) => p.userId === targetId)
      : 0;
    const targetIdx = foundIdx >= 0 ? foundIdx : 0;
    const L = participants.length;
    const rawEnd = 28;
    const alignedEnd = rawEnd + ((targetIdx - (rawEnd % L) + L) % L);
    const M = Math.max(L, START_INDEX - alignedEnd);
    return {
      endIndex: alignedEnd,
      travelRows: M,
      v0: (3 * M) / 34, // C1 continuous velocity: 10*v0 + (4/3)*v0 = M
    };
  }, [participants, round.spinTargetUserId, round.winnerUserId]);

  useEffect(() => {
    setSpinCompleteClient(round.status === 'completed');
    if (round.status !== 'spinning' || !round.spinStartedAtMs) {
      if (round.status === 'completed') {
        setElapsedMs(TOTAL_SPIN_MS);
        if (stripRef.current && participants.length > 0) {
          const finalY = CENTER_OFFSET - (endIndex * ROW_HEIGHT + ROW_HEIGHT / 2);
          stripRef.current.style.transform = `translate3d(0, ${finalY}px, 0)`;
        }
      } else {
        setElapsedMs(0);
        if (stripRef.current && participants.length > 0) {
          const startY = CENTER_OFFSET - (START_INDEX * ROW_HEIGHT + ROW_HEIGHT / 2);
          stripRef.current.style.transform = `translate3d(0, ${startY}px, 0)`;
        }
      }
      return;
    }

    let rafId = 0;
    const startedAt = round.spinStartedAtMs;

    const tick = () => {
      const serverNowApprox = Date.now() + serverOffsetMs;
      const rawElapsed = Math.max(0, serverNowApprox - startedAt);
      const clamped = Math.min(TOTAL_SPIN_MS, rawElapsed);
      setElapsedMs(clamped);

      const tSec = clamped / 1000;
      let traveled = 0;
      if (tSec <= 10) {
        traveled = v0 * tSec;
      } else {
        const u = Math.min(1, (tSec - 10) / 4);
        traveled = 10 * v0 + (v0 * 4 * (1 - Math.pow(1 - u, 3))) / 3;
      }

      const currentIndex = START_INDEX - traveled;
      const translateY = CENTER_OFFSET - (currentIndex * ROW_HEIGHT + ROW_HEIGHT / 2);
      if (stripRef.current) {
        stripRef.current.style.transform = `translate3d(0, ${translateY.toFixed(2)}px, 0)`;
      }

      if (rawElapsed >= TOTAL_SPIN_MS) {
        setSpinCompleteClient(true);
        if (finishedTriggeredRef.current !== round.id) {
          finishedTriggeredRef.current = round.id;
          onSpinFinished?.();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    round.id,
    round.status,
    round.spinStartedAtMs,
    serverOffsetMs,
    participants.length,
    endIndex,
    v0,
    travelRows,
    onSpinFinished,
  ]);

  if (participants.length === 0) {
    return (
      <div className="rounded-2xl bg-[#0D0F20] border border-white/10 p-6 text-center space-y-2">
        <Sparkles className="w-6 h-6 text-amber-300 mx-auto" />
        <p className="text-sm font-bold text-white">Waiting for Players to Join</p>
        <p className="text-xs text-slate-400">
          Up to 48 members can join this draw. Once joined, Admin can launch the live top-to-bottom spin!
        </p>
      </div>
    );
  }

  const isSpinning = round.status === 'spinning' && !spinCompleteClient;
  const isSlowingPhase = isSpinning && elapsedMs >= FAST_PHASE_MS;
  const isCompleted =
    (round.status === 'completed' || spinCompleteClient) &&
    Boolean(round.winnerUserId) &&
    !round.winnerRemoved;

  return (
    <div className="space-y-3">
      {/* Live Phase Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer
            className={`w-4 h-4 ${
              isSpinning
                ? isSlowingPhase
                  ? 'text-amber-300 animate-pulse'
                  : 'text-emerald-300 animate-spin'
                : 'text-indigo-300'
            }`}
          />
          <span className="text-xs font-bold text-white">
            {isSpinning
              ? isSlowingPhase
                ? 'Slowing Down (10s–14s) · Selecting Winner...'
                : 'Fast Top-to-Bottom Spin (0s–10s)...'
              : isCompleted
              ? `Winner Locked: #${round.winnerSlotNumber} @${round.winnerUsername}`
              : round.winnerRemoved
              ? 'Winner Removed by Admin'
              : 'Ready for Admin Live Spin (10s Fast + 4s Slow)'}
          </span>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-[#0D0F20] border border-white/10 text-[11px] font-mono font-bold text-amber-300 tabular-nums">
          {(elapsedMs / 1000).toFixed(1)}s / 14.0s
        </span>
      </div>

      {/* Vertical Top-to-Bottom Reel Viewport */}
      <div
        className="relative w-full rounded-2xl bg-[#070914] border-2 border-amber-400/40 overflow-hidden shadow-inner"
        style={{ height: `${VIEWPORT_HEIGHT}px` }}
      >
        {/* Top & Bottom Fade Overlays */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#070914] via-[#070914]/80 to-transparent z-10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#070914] via-[#070914]/80 to-transparent z-10" />

        {/* Center Winner Selector Band */}
        <div
          className={`pointer-events-none absolute inset-x-2 z-20 rounded-xl border-2 transition-colors ${
            isCompleted
              ? 'border-emerald-400 bg-emerald-500/12 shadow-[0_0_24px_rgba(16,185,129,0.28)]'
              : isSpinning
              ? 'border-amber-400 bg-amber-400/10 shadow-[0_0_18px_rgba(251,191,36,0.22)]'
              : 'border-indigo-400/50 bg-indigo-500/8'
          }`}
          style={{
            top: `${CENTER_OFFSET - ROW_HEIGHT / 2}px`,
            height: `${ROW_HEIGHT}px`,
          }}
        />

        {/* Scrolling Strip */}
        <div
          ref={stripRef}
          className="absolute inset-x-0 top-0 will-change-transform"
          style={{
            transform: `translate3d(0, ${
              CENTER_OFFSET - (START_INDEX * ROW_HEIGHT + ROW_HEIGHT / 2)
            }px, 0)`,
          }}
        >
          {reelItems.map((p, idx) => {
            const isWinningRow = isCompleted && idx === endIndex;
            return (
              <div
                key={`${p.userId}-${idx}`}
                style={{ height: `${ROW_HEIGHT}px` }}
                className="px-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                      isWinningRow
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#171B34] border border-white/10 text-amber-300'
                    }`}
                  >
                    #{p.slotNumber}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold truncate ${
                        isWinningRow ? 'text-emerald-300' : 'text-white'
                      }`}
                    >
                      @{p.username}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {p.ign ? `IGN: ${p.ign}` : 'Joined Member'}
                      {p.uid ? ` · UID ${p.uid}` : ''}
                    </p>
                  </div>
                </div>
                {isWinningRow ? (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-[11px] font-extrabold flex items-center gap-1 shrink-0">
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                    <span>+₹{round.prizeCoins}</span>
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">
                    Slot #{p.slotNumber}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Winner Celebration Banner after 14s */}
      {isCompleted && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/45 p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <p className="text-sm font-extrabold text-emerald-200">
                Winner: @{round.winnerUsername} (Slot #{round.winnerSlotNumber})
              </p>
              <p className="text-xs text-slate-300">
                ₹{round.prizeCoins} Coins automatically added to Winning Balance (Withdrawable)!
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
