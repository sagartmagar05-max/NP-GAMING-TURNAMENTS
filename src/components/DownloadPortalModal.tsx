import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import type { DownloadableFileItem } from '../types';

interface DownloadPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  onTriggerPwaInstall: () => Promise<boolean>;
}

export const DownloadPortalModal: React.FC<DownloadPortalModalProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isIOS,
  onTriggerPwaInstall,
}) => {
  const [apkAvailable, setApkAvailable] = useState(false);
  const [primaryApp, setPrimaryApp] = useState<DownloadableFileItem | null>(null);
  const [apkFiles, setApkFiles] = useState<DownloadableFileItem[]>([]);
  const [loadingApk, setLoadingApk] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(isIOS);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);

  const loadApkStatus = useCallback(async () => {
    setLoadingApk(true);
    try {
      const res = await fetch('/api/downloads', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          apkAvailable?: boolean;
          primaryApp?: DownloadableFileItem | null;
          files?: DownloadableFileItem[];
        };
        setApkAvailable(Boolean(data.apkAvailable && data.primaryApp));
        setPrimaryApp(data.primaryApp ?? null);
        setApkFiles(Array.isArray(data.files) ? data.files : []);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingApk(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void loadApkStatus();
    }
  }, [isOpen, loadApkStatus]);

  if (!isOpen) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const topLevelAppUrl = typeof window !== 'undefined' ? window.location.href : '/';

  const markDownloadStarted = (name: string) => {
    setDownloadingName(name);
    setTimeout(() => {
      setDownloadingName((curr) => (curr === name ? null : curr));
    }, 4500);
  };

  const handleInstallMobileApp = async () => {
    if (isInstallable) {
      const accepted = await onTriggerPwaInstall();
      if (accepted) {
        onClose();
        return;
      }
    }
    setShowInstallGuide((prev) => !prev);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="w-full sm:max-w-md bg-[#0E1022] border border-indigo-400/30 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#171A38] via-[#131629] to-[#111D2C] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={APP_ASSETS.logo}
              alt="NP Gaming Tournament"
              className="w-11 h-11 rounded-2xl object-cover border border-amber-400/50 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white truncate">
                NP Gaming Tournament
              </h3>
              <p className="text-[11px] text-emerald-300 font-semibold truncate">
                Official Mobile App &amp; Android APK
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close app download modal"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Primary APK / Mobile App Card */}
          <div className="bg-gradient-to-b from-[#171B36] to-[#101327] border border-white/10 rounded-3xl p-4 sm:p-5 text-center space-y-3.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {apkAvailable && primaryApp
                  ? `${primaryApp.fileName} · ${primaryApp.sizeLabel}`
                  : 'Android WebAPK & iOS Mobile App'}
              </span>
            </div>

            <div>
              <h4 className="text-xl font-extrabold text-white tracking-tight">
                {apkAvailable ? 'Download Official APK' : 'Install Mobile App'}
              </h4>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {apkAvailable
                  ? 'Download the official Android .apk directly to your phone, install it, and log in to enable required mobile permissions.'
                  : 'Install NP Battle directly to your phone Home Screen (Android Chrome / iOS Safari). Once logged in, grant Notifications & Camera/Photos permissions.'}
              </p>
            </div>

            {downloadingName && (
              <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-2xl px-3.5 py-2.5 text-xs text-emerald-200 flex items-center justify-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Downloading {downloadingName}... Open it from Chrome Downloads to install!</span>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              {apkAvailable && primaryApp ? (
                <>
                  <a
                    href="/api/download/apk"
                    download={primaryApp.fileName}
                    target={isInIframe ? '_blank' : undefined}
                    rel={isInIframe ? 'noopener noreferrer' : undefined}
                    onClick={() => markDownloadStarted(primaryApp.fileName)}
                    className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#FF4B2B] via-[#F97316] to-[#F59E0B] hover:brightness-110 text-white font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-orange-950/50 transition-all"
                  >
                    <Download className="w-4 h-4" />
                    <span>DOWNLOAD APK NOW! ({primaryApp.sizeLabel})</span>
                  </a>

                  {isInIframe && !isInstallable ? (
                    <a
                      href={topLevelAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] rounded-2xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/35 border border-[#8375FF]/45 text-indigo-100 font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition-colors"
                    >
                      <Smartphone className="w-4 h-4 text-sky-300" />
                      <span>OR OPEN IN CHROME TO INSTALL APP</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={handleInstallMobileApp}
                      className="w-full min-h-[44px] rounded-2xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/35 border border-[#8375FF]/45 text-indigo-100 font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition-colors"
                    >
                      <Smartphone className="w-4 h-4 text-sky-300" />
                      <span>
                        {isInstallable
                          ? 'OR INSTALL WEBAPP DIRECTLY (NO APK NEEDED)'
                          : 'HOW TO INSTALL APK / WEBAPP ON MOBILE'}
                      </span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {isInIframe && !isInstallable ? (
                    <a
                      href={topLevelAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#FF4B2B] via-[#F97316] to-[#F59E0B] hover:brightness-110 text-white font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-orange-950/50 transition-all"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>OPEN IN CHROME TO INSTALL APP</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={handleInstallMobileApp}
                      className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#FF4B2B] via-[#F97316] to-[#F59E0B] hover:brightness-110 text-white font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-orange-950/50 transition-all"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>
                        {isInstallable
                          ? 'INSTALL MOBILE APP NOW'
                          : isIOS
                          ? 'INSTALL ON IPHONE / IPAD (SAFARI)'
                          : 'INSTALL ON ANDROID CHROME'}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B0D1D] border border-white/10 text-[11px] text-slate-400">
                    <span>
                      {isInIframe
                        ? 'Chrome installs directly as a standalone Android App once opened outside frame.'
                        : 'Admin can also publish a custom .apk file from Admin Panel.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadApkStatus()}
                      disabled={loadingApk}
                      className="text-sky-300 font-bold flex items-center gap-1 shrink-0"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingApk ? 'animate-spin' : ''}`} />
                      <span>Check APK</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {showInstallGuide && (
              <div className="bg-[#0B0D1D] border border-sky-400/25 rounded-2xl p-3.5 text-left space-y-1.5 text-xs text-slate-200">
                <p className="font-bold text-sky-300 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>
                    {isIOS
                      ? 'iPhone / iPad Install Steps:'
                      : apkAvailable
                      ? 'Android APK Install Steps:'
                      : 'Android Chrome Install Steps:'}
                  </span>
                </p>
                {isIOS ? (
                  <>
                    <p>1. Open this site in <strong>Safari</strong> and tap the <strong>Share</strong> icon.</p>
                    <p>2. Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</p>
                  </>
                ) : apkAvailable ? (
                  <>
                    <p>1. Tap <strong>DOWNLOAD APK NOW!</strong> and open the `.apk` from Chrome Downloads.</p>
                    <p>2. If Android asks, tap <strong>Settings → Allow from this source → Install</strong>.</p>
                    <p>3. Open NP Battle, log in, and allow Notifications &amp; Camera/Photos permissions.</p>
                  </>
                ) : (
                  <>
                    <p>1. Tap Chrome menu (<strong>⋮</strong>) at the top-right.</p>
                    <p>2. Tap <strong>Install app</strong> / <strong>Add to Home screen</strong> → <strong>Install</strong>.</p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Extra Admin-Uploaded APK Versions if more than 1 */}
          {apkFiles.length > 1 && (
            <div className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Available APK Releases ({apkFiles.length})
              </h5>
              <div className="space-y-2">
                {apkFiles.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#131629] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {item.fileName} · {item.sizeLabel}
                      </p>
                    </div>
                    <a
                      href={item.downloadUrl}
                      download={item.fileName}
                      onClick={() => markDownloadStarted(item.fileName)}
                      className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>APK</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Permissions Info Requested After Mobile Login */}
          <div className="bg-[#131629] border border-white/10 rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Permissions Requested After Mobile Login</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-[11px] text-slate-300">
              <div className="flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Notifications — Match Room ID/Password &amp; Lucky Draw winner alerts</span>
              </div>
              <div className="flex items-center gap-2">
                <Camera className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>Camera &amp; Photos — Upload QR deposit &amp; winning screenshot proofs</span>
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>Offline Storage — Keep your account login &amp; wallet saved safely</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
