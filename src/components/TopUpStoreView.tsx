import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Coins,
  Gamepad2,
  Gem,
  Heart,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Zap,
} from 'lucide-react';
import { APP_ASSETS, DIAMOND_PACKAGES } from '../data/appData';
import { DiamondOrder, DiamondPackage } from '../types';
import type { FreeFireLookupResult, FreeFireProfileSummary } from './PlayArenaView';
import { ResilientImage } from './ResilientImage';

interface TopUpStoreViewProps {
  availableCoins: number;
  uid: string;
  ign: string;
  orders: DiamondOrder[];
  onLookupFreeFireUid: (uid: string, ign?: string) => Promise<FreeFireLookupResult | null>;
  onBuyPackage: (pkg: DiamondPackage, uid: string, ign: string) => Promise<boolean>;
  onGoToAddCoins: () => void;
}

export const TopUpStoreView: React.FC<TopUpStoreViewProps> = ({
  availableCoins,
  uid,
  ign,
  orders,
  onLookupFreeFireUid,
  onBuyPackage,
  onGoToAddCoins,
}) => {
  const [viewMode, setViewMode] = useState<'hub' | 'freefire' | 'history'>('hub');
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [uidInput, setUidInput] = useState(uid);
  const [ignInput, setIgnInput] = useState(ign);
  const [verifiedProfile, setVerifiedProfile] = useState<FreeFireProfileSummary | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const lastLookedUpRef = useRef<string>('');

  const selectedPkg = DIAMOND_PACKAGES.find((p) => p.id === selectedPkgId) ?? null;

  useEffect(() => {
    setBannerImgError(false);
    setAvatarImgError(false);
  }, [verifiedProfile?.uid, verifiedProfile?.avatarUrl, verifiedProfile?.bannerUrl]);

  const runTopUpUidCheck = async (rawUid: string) => {
    const cleanUid = rawUid.replace(/\D/g, '');
    if (cleanUid.length < 5) {
      setVerifiedProfile(null);
      setLookupError('Enter a valid BD Server FreeFire UID (5+ digits).');
      return null;
    }

    setLookingUp(true);
    setLookupError(null);
    lastLookedUpRef.current = cleanUid;

    const result = await onLookupFreeFireUid(cleanUid);
    setLookingUp(false);

    if (!result) {
      setVerifiedProfile(null);
      setLookupError('Could not reach BD Server UID verification right now.');
      return null;
    }

    if (
      result.source === 'non-bd-server' ||
      (result.region && result.region.toUpperCase() !== 'BD')
    ) {
      setVerifiedProfile(null);
      setIgnInput('');
      setLookupError(
        result.error ||
          `Only BD (Bangladesh) Server FreeFire IDs work! UID ${cleanUid} belongs to ${result.region || 'another'} server.`
      );
      return null;
    }

    if (result.found && result.profile) {
      const profileRegion = (result.profile.region || 'BD').toUpperCase();
      if (profileRegion !== 'BD' && profileRegion !== 'BANGLADESH') {
        setVerifiedProfile(null);
        setIgnInput('');
        setLookupError(
          `Only BD (Bangladesh) Server FreeFire IDs work! UID ${cleanUid} is on ${profileRegion} server.`
        );
        return null;
      }

      const bdProfile: FreeFireProfileSummary = { ...result.profile, region: 'BD' };
      setVerifiedProfile(bdProfile);
      setIgnInput(bdProfile.ign);
      setLookupError(null);
      return bdProfile;
    }

    setVerifiedProfile(null);
    setIgnInput('');
    setLookupError(
      result.error ||
        `UID ${cleanUid} not found on BD (Bangladesh) Server. Check the UID and try again.`
    );
    return null;
  };

  // Auto-lookup when entering FreeFire Top Up view or typing 7+ digit BD UID
  useEffect(() => {
    if (viewMode !== 'freefire') return;
    const cleanUid = uidInput.replace(/\D/g, '');
    if (cleanUid.length < 7) {
      if (cleanUid.length < 5) {
        setVerifiedProfile(null);
        setLookupError(null);
        lastLookedUpRef.current = '';
      }
      return;
    }
    if (cleanUid === lastLookedUpRef.current && verifiedProfile?.uid === cleanUid) return;
    const timer = setTimeout(() => {
      void runTopUpUidCheck(cleanUid);
    }, 450);
    return () => clearTimeout(timer);
  }, [uidInput, viewMode]);

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPkg) return;
    const cleanUid = uidInput.replace(/\D/g, '');
    if (cleanUid.length < 5) {
      setLookupError('Enter a valid BD Server FreeFire UID.');
      return;
    }

    let resolved = verifiedProfile?.uid === cleanUid ? verifiedProfile : null;
    if (!resolved) {
      resolved = await runTopUpUidCheck(cleanUid);
    }
    if (!resolved) return;

    setSubmitting(true);
    await onBuyPackage(selectedPkg, resolved.uid, resolved.ign);
    setSubmitting(false);
  };

  if (viewMode === 'freefire') {
    const cleanUidInput = uidInput.replace(/\D/g, '');
    const isVerifiedForInput = Boolean(verifiedProfile && verifiedProfile.uid === cleanUidInput);

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setViewMode('hub')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#131629] hover:bg-[#1A1E36] border border-white/8 text-white text-sm font-medium flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>FreeFire</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('history')}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#131629] border border-white/8 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Orders ({orders.length})</span>
          </button>
        </div>

        {/* Banner */}
        <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#131629] h-40 sm:h-48">
          <ResilientImage
            src={APP_ASSETS.freeFireTopUpIcon}
            alt="FreeFire Instant Delivery"
            fallbackTitle="FreeFire Top Up"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090A16]/90 via-[#090A16]/55 to-transparent" />
          <div className="absolute bottom-4 left-5">
            <h2 className="text-xl sm:text-2xl font-bold text-white">FreeFire (BD Server)</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              · Instant Delivery · All Levels Eligible (Lv.1+)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-center text-xs text-slate-300 py-2 border-y border-white/8">
          <span className="flex items-center justify-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400" /> Fast Delivery
          </span>
          <span className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> BD Server · Any Level
          </span>
        </div>

        {/* Select Quantity Grid (all 16 packages) */}
        <section className="space-y-3">
          <h3 className="text-base font-bold text-indigo-300">Select Quantity</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DIAMOND_PACKAGES.map((pkg) => {
              const selected = pkg.id === selectedPkg?.id;
              return (
                <motion.button
                  key={pkg.id}
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedPkgId(pkg.id)}
                  className={`relative min-h-[70px] p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-colors ${
                    selected
                      ? 'bg-[#211E4D] border-[#6D5DF6]'
                      : 'bg-[#131629] border-white/8 hover:bg-[#1A1E36]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                    <Gem className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white truncate">{pkg.title}</p>
                      {pkg.isTop && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase shrink-0">
                          ★ TOP
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-indigo-300 tabular-nums mt-0.5">
                      {pkg.coins} Coins
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* User Details + Live BD Server UID Auto-Check (No Level Restriction) */}
        <form
          onSubmit={handlePurchase}
          className="bg-[#131629] border border-white/10 rounded-3xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-indigo-300">Player Account (BD Server Only)</h3>
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300">
              All Levels Allowed
            </span>
          </div>

          {/* Bordered Auto-Detected BD FreeFire Profile Card */}
          <div
            className={`relative rounded-2xl overflow-hidden border-2 transition-colors ${
              isVerifiedForInput
                ? 'bg-[#0D0F20] border-emerald-400/60'
                : 'bg-[#0D0F20] border-white/15'
            }`}
          >
            <div className="relative h-24 w-full bg-gradient-to-r from-[#1A1D3D] via-[#271F55] to-[#0E313D] overflow-hidden">
              {isVerifiedForInput && verifiedProfile?.bannerUrl && !bannerImgError ? (
                <img
                  src={verifiedProfile.bannerUrl}
                  alt="Equipped FreeFire Banner"
                  onError={() => setBannerImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-indigo-950/90 via-[#1E1B4B] to-emerald-950/70" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F20] via-[#0D0F20]/45 to-transparent" />
              <div className="absolute top-2.5 left-3">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 backdrop-blur-md border border-emerald-400/40 text-emerald-200 text-[10px] font-extrabold uppercase">
                  Region: BD Only
                </span>
              </div>
              <div className="absolute top-2.5 right-3">
                {isVerifiedForInput && verifiedProfile ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/25 backdrop-blur-md border border-emerald-400/50 text-emerald-200 text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Lv.{verifiedProfile.level} · Ready</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500/20 backdrop-blur-md border border-amber-400/40 text-amber-200 text-[11px] font-bold">
                    <Search className="w-3.5 h-3.5" />
                    <span>Auto-Check BD</span>
                  </span>
                )}
              </div>
            </div>

            <div className="px-4 pb-4 -mt-7 relative z-10 flex items-end gap-3.5">
              <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-[#1A1E36] border-2 border-indigo-400/70 shadow-lg shrink-0 flex items-center justify-center">
                {isVerifiedForInput && verifiedProfile?.avatarUrl && !avatarImgError ? (
                  <img
                    src={verifiedProfile.avatarUrl}
                    alt={verifiedProfile.ign}
                    onError={() => setAvatarImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Gamepad2 className="w-7 h-7 text-indigo-300" />
                )}
                <span
                  className={`absolute bottom-0 inset-x-0 text-[10px] font-extrabold text-center py-0.5 tabular-nums ${
                    isVerifiedForInput
                      ? 'bg-emerald-600/95 text-white'
                      : 'bg-slate-800/95 text-slate-200'
                  }`}
                >
                  {isVerifiedForInput && verifiedProfile ? `Lv.${verifiedProfile.level}` : 'Lv.--'}
                </span>
              </div>

              <div className="min-w-0 flex-1 pt-7 space-y-1">
                <div
                  className={`rounded-xl border px-3 py-1.5 ${
                    isVerifiedForInput
                      ? 'bg-[#131629] border-emerald-400/50'
                      : 'bg-[#131629] border-white/15'
                  }`}
                >
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    In-Game Name
                  </p>
                  <p className="text-sm font-extrabold text-white truncate">
                    {isVerifiedForInput && verifiedProfile
                      ? verifiedProfile.ign
                      : 'Enter BD FreeFire UID'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-slate-400 font-mono truncate">
                    UID: {cleanUidInput || '---------'}
                  </span>
                  {isVerifiedForInput && verifiedProfile?.guildName && (
                    <span className="text-amber-300 font-semibold truncate">
                      Guild: {verifiedProfile.guildName}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-rose-300 font-semibold tabular-nums">
                    <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                    {isVerifiedForInput && verifiedProfile
                      ? `${verifiedProfile.likes.toLocaleString()} Likes`
                      : '-- Likes'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                FreeFire UID (BD Server Only) *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={uidInput}
                  onChange={(e) => setUidInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="e.g. 9186205295"
                  className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white font-mono focus:outline-none focus:border-[#6D5DF6]"
                />
                <button
                  type="button"
                  disabled={lookingUp}
                  onClick={() => void runTopUpUidCheck(uidInput)}
                  className="min-h-[46px] px-3 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold flex items-center gap-1 shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{lookingUp ? '...' : 'Check'}</span>
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                IGN (Auto-Detected)
              </label>
              <input
                type="text"
                readOnly
                value={isVerifiedForInput && verifiedProfile ? verifiedProfile.ign : ignInput}
                placeholder="Auto-fills from BD Server"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20]/80 border border-white/10 text-sm text-emerald-200 font-semibold focus:outline-none"
              />
            </div>
          </div>

          {lookupError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{lookupError}</span>
            </div>
          )}

          <div className="pt-3 border-t border-white/8 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-indigo-300">
                {selectedPkg ? selectedPkg.title : 'Select a package'}
              </span>
              <span className="font-semibold text-indigo-300 tabular-nums">
                Cost: {selectedPkg ? `${selectedPkg.coins} Coins` : '--'}
              </span>
            </div>
            <button
              type="submit"
              disabled={!selectedPkg || submitting || lookingUp || Boolean(lookupError)}
              className={`w-full min-h-[48px] rounded-xl font-semibold text-sm transition-colors ${
                selectedPkg && !submitting && !lookingUp && !lookupError
                  ? 'bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white'
                  : 'bg-slate-600/40 text-slate-400 cursor-not-allowed'
              }`}
            >
              {submitting
                ? 'Processing...'
                : lookingUp
                ? 'Checking BD Server UID...'
                : 'Buy Now'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Available Coins Card (Screenshot 11:16 AM) */}
      <div className="bg-gradient-to-br from-[#2C4CE5] via-[#2234A8] to-[#17216B] border border-indigo-400/25 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-100/85">Available Coins</p>
            <p className="text-3xl font-bold text-white tabular-nums mt-1">
              {availableCoins.toFixed(2)}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/25 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <Coins className="w-6 h-6" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onGoToAddCoins}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Coins</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'history' ? 'hub' : 'history')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Clock className="w-4 h-4" />
            <span>{viewMode === 'history' ? 'Select Product' : 'History'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-300">
        <span className="flex items-center gap-1">
          <Zap className="w-3.5 h-3.5 text-amber-300" /> Instant
        </span>
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-300" /> Secure
        </span>
        <span className="flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" /> Trusted
        </span>
        <span className="tabular-nums">24/7</span>
      </div>

      {viewMode === 'history' ? (
        <section className="bg-[#131629] border border-white/8 rounded-3xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white">Top Up Order History</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No Order Found.</p>
          ) : (
            <div className="divide-y divide-white/6">
              {orders.map((ord) => (
                <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{ord.packageTitle}</p>
                    <p className="text-xs text-slate-400">
                      UID {ord.uid} ({ord.ign}) · {ord.timestamp}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-amber-300 tabular-nums shrink-0">
                    -{ord.coins} Coins
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-white">Select Product</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => setViewMode('freefire')}
              className="bg-[#131629] hover:bg-[#1A1E36] border border-white/10 rounded-2xl p-4 flex flex-col items-center gap-3 transition-colors"
            >
              <div className="w-20 h-20 rounded-2xl overflow-hidden border border-white/10">
                <ResilientImage
                  src={APP_ASSETS.freeFireTopUpIcon}
                  alt="FreeFire"
                  fallbackTitle="FreeFire"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-sm font-bold text-white">FreeFire</span>
            </motion.button>
          </div>
        </section>
      )}
    </div>
  );
};
