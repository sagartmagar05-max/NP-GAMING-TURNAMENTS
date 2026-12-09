import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  LogIn,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import {
  AppLanguage,
  DiamondOrder,
  MatchRosterEntry,
  ScreenshotProof,
  SupportConfig,
  UserProfile,
  WalletTransaction,
} from '../types';
import { ResilientImage } from './ResilientImage';
import { PWAInstallButton } from './PWAInstallButton';
import { getAllSealedVaults, saveSealedVault } from '../utils/vaultStorage';
import { unlockAudioContext } from '../utils/voiceAlerts';

export interface AuthSuccessPayload {
  token: string;
  adminUnlockToken?: string;
  user: UserProfile;
  transactions: WalletTransaction[];
  orders: DiamondOrder[];
  proofs: ScreenshotProof[];
  matchRosters?: Record<string, MatchRosterEntry[]>;
  sealedVault?: string;
}

interface AuthGateViewProps {
  language: AppLanguage;
  initialMode?: 'register' | 'login';
  defaultIdentifier?: string;
  preservedNotice?: string | null;
  supportConfig?: SupportConfig;
  permissionsAllGranted: boolean;
  onOpenPermissions: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onAuthSuccess: (payload: AuthSuccessPayload) => void;
}

function isReservedAdminEmailInput(val: string): boolean {
  const clean = val.trim().toLowerCase();
  const [local, domain] = clean.split('@');
  if (!local || !domain) return false;
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const normalized = `${local.split('+')[0].replace(/\./g, '')}@gmail.com`;
    return normalized === 'sagartmagar05@gmail.com';
  }
  return clean === 'sagartmagar05@gmail.com';
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  language,
  initialMode = 'register',
  defaultIdentifier = '',
  preservedNotice = null,
  supportConfig,
  permissionsAllGranted,
  onOpenPermissions,
  onChangeLanguage,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'register' | 'login' | 'owner-setup'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ownerInitialized, setOwnerInitialized] = useState<boolean>(true);
  const [adminEmail, setAdminEmail] = useState<string>('sagartmagar05@gmail.com');

  // Register fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState(() => {
    if (typeof window !== 'undefined') {
      const refParam = new URLSearchParams(window.location.search).get('ref')?.trim();
      if (refParam) return refParam;
    }
    return 'npgaming';
  });
  const [regPassword, setRegPassword] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [loginPassword, setLoginPassword] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (defaultIdentifier) {
      setIdentifier(defaultIdentifier);
    }
  }, [defaultIdentifier]);

  // One-time Owner Setup fields (only if owner account not yet created)
  const [ownerUsername, setOwnerUsername] = useState('gxmgr_987');
  const [ownerMobile, setOwnerMobile] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  useEffect(() => {
    let active = true;
    const syncOwnerAndRestore = async () => {
      try {
        const res = await fetch('/api/auth/owner-status', { cache: 'no-store' });
        const data = (await res.json()) as { initialized?: boolean; adminEmail?: string };
        if (!active) return;
        if (data.adminEmail) setAdminEmail(data.adminEmail);

        if (data.initialized) {
          setOwnerInitialized(true);
          return;
        }

        const vaults = await getAllSealedVaults();
        if (vaults.length > 0) {
          const restoreRes = await fetch('/api/auth/restore-vault', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vaults }),
          });
          if (restoreRes.ok) {
            const restoreData = (await restoreRes.json()) as { initialized?: boolean };
            if (!active) return;
            setOwnerInitialized(Boolean(restoreData.initialized));
            return;
          }
        }
        if (active) {
          setOwnerInitialized(Boolean(data.initialized));
        }
      } catch {
        // Ignore transient network errors
      }
    };
    void syncOwnerAndRestore();
    return () => {
      active = false;
    };
  }, []);

  const reservedEmailTypedInRegister = isReservedAdminEmailInput(email);
  const typingAdminInLogin =
    isReservedAdminEmailInput(identifier) || identifier.trim().toLowerCase() === 'gxmgr_987';

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissionsAllGranted) {
      setErrorMsg(
        language === 'ne'
          ? 'पहिले सबै आवश्यक मोबाइल पर्मिसन Allow गर्नुहोस्!'
          : 'Allow all required mobile permissions first before registering.'
      );
      onOpenPermissions();
      return;
    }
    if (reservedEmailTypedInRegister) {
      setErrorMsg(`${adminEmail} is a protected owner email and cannot be registered publicly.`);
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          username,
          mobile,
          email,
          referralCode,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Registration failed');
        setLoading(false);
        return;
      }
      const payload = data as AuthSuccessPayload;
      if (payload.sealedVault && payload.user) {
        saveSealedVault(payload.sealedVault, [
          payload.user.email,
          payload.user.username,
          payload.user.mobile,
        ]);
      }
      onAuthSuccess(payload);
    } catch {
      setErrorMsg('Network error while creating account.');
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissionsAllGranted) {
      setErrorMsg(
        language === 'ne'
          ? 'पहिले सबै आवश्यक मोबाइल पर्मिसन Allow गर्नुहोस् — पर्मिसन नदिई Login गर्न मिल्दैन!'
          : 'Allow all required mobile permissions first — entry is locked without permissions.'
      );
      onOpenPermissions();
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const sealedVaults = await getAllSealedVaults(identifier);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          password: loginPassword,
          sealedVaults,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Login failed');
        setLoading(false);
        return;
      }
      const payload = data as AuthSuccessPayload;
      if (payload.sealedVault && payload.user) {
        saveSealedVault(payload.sealedVault, [
          payload.user.email,
          payload.user.username,
          payload.user.mobile,
        ]);
      }
      onAuthSuccess(payload);
    } catch {
      setErrorMsg('Network error while signing in.');
      setLoading(false);
    }
  };

  const handleOwnerSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissionsAllGranted) {
      setErrorMsg('Allow all required mobile permissions first.');
      onOpenPermissions();
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/owner-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: 'gxmgr_987',
          lastName: 'Admin',
          username: ownerUsername.trim() || 'gxmgr_987',
          mobile: ownerMobile,
          email: adminEmail,
          password: ownerPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Owner security setup failed');
        setLoading(false);
        return;
      }
      const payload = data as AuthSuccessPayload;
      if (payload.sealedVault && payload.user) {
        saveSealedVault(payload.sealedVault, [
          payload.user.email,
          payload.user.username,
          payload.user.mobile,
        ]);
      }
      onAuthSuccess(payload);
    } catch {
      setErrorMsg('Network error while securing owner account.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090A16] text-slate-100 flex flex-col justify-center py-6 px-4 sm:px-6">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Hero Branding Panel */}
        <div className="lg:col-span-6 bg-[#131629] border border-white/10 rounded-3xl overflow-hidden flex flex-col justify-between">
          <div>
            <div className="relative h-56 sm:h-64">
              <ResilientImage
                src={APP_ASSETS.welcomeBanner}
                alt="Welcome to NP Gaming Tournament"
                fallbackTitle="NP Gaming Tournament"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#131629] via-[#090A16]/40 to-transparent" />
              <div className="absolute top-4 left-4 flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl overflow-hidden border border-indigo-400/40">
                  <ResilientImage
                    src={APP_ASSETS.logo}
                    alt="NP Gaming Tournament Logo"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="font-display text-lg font-bold text-white">NP Gaming Tournament</span>
              </div>
              <button
                type="button"
                onClick={() => onChangeLanguage(language === 'en' ? 'ne' : 'en')}
                className="absolute top-4 right-4 min-h-[38px] px-3 rounded-xl bg-black/55 backdrop-blur-md border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>{language === 'en' ? 'English' : 'नेपाली'}</span>
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div>
                <h1 className="text-2xl font-bold text-white">Welcome to NP Gaming Tournament</h1>
                <p className="text-xs sm:text-sm text-amber-300 font-semibold mt-1">
                  तपाईंलाई स्वागत छ हाम्रो NP Gaming Tournament मा!
                </p>
              </div>
              <p className="text-sm text-slate-400">
                Register or login to stay signed in permanently, join tournaments, voice-chat in 1v1 Tap-Tap, and watch live screen feeds.
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-3 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="text-slate-200">Certified Verified App</span>
                </div>
                <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-3 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-slate-200">Fastest Withdrawal</span>
                </div>
                <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-3 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-slate-200">5-Min QR Deposit Timer</span>
                </div>
                <div className="bg-[#0D0F20] border border-white/6 rounded-2xl p-3 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="text-slate-200">Protected Admin Proof</span>
                </div>
              </div>

              <PWAInstallButton variant="banner" />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-white/6 text-xs text-slate-400 flex items-center justify-between">
            <span>
              {mode === 'login' ? 'Account Wallet Protection' : 'New Account Starting Balance'}
            </span>
            <span className="font-mono font-bold text-emerald-300">
              {mode === 'login' ? 'Saved After Logout' : '0.00 Coins'}
            </span>
          </div>
        </div>

        {/* Right Register / Login / Owner Setup Panel */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-6 bg-[#131629] border border-white/10 rounded-3xl p-5 sm:p-7 flex flex-col justify-center space-y-5"
        >
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0D0F20] border border-white/8 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                mode === 'register'
                  ? 'bg-[#6D5DF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>REGISTER</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                mode === 'login' || mode === 'owner-setup'
                  ? 'bg-[#6D5DF6] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>LOGIN</span>
            </button>
          </div>

          {!permissionsAllGranted ? (
            <div className="bg-amber-500/15 border border-amber-400/45 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-100 leading-relaxed">
                  <p className="font-extrabold text-amber-200">
                    पर्मिसन अनिबार्य छ (Permissions Required to Enter)
                  </p>
                  <p className="text-amber-100/85 mt-0.5">
                    Allow Notifications, Microphone, Camera, Overlay &amp; Storage permissions first — Login &amp; App entry stay locked otherwise.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  unlockAudioContext();
                  onOpenPermissions();
                }}
                className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Allow All Mobile Permissions Now</span>
              </button>
            </div>
          ) : (
            <div className="bg-emerald-500/12 border border-emerald-400/35 rounded-2xl px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>All Required Mobile Permissions Allowed ✓</span>
              </span>
              <button
                type="button"
                onClick={onOpenPermissions}
                className="text-[11px] font-bold text-emerald-300 underline shrink-0"
              >
                Review
              </button>
            </div>
          )}

          {preservedNotice && mode === 'login' && (
            <div className="bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs sm:text-sm rounded-2xl px-4 py-3 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{preservedNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs sm:text-sm rounded-2xl px-4 py-3">
              {errorMsg}
            </div>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First Name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last Name"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Username *</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Mobile Number *
                </label>
                <div className="flex items-center gap-2">
                  <span className="min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm font-mono text-slate-300 flex items-center">
                    +977
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="98XXXXXXXX"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm font-mono text-white focus:outline-none focus:border-[#6D5DF6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                />
                {reservedEmailTypedInRegister && (
                  <p className="mt-1.5 text-xs text-rose-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {adminEmail} is locked for the owner only and cannot be used for public signup.
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Referral Code (Friend&apos;s Code or &apos;npgaming&apos;)
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="Enter friend's referral code or npgaming"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm font-mono text-indigo-300 focus:outline-none focus:border-[#6D5DF6]"
                />
              </div>

              <div className="relative">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Password * (min 6 characters)
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 bottom-1 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading || reservedEmailTypedInRegister}
                className="w-full min-h-[48px] rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'CREATING ACCOUNT...' : 'SIGNUP (0 COINS START)'}
              </button>

              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full min-h-[44px] rounded-xl bg-rose-600/85 hover:bg-rose-600 text-white font-bold text-sm transition-colors"
              >
                ALREADY REGISTERED? LOGIN
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Email, Username, or +977 Mobile *
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your email, username, or mobile"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                />
                {typingAdminInLogin && (
                  <div className="mt-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                    <span>Protected Owner Account — enter your single Admin Password below.</span>
                  </div>
                )}
              </div>

              <div className="relative">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {typingAdminInLogin ? 'Admin Password *' : 'Password *'}
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={typingAdminInLogin ? 'Enter single admin password' : 'Enter password'}
                  className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white focus:outline-none focus:border-[#6D5DF6]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 bottom-1 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white font-bold text-sm transition-colors disabled:opacity-60"
              >
                {loading ? 'SIGNING IN...' : 'LOGIN'}
              </button>

              {!ownerInitialized && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('owner-setup');
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 font-semibold text-xs flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>First-Time Owner Setup ({adminEmail})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('register');
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#1A1E36] hover:bg-[#232847] border border-white/10 text-slate-200 font-semibold text-sm transition-colors"
              >
                NEW HERE? REGISTER AN ACCOUNT
              </button>
            </form>
          )}

          {mode === 'owner-setup' && !ownerInitialized && (
            <form onSubmit={handleOwnerSetup} className="space-y-3.5">
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 text-xs text-emerald-200 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Secure Owner Account ({adminEmail})</p>
                  <p className="text-emerald-200/80 mt-0.5">
                    Set your single Admin Password once. After setup, this email is permanently locked to your password.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Owner Username *</label>
                  <input
                    type="text"
                    required
                    value={ownerUsername}
                    onChange={(e) => setOwnerUsername(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">+977 Mobile *</label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={ownerMobile}
                    onChange={(e) => setOwnerMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="98XXXXXXXX"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0F20] border border-white/10 text-sm font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Admin Password * (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Create single admin password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
              >
                {loading ? 'LOCKING OWNER ACCOUNT...' : 'SET OWNER PASSWORD & ENTER'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('login');
                }}
                className="w-full min-h-[42px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold"
              >
                Back to Login
              </button>
            </form>
          )}

          {supportConfig?.whatsappUrl && (
            <a
              href={supportConfig.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] px-4 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-white text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <img
                  src={APP_ASSETS.whatsappLogo}
                  alt="WhatsApp Customer Support"
                  className="w-7 h-7 rounded-xl object-cover border border-emerald-400/50 shrink-0"
                />
                <span className="truncate">Need Help? WhatsApp Customer Support</span>
              </span>
              <span className="text-emerald-300 shrink-0">Open &gt;</span>
            </a>
          )}
        </motion.div>
      </div>
    </div>
  );
};
