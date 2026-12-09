import React, { useEffect, useState } from 'react';
import { ChevronRight, Download, Smartphone, WifiOff } from 'lucide-react';
import { APP_ASSETS } from '../data/appData';
import type { DownloadableFileItem } from '../types';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { DownloadPortalModal } from './DownloadPortalModal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'menu-row';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showPortalModal, setShowPortalModal] = useState(false);
  const [apkAvailable, setApkAvailable] = useState(false);
  const [primaryApp, setPrimaryApp] = useState<DownloadableFileItem | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/downloads', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          apkAvailable?: boolean;
          primaryApp?: DownloadableFileItem | null;
        };
      })
      .then((data) => {
        if (!active || !data) return;
        setApkAvailable(Boolean(data.apkAvailable && data.primaryApp));
        setPrimaryApp(data.primaryApp ?? null);
      })
      .catch(() => {
        // Ignore transient fetch errors
      });
    return () => {
      active = false;
    };
  }, []);

  const handleInstallAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowPortalModal(true);
  };

  return (
    <>
      {variant === 'header' && (
        <button
          type="button"
          onClick={() => setShowPortalModal(true)}
          title={apkAvailable ? 'Download Official Android APK' : 'Install NP Battle Mobile App'}
          aria-label="Download APK or Install App"
          className="h-8 px-2.5 rounded-full bg-gradient-to-r from-orange-500/25 to-emerald-600/25 hover:from-orange-500/40 hover:to-emerald-600/40 border border-amber-400/45 text-amber-100 text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          {apkAvailable ? (
            <Download className="w-3.5 h-3.5 text-amber-300" />
          ) : (
            <Smartphone className="w-3.5 h-3.5 text-amber-300" />
          )}
          <span className="hidden sm:inline">
            {apkAvailable ? 'APK' : isInstalled ? 'App' : 'Install'}
          </span>
          <span className="sm:hidden">{apkAvailable ? 'APK' : 'App'}</span>
        </button>
      )}

      {variant === 'banner' && (
        <div className="bg-[#0D0F20] border border-amber-400/35 rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={APP_ASSETS.logo}
                alt="NP Battle App Icon"
                className="w-11 h-11 rounded-xl object-cover border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-white truncate">
                  {apkAvailable
                    ? 'Download Official App (APK)'
                    : 'Install NP Battle Mobile App'}
                </p>
                <p className="text-[11px] text-emerald-300 truncate">
                  {apkAvailable
                    ? `Official Android .apk (${primaryApp?.sizeLabel || 'APK'}) · Login & allow permissions`
                    : 'Android & iOS Home Screen App · Safe login & device permissions'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPortalModal(true)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold shrink-0 transition-colors"
            >
              Guide
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {apkAvailable && primaryApp ? (
              <>
                <a
                  href="/api/download/apk"
                  download={primaryApp.fileName}
                  target={typeof window !== 'undefined' && window.self !== window.top ? '_blank' : undefined}
                  rel={typeof window !== 'undefined' && window.self !== window.top ? 'noopener noreferrer' : undefined}
                  className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-[#FF4B2B] via-[#F97316] to-[#F59E0B] hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DOWNLOAD APK NOW!</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowPortalModal(true)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/35 border border-[#8375FF]/40 text-indigo-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{isIOS ? 'INSTALL FOR iOS' : 'APK & WEBAPP GUIDE'}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleInstallAction()}
                  className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-[#FF4B2B] via-[#F97316] to-[#F59E0B] hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition-all"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>
                    {isInstallable
                      ? 'INSTALL MOBILE APP NOW'
                      : 'INSTALL MOBILE APP (ANDROID / iOS)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPortalModal(true)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#6D5DF6]/20 hover:bg-[#6D5DF6]/35 border border-[#8375FF]/40 text-indigo-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>APK &amp; INSTALL INFO</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {variant === 'menu-row' && (
        <button
          type="button"
          onClick={() => setShowPortalModal(true)}
          className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between hover:bg-white/[0.03] transition-colors text-left"
        >
          <span className="flex items-center gap-3">
            <Download className="w-5 h-5 text-emerald-400" />
            <span className="text-sm font-medium text-white">
              Download APK / Install Mobile App
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      )}

      <DownloadPortalModal
        isOpen={showPortalModal}
        onClose={() => setShowPortalModal(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onTriggerPwaInstall={install}
      />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached data active</span>
    </div>
  );
};
