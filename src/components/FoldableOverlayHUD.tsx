import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronRight,
  Coins,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  MonitorPlay,
  PictureInPicture2,
  Skull,
} from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import {
  AppTab,
  TournamentLiveEvent,
  TournamentScreenFeed,
  UserProfile,
} from '../types';

interface FoldableOverlayHUDProps {
  user: UserProfile;
  screenFeeds: TournamentScreenFeed[];
  latestEvent: TournamentLiveEvent | null;
  isSharingMyScreen: boolean;
  sharingMatchId: string | null;
  onStartScreenShare: (matchId: string) => void;
  onStopScreenShare: () => void;
  onNavigateTab: (tab: AppTab, walletSub?: 'overview' | 'withdraw') => void;
  onNotify: (msg: string) => void;
}

export const FoldableOverlayHUD: React.FC<FoldableOverlayHUDProps> = ({
  user,
  screenFeeds,
  latestEvent,
  isSharingMyScreen,
  sharingMatchId,
  onStartScreenShare,
  onStopScreenShare,
  onNavigateTab,
  onNotify,
}) => {
  const [folded, setFolded] = useState(true);
  const [pipSupported, setPipSupported] = useState(false);
  const pipWinRef = useRef<Window | null>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'documentPictureInPicture' in window
    ) {
      setPipSupported(true);
    }
  }, []);

  const totalBalance = user.depositBalance + user.winningBalance + user.earnedCoins;
  const activeJoinedMatchId = user.joinedMatchIds[0] || null;
  const primaryFeed = screenFeeds[0] || null;

  const openFloatingPiP = async () => {
    try {
      const dPip = (
        window as unknown as {
          documentPictureInPicture?: {
            requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
          };
        }
      ).documentPictureInPicture;
      if (!dPip) {
        onNotify('Overlay unfolded inside app (external PiP unsupported in this browser).');
        return;
      }
      if (pipWinRef.current && !pipWinRef.current.closed) {
        pipWinRef.current.focus();
        return;
      }
      const pipWin = await dPip.requestWindow({ width: 320, height: 240 });
      pipWinRef.current = pipWin;
      const doc = pipWin.document;
      doc.body.style.margin = '0';
      doc.body.style.padding = '12px';
      doc.body.style.background = '#090A16';
      doc.body.style.color = '#F8FAFC';
      doc.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      doc.body.innerHTML = `
        <div style="border:1px solid rgba(109,93,246,0.45);border-radius:16px;padding:12px;background:#131629;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:13px;color:#fff;">NP Gaming Overlay</strong>
            <span style="font-size:11px;color:#34D399;font-weight:700;">₹${totalBalance.toFixed(2)}</span>
          </div>
          <div style="font-size:11px;color:#CBD5E1;margin-bottom:6px;">
            Player: <b>@${user.username}</b> · Winning: <b>₹${user.winningBalance.toFixed(2)}</b>
          </div>
          <div style="font-size:11px;color:#FCA5A5;">
            ${
              latestEvent
                ? `Eliminated: ${latestEvent.eliminatedName} (${latestEvent.matchTitle})`
                : activeJoinedMatchId
                ? `Active Match #${activeJoinedMatchId} · Watch-Only Ready`
                : 'Live Tournament & Coin HUD Ready'
            }
          </div>
        </div>
      `;
    } catch {
      onNotify('Floating overlay ready on screen — tap Unfold anytime.');
    }
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      dragElastic={0.08}
      className="fixed bottom-20 md:bottom-6 right-3 z-40 touch-none select-none"
    >
      {folded ? (
        <button
          type="button"
          onClick={() => setFolded(false)}
          aria-label="Unfold Floating Overlay"
          className="group flex items-center gap-2 pl-2 pr-3 py-2 rounded-2xl bg-[#131629]/95 hover:bg-[#1B1F3A] backdrop-blur-md border border-indigo-400/50 shadow-2xl transition-colors"
        >
          <div className="relative w-7 h-7 rounded-xl overflow-hidden border border-amber-400/50 shrink-0">
            <img
              src={APP_ASSETS.logo}
              alt="Overlay"
              className="w-full h-full object-cover pointer-events-none"
            />
            <span
              className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-[#131629] ${
                isSharingMyScreen || screenFeeds.length > 0
                  ? 'bg-rose-500 animate-ping'
                  : 'bg-emerald-400'
              }`}
            />
          </div>
          <div className="text-left leading-tight">
            <span className="block text-[10px] font-extrabold text-indigo-300 uppercase tracking-wide">
              Overlay Folded
            </span>
            <span className="block text-xs font-mono font-bold text-white tabular-nums">
              ₹{totalBalance.toFixed(0)}
            </span>
          </div>
          <Maximize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        </button>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-[300px] sm:w-[325px] bg-[#0E1022]/96 backdrop-blur-xl border border-indigo-400/55 rounded-3xl shadow-2xl overflow-hidden text-slate-100"
        >
          {/* Overlay Header */}
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#1A1D3D] via-[#131629] to-[#11202E] border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="text-xs font-extrabold text-white truncate">
                NP Gaming Overlay
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {pipSupported && (
                <button
                  type="button"
                  onClick={() => void openFloatingPiP()}
                  title="Pop Out Floating Window"
                  className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-sky-300"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFolded(true)}
                title="Fold Overlay"
                className="px-2 h-7 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/40 text-[10px] font-bold text-indigo-200 flex items-center gap-1"
              >
                <Minimize2 className="w-3 h-3" />
                <span>Fold</span>
              </button>
            </div>
          </div>

          <div className="p-3.5 space-y-2.5 text-xs">
            {/* Balance Strip */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-[#131629] border border-white/8 rounded-xl px-2.5 py-2">
                <span className="text-[10px] text-slate-400 block">Total Balance</span>
                <span className="font-mono font-extrabold text-white tabular-nums flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  ₹{totalBalance.toFixed(2)}
                </span>
              </div>
              <div className="bg-[#131629] border border-emerald-500/25 rounded-xl px-2.5 py-2">
                <span className="text-[10px] text-emerald-300 block">Winning Cash</span>
                <span className="font-mono font-extrabold text-emerald-200 tabular-nums">
                  ₹{user.winningBalance.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Watch-Only Screen Share Mini Preview */}
            {primaryFeed ? (
              <div className="bg-[#090B17] border border-rose-500/35 rounded-2xl overflow-hidden">
                <div className="px-2.5 py-1.5 flex items-center justify-between text-[10px] bg-black/40">
                  <span className="font-bold text-rose-300 flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Watch-Only: {primaryFeed.playerIgn || primaryFeed.username}</span>
                  </span>
                  <span className="text-slate-400 font-mono">#{primaryFeed.matchId}</span>
                </div>
                <img
                  src={primaryFeed.frameDataUrl}
                  alt="Watch-only tournament live feed"
                  className="w-full h-28 object-cover pointer-events-none select-none"
                />
              </div>
            ) : (
              <div className="bg-[#131629] border border-white/8 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <span className="flex items-center gap-1.5 truncate">
                  <MonitorPlay className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">
                    {activeJoinedMatchId
                      ? `Match #${activeJoinedMatchId} Screen Feed`
                      : 'Join a tournament to auto-share'}
                  </span>
                </span>
                {activeJoinedMatchId && (
                  <button
                    type="button"
                    onClick={() =>
                      isSharingMyScreen
                        ? onStopScreenShare()
                        : onStartScreenShare(activeJoinedMatchId)
                    }
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                      isSharingMyScreen
                        ? 'bg-rose-500/25 border border-rose-400/40 text-rose-200'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {isSharingMyScreen ? 'Stop Share' : 'Share Live'}
                  </button>
                )}
              </div>
            )}

            {/* Latest Elimination Feed */}
            {latestEvent && (
              <div className="bg-rose-500/12 border border-rose-500/35 rounded-xl px-2.5 py-2 flex items-center gap-2 text-[11px]">
                <Skull className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="text-rose-200 truncate">
                  <strong>{latestEvent.eliminatedName}</strong> eliminated
                  {latestEvent.creditedCoins > 0 && latestEvent.killerName
                    ? ` · ${latestEvent.killerName} +₹${latestEvent.creditedCoins}`
                    : ''}
                </span>
              </div>
            )}

            {/* Quick Nav */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setFolded(true);
                  onNavigateTab('play');
                }}
                className="min-h-[34px] rounded-xl bg-[#6D5DF6]/25 hover:bg-[#6D5DF6]/40 border border-indigo-400/35 text-indigo-200 text-[11px] font-bold flex items-center justify-center gap-1"
              >
                <span>Play</span>
                <ChevronRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFolded(true);
                  onNavigateTab('earn', 'withdraw');
                }}
                className="min-h-[34px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold"
              >
                Withdraw
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};
