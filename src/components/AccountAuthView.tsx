import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Camera,
  ChevronRight,
  Coins,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Gamepad2,
  Gift,
  Globe,
  Headphones,
  HelpCircle,
  Info,
  KeyRound,
  LogOut,
  Megaphone,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  Trophy,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import { AppLanguage, DiamondOrder, ProofCategory, SupportConfig, UserProfile } from '../types';
import { ResilientImage } from './ResilientImage';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountAuthViewProps {
  user: UserProfile;
  orders: DiamondOrder[];
  language: AppLanguage;
  pendingAdminCount: number;
  supportConfig: SupportConfig;
  onChangeLanguage: (lang: AppLanguage) => void;
  onUpdateProfile: (payload: Partial<UserProfile>) => Promise<boolean>;
  onResetPassword: (oldPassword: string, newPassword: string) => Promise<boolean>;
  onNavigateWallet: (subView: 'overview' | 'add' | 'withdraw' | 'proofs' | 'admin') => void;
  onNavigatePlay: () => void;
  onOpenProofModal: (category: ProofCategory, defaultRef?: string, defaultAmount?: string) => void;
  onOpenPermissions: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

type AccountSubPage =
  | 'menu'
  | 'profile'
  | 'orders'
  | 'statistics'
  | 'rewards'
  | 'referrals'
  | 'announcement'
  | 'leaderboard'
  | 'tutorial'
  | 'about'
  | 'support'
  | 'terms'
  | 'language';

export const AccountAuthView: React.FC<AccountAuthViewProps> = ({
  user,
  orders,
  language,
  pendingAdminCount,
  supportConfig,
  onChangeLanguage,
  onUpdateProfile,
  onResetPassword,
  onNavigateWallet,
  onNavigatePlay,
  onOpenProofModal,
  onOpenPermissions,
  onLogout,
  onNotify,
}) => {
  const [subPage, setSubPage] = useState<AccountSubPage>('menu');
  const [leaderboardTitle, setLeaderboardTitle] = useState('Leaderboard');

  // Edit Profile Form State
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [dob, setDob] = useState(user.dob);
  const [gender, setGender] = useState<'Male' | 'Female'>(user.gender);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const totalBalance = user.depositBalance + user.winningBalance + user.earnedCoins;
  const activeAvatar = user.avatarUrl || APP_ASSETS.logo;

  const resizeAvatarFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
          const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });

  const handleAvatarChange = async (file?: File) => {
    if (!file) return;
    setAvatarBusy(true);
    try {
      const dataUrl = await resizeAvatarFile(file);
      const ok = await onUpdateProfile({ avatarUrl: dataUrl });
      if (ok) {
        onNotify('Profile photo updated!');
      }
    } catch {
      onNotify('Please select a valid photo file (JPG/PNG/WebP).');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    const ok = await onUpdateProfile({ avatarUrl: '' });
    setAvatarBusy(false);
    if (ok) {
      onNotify('Profile photo reset to default.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onUpdateProfile({ firstName, lastName, dob, gender });
    if (ok) {
      onNotify('Profile updated successfully.');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onResetPassword(oldPassword, newPassword);
    if (ok) {
      setOldPassword('');
      setNewPassword('');
    }
  };

  const handleShareApp = async () => {
    const code = user.ownReferralCode || user.referralCode;
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?ref=${encodeURIComponent(code)}`
        : '';
    const shareText = inviteUrl
      ? `Join NP Gaming Tournament using my referral code: ${code}\n${inviteUrl}`
      : `Join NP Gaming Tournament using my referral code: ${code}`;
    try {
      await navigator.clipboard.writeText(shareText);
      onNotify(`Copied referral invite link & code: ${code}`);
    } catch {
      onNotify(`Share code: ${code}`);
    }
  };

  if (subPage === 'profile') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubPage('menu')}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#131629] border border-white/10 text-white flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-white">My Profile</h2>
        </div>

        <form
          onSubmit={handleSaveProfile}
          className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/8">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-indigo-400/50 bg-[#0D0F20] shrink-0">
                <ResilientImage src={activeAvatar} alt={user.username} className="w-full h-full object-cover" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Profile Photo &amp; Details</h3>
                <p className="text-[11px] text-slate-400">
                  Your photo shows in Header, Messenger &amp; Voice Calls
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="min-h-[38px] px-3.5 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>{avatarBusy ? 'Saving...' : 'Change Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarBusy}
                  className="hidden"
                  onChange={(e) => {
                    void handleAvatarChange(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {user.avatarUrl && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={() => void handleRemoveAvatar()}
                  aria-label="Remove profile photo"
                  className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-bold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">First Name</label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Last Name</label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Username *</label>
              <input
                type="text"
                disabled
                value={user.username}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20]/60 border border-white/8 text-sm text-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20]/60 border border-white/8 text-sm text-slate-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Mobile Number (+977)</label>
              <input
                type="text"
                disabled
                value={`+977 ${user.mobile}`}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20]/60 border border-white/8 text-sm font-mono text-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-400 mb-1.5">Gender</p>
            <div className="grid grid-cols-2 gap-3">
              {(['Male', 'Female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`min-h-[44px] rounded-xl border text-sm font-medium ${
                    gender === g
                      ? 'bg-[#211E4D] border-[#6D5DF6] text-white'
                      : 'bg-[#0D0F20] border-white/8 text-slate-300'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white font-bold text-sm"
          >
            UPDATE PROFILE
          </button>
        </form>

        <form
          onSubmit={handlePasswordSubmit}
          className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Reset Password</h3>
          </div>

          <div className="relative">
            <input
              type={showOldPw ? 'text' : 'password'}
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="Old Password"
              className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => setShowOldPw((v) => !v)}
              className="absolute right-2 top-1 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400"
            >
              {showOldPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="relative">
            <input
              type={showNewPw ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password"
              className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl bg-[#0D0F20] border border-white/10 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => setShowNewPw((v) => !v)}
              className="absolute right-2 top-1 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400"
            >
              {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] text-white font-bold text-sm"
          >
            RESET
          </button>
        </form>
      </div>
    );
  }

  if (subPage === 'orders') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubPage('menu')}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#131629] border border-white/10 text-white flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-white">My Order</h2>
        </div>

        {orders.length === 0 ? (
          <div className="py-28 text-center text-base font-bold text-white">No Order Found.</div>
        ) : (
          <div className="bg-[#131629] border border-white/8 rounded-3xl p-5 divide-y divide-white/8">
            {orders.map((ord) => (
              <div key={ord.id} className="py-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-white">{ord.packageTitle}</p>
                  <p className="text-xs text-slate-400">
                    UID {ord.uid} ({ord.ign}) · {ord.timestamp}
                  </p>
                </div>
                <span className="text-sm font-bold text-amber-300 tabular-nums">
                  {ord.coins} Coins
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (subPage === 'language') {
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubPage('menu')}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#131629] border border-white/10 text-white flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-white">Change Language</h2>
        </div>

        <div className="bg-[#131629] border border-white/8 rounded-3xl p-5 space-y-3">
          {(
            [
              { id: 'en', label: 'English' },
              { id: 'ne', label: 'नेपाली (Nepali)' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChangeLanguage(opt.id);
                setSubPage('menu');
              }}
              className={`w-full min-h-[52px] px-4 rounded-2xl border text-left text-sm font-semibold flex items-center justify-between ${
                language === opt.id
                  ? 'bg-[#211E4D] border-[#6D5DF6] text-white'
                  : 'bg-[#0D0F20] border-white/8 text-slate-300'
              }`}
            >
              <span>{opt.label}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (subPage !== 'menu') {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubPage('menu')}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#131629] border border-white/10 text-white flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-bold text-white capitalize">
            {subPage === 'leaderboard' ? leaderboardTitle : subPage}
          </h2>
        </div>

        <div className="bg-[#131629] border border-white/8 rounded-3xl p-5 sm:p-6 space-y-4">
          {subPage === 'statistics' && (
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-[#0D0F20] rounded-2xl p-4">
                <p className="text-2xl font-bold text-white tabular-nums">{user.matchesPlayed}</p>
                <p className="text-xs text-slate-400 mt-1">Matches Played</p>
              </div>
              <div className="bg-[#0D0F20] rounded-2xl p-4">
                <p className="text-2xl font-bold text-white tabular-nums">{user.totalKilled}</p>
                <p className="text-xs text-slate-400 mt-1">Total Killed</p>
              </div>
              <div className="bg-[#0D0F20] rounded-2xl p-4">
                <p className="text-2xl font-bold text-amber-300 tabular-nums">₹{user.amountWon}</p>
                <p className="text-xs text-slate-400 mt-1">Amount Won</p>
              </div>
            </div>
          )}

          {subPage === 'referrals' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                Share your unique referral code{' '}
                <span className="font-mono font-bold text-indigo-300">
                  {user.ownReferralCode || user.referralCode}
                </span>{' '}
                or invite link with friends when they register.
              </p>
              {typeof window !== 'undefined' && (
                <div className="bg-[#0D0F20] border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-slate-300 break-all">
                  {`${window.location.origin}/?ref=${encodeURIComponent(
                    user.ownReferralCode || user.referralCode
                  )}`}
                </div>
              )}
              <button
                type="button"
                onClick={handleShareApp}
                className="min-h-[44px] px-5 rounded-xl bg-[#6D5DF6] text-white text-sm font-semibold"
              >
                Copy Referral Invite &amp; Link
              </button>
            </div>
          )}

          {subPage === 'rewards' && (
            <p className="text-sm text-slate-300">
              Earned Ad &amp; Reward Coins: <strong className="text-amber-300">{user.earnedCoins.toFixed(2)}</strong>
            </p>
          )}

          {subPage === 'announcement' && (
            <div className="space-y-2 text-sm text-slate-300">
              <p className="font-semibold text-white">Important Platform Rules</p>
              <p>· Multiple accounts are strictly prohibited.</p>
              <p>· Do NOT pay with NMB Bank on Instant QR deposits.</p>
              <p>· Always upload a clear payment or victory screenshot proof for review.</p>
            </div>
          )}

          {subPage === 'leaderboard' && (
            <div className="space-y-2 text-sm text-slate-300">
              <p>Seasonal rankings update automatically as match results and verified winnings are recorded.</p>
            </div>
          )}

          {subPage === 'tutorial' && (
            <div className="space-y-2 text-sm text-slate-300">
              <p>1. Open Earn / Wallet -&gt; Add QR and enter your amount.</p>
              <p>2. Scan the QR code using FonePay / eSewa / Mobile Banking (avoid NMB Bank).</p>
              <p>3. Upload your payment screenshot proof. Once approved as Success by the admin, coins credit to your wallet.</p>
              <p>4. Join any FreeFire room or Top Up FreeFire Diamonds.</p>
            </div>
          )}

          {subPage === 'about' && (
            <p className="text-sm text-slate-300">
              NP Gaming Tournament (Version 11) — Competitive mobile esports tournaments, FreeFire diamond top-ups, and instant QR wallet management.
            </p>
          )}

          {subPage === 'support' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 bg-[#0D0F20] border border-emerald-500/35 rounded-2xl p-4">
                <div className="w-14 h-14 rounded-2xl overflow-hidden border border-emerald-400/50 shrink-0">
                  <ResilientImage
                    src={APP_ASSETS.whatsappLogo}
                    alt="WhatsApp Customer Support"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white">WhatsApp 24/7 Customer Support</p>
                  <p className="text-xs text-slate-300 mt-0.5 truncate">
                    {supportConfig.whatsappDisplay ||
                      'Admin can set official WhatsApp number/link in Admin Panel.'}
                  </p>
                </div>
              </div>

              {supportConfig.whatsappUrl ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <a
                    href={supportConfig.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2.5 transition-colors"
                  >
                    <img
                      src={APP_ASSETS.whatsappLogo}
                      alt="WhatsApp"
                      className="w-6 h-6 rounded-lg object-cover"
                    />
                    <span>Chat on WhatsApp</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(supportConfig.whatsappUrl);
                        onNotify('WhatsApp support link copied!');
                      } catch {
                        onNotify(supportConfig.whatsappUrl);
                      }
                    }}
                    className="min-h-[48px] px-4 rounded-xl bg-[#0D0F20] hover:bg-[#191D38] border border-white/15 text-slate-200 text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <Copy className="w-4 h-4 text-emerald-400" />
                    <span>Copy WhatsApp Link</span>
                  </button>
                </div>
              ) : (
                <div className="bg-amber-500/10 border border-amber-400/30 rounded-2xl p-3.5 text-xs text-amber-200">
                  WhatsApp Customer Support link is not configured yet.
                  {user.isMainAdmin && ' Open Admin Review to save your official WhatsApp number or link.'}
                </div>
              )}

              {user.isMainAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigateWallet('admin')}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-bold"
                >
                  Change WhatsApp Support Link in Admin Review
                </button>
              )}

              <p className="text-xs text-slate-400">
                Need help with QR deposits, diamond top-ups, or tournament rooms? Message us directly on WhatsApp or upload your screenshot proof in Earn -&gt; Proofs.
              </p>
            </div>
          )}

          {subPage === 'terms' && (
            <p className="text-sm text-slate-300">
              Fair play is mandatory. Teaming, glitch abuse, emulators in mobile-only rooms, or doctored payment screenshots result in rejection and account suspension.
            </p>
          )}
        </div>
      </div>
    );
  }

  // Main Account Menu (matches Screenshots 11:17 AM)
  const menuRows: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    action: () => void;
    highlight?: string;
  }[] = [
    { label: 'My Profile', icon: User, action: () => setSubPage('profile') },
    { label: 'My Wallet', icon: Wallet, action: () => onNavigateWallet('overview') },
    { label: 'My Matches', icon: Gamepad2, action: onNavigatePlay },
    {
      label: 'Claim Winning',
      icon: Trophy,
      action: () => onOpenProofModal('Match Winning', 'Match #9486', '1343.52'),
    },
    { label: 'My Order', icon: ShoppingCart, action: () => setSubPage('orders') },
    { label: 'My Statistics', icon: BarChart3, action: () => setSubPage('statistics') },
    { label: 'My Rewards', icon: Gift, action: () => setSubPage('rewards') },
    { label: 'My Referrals', icon: Users, action: () => setSubPage('referrals') },
    { label: 'Announcement', icon: Megaphone, action: () => setSubPage('announcement') },
    {
      label: 'Top Players',
      icon: Star,
      action: () => {
        setLeaderboardTitle('Top Players');
        setSubPage('leaderboard');
      },
    },
    {
      label: 'Leaderboard',
      icon: Award,
      action: () => {
        setLeaderboardTitle('Leaderboard');
        setSubPage('leaderboard');
      },
    },
    {
      label: 'Jersey Leaderboard',
      icon: Award,
      action: () => {
        setLeaderboardTitle('Jersey Leaderboard');
        setSubPage('leaderboard');
      },
    },
    { label: 'App Tutorial', icon: HelpCircle, action: () => setSubPage('tutorial') },
    { label: 'About us', icon: Info, action: () => setSubPage('about') },
    { label: 'Customer Support', icon: Headphones, action: () => setSubPage('support') },
    { label: 'Share App', icon: Share2, action: handleShareApp },
    { label: 'Mobile App Permissions', icon: ShieldCheck, action: onOpenPermissions },
    { label: 'Terms & Conditions', icon: FileText, action: () => setSubPage('terms') },
    { label: 'Change Language', icon: Globe, action: () => setSubPage('language') },
    { label: 'Logout', icon: LogOut, action: onLogout },
  ];

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* User Summary Header */}
      <div className="bg-[#131629] border border-white/8 rounded-3xl p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <label className="relative w-16 h-16 rounded-2xl overflow-hidden border border-indigo-400/40 shrink-0 cursor-pointer group">
            <ResilientImage
              src={activeAvatar}
              alt={user.username}
              className="w-full h-full object-cover"
            />
            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-[9px] font-bold text-white flex items-center justify-center gap-1">
              <Camera className="w-2.5 h-2.5" />
              <span>Photo</span>
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={avatarBusy}
              className="hidden"
              onChange={(e) => {
                void handleAvatarChange(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </label>
          <div className="space-y-1 min-w-0">
            <p className="text-sm text-slate-300 truncate">
              Username : <span className="font-bold text-white">{user.username}</span>
            </p>
            <p className="text-sm text-slate-300 flex items-center gap-1.5 tabular-nums">
              Balance : <Coins className="w-4 h-4 text-amber-400" />
              <span className="font-bold text-white">{totalBalance.toFixed(2)}</span>
            </p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSubPage('profile')}
          className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white shrink-0"
        >
          Edit
        </button>
      </div>

      {/* Purple Stats Strip */}
      <div className="bg-[#6D5DF6] rounded-2xl p-4 grid grid-cols-3 text-center text-white divide-x divide-white/25">
        <div>
          <p className="text-lg font-bold tabular-nums">{user.matchesPlayed}</p>
          <p className="text-xs opacity-90">Matches Played</p>
        </div>
        <div>
          <p className="text-lg font-bold tabular-nums">{user.totalKilled}</p>
          <p className="text-xs opacity-90">Total Killed</p>
        </div>
        <div>
          <p className="text-lg font-bold tabular-nums flex items-center justify-center gap-1">
            <Coins className="w-4 h-4 text-amber-300" />
            {user.amountWon}
          </p>
          <p className="text-xs opacity-90">Amount Won</p>
        </div>
      </div>

      {/* Admin / Third Admin Entry */}
      {user.isAdmin && (
        <button
          type="button"
          onClick={() => onNavigateWallet('admin')}
          className="w-full min-h-[54px] px-4 py-3 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 flex items-center justify-between transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-bold">
            <ShieldAlert className="w-5 h-5 text-emerald-400" />
            <span>
              {user.isMainAdmin
                ? 'Admin Monitor (Online / Offline / Joined), Third Admins & Proof Review'
                : 'Third Admin Panel (Top Up & Room ID/PW Only)'}{' '}
              {pendingAdminCount > 0 ? `· ${pendingAdminCount} Pending` : ''}
            </span>
          </span>
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Menu List */}
      <div className="bg-[#131629] border border-white/8 rounded-3xl divide-y divide-white/8 overflow-hidden">
        {/* Push Notification Toggle */}
        <div className="px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-indigo-400" />
            <span className="text-sm font-medium text-white">Push Notification</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={user.pushNotifications}
            onClick={() => onUpdateProfile({ pushNotifications: !user.pushNotifications })}
            className={`w-12 h-7 rounded-full transition-colors p-1 ${
              user.pushNotifications ? 'bg-sky-500' : 'bg-slate-700'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                user.pushNotifications ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {menuRows.map((row) => {
          const Icon = row.icon;
          const isSupportRow = row.label === 'Customer Support';
          return (
            <button
              key={row.label}
              type="button"
              onClick={row.action}
              className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-white/[0.03] transition-colors text-left"
            >
              <span className="flex items-center gap-3">
                {isSupportRow ? (
                  <img
                    src={APP_ASSETS.whatsappLogo}
                    alt="WhatsApp Support"
                    className="w-6 h-6 rounded-lg object-cover border border-emerald-400/40 shrink-0"
                  />
                ) : (
                  <Icon
                    className={`w-5 h-5 ${
                      row.label === 'Logout' ? 'text-rose-400' : 'text-indigo-400'
                    }`}
                  />
                )}
                <span className="text-sm font-medium text-white">
                  {isSupportRow ? 'Customer Support (WhatsApp)' : row.label}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          );
        })}

        <PWAInstallButton variant="menu-row" />
      </div>

      <p className="text-center text-xs font-medium text-slate-400 pb-2">Version : 11</p>
    </div>
  );
};
