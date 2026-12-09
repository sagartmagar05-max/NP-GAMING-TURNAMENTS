import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  HardDrive,
  Layers,
  Lock,
  Mic,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppLanguage,
  DevicePermissionState,
  RequiredPermissionsSnapshot,
} from '../types';
import {
  getPermissionsGrantFlags,
  savePermissionsGrantFlags,
} from '../utils/vaultStorage';
import { unlockAudioContext } from '../utils/voiceAlerts';

export function isPermissionSatisfied(state: DevicePermissionState): boolean {
  return state === 'granted' || state === 'unsupported';
}

export async function evaluateDevicePermissions(): Promise<RequiredPermissionsSnapshot> {
  if (typeof window === 'undefined') {
    return {
      notifications: 'unsupported',
      microphone: 'unsupported',
      camera: 'unsupported',
      overlayScreen: 'prompt',
      storage: 'unsupported',
      allGranted: false,
    };
  }

  const savedFlags = getPermissionsGrantFlags();

  // 1. Notifications
  let notifications: DevicePermissionState = 'prompt';
  if (!('Notification' in window)) {
    notifications = savedFlags.notifications ? 'granted' : 'unsupported';
  } else {
    const perm = Notification.permission;
    notifications =
      perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'prompt';
  }

  // 2. Microphone & Voice
  let microphone: DevicePermissionState = savedFlags.microphone ? 'granted' : 'prompt';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    microphone = 'unsupported';
  } else if (navigator.permissions && navigator.permissions.query) {
    try {
      const res = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (res.state === 'granted') microphone = 'granted';
      else if (res.state === 'denied') microphone = 'denied';
      else if (!savedFlags.microphone) microphone = 'prompt';
    } catch {
      // Keep saved or prompt
    }
  }

  // 3. Camera & Media Screenshots
  let camera: DevicePermissionState = savedFlags.camera ? 'granted' : 'prompt';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    camera = 'unsupported';
  } else if (navigator.permissions && navigator.permissions.query) {
    try {
      const res = await navigator.permissions.query({
        name: 'camera' as PermissionName,
      });
      if (res.state === 'granted') camera = 'granted';
      else if (res.state === 'denied') camera = 'denied';
      else if (!savedFlags.camera) camera = 'prompt';
    } catch {
      // Keep saved or prompt
    }
  }

  // 4. Overlay Folding & Screen Share Authorization
  const overlayScreen: DevicePermissionState = savedFlags.overlayScreen
    ? 'granted'
    : 'prompt';

  // 5. Persistent Offline Login Storage
  let storage: DevicePermissionState = savedFlags.storage ? 'granted' : 'prompt';
  if (navigator.storage && navigator.storage.persisted) {
    try {
      const persisted = await navigator.storage.persisted();
      if (persisted) storage = 'granted';
    } catch {
      // keep flag state
    }
  } else if (typeof localStorage !== 'undefined' && savedFlags.storage) {
    storage = 'granted';
  }

  const allGranted =
    isPermissionSatisfied(notifications) &&
    isPermissionSatisfied(microphone) &&
    isPermissionSatisfied(camera) &&
    isPermissionSatisfied(overlayScreen) &&
    isPermissionSatisfied(storage);

  return {
    notifications,
    microphone,
    camera,
    overlayScreen,
    storage,
    allGranted,
  };
}

interface MobilePermissionsModalProps {
  isOpen: boolean;
  language: AppLanguage;
  username?: string;
  mandatoryBlock?: boolean;
  onClose: () => void;
  onPermissionsChange?: (snapshot: RequiredPermissionsSnapshot) => void;
  onUpdatePushPreference?: (enabled: boolean) => Promise<boolean>;
  onNotify: (msg: string) => void;
}

export const MobilePermissionsModal: React.FC<MobilePermissionsModalProps> = ({
  isOpen,
  language,
  username,
  mandatoryBlock = false,
  onClose,
  onPermissionsChange,
  onUpdatePushPreference,
  onNotify,
}) => {
  const [snapshot, setSnapshot] = useState<RequiredPermissionsSnapshot>({
    notifications: 'prompt',
    microphone: 'prompt',
    camera: 'prompt',
    overlayScreen: 'prompt',
    storage: 'prompt',
    allGranted: false,
  });
  const [requestingKey, setRequestingKey] = useState<string | null>(null);

  const syncCurrentStates = useCallback(async () => {
    const next = await evaluateDevicePermissions();
    setSnapshot(next);
    onPermissionsChange?.(next);
    return next;
  }, [onPermissionsChange]);

  useEffect(() => {
    if (isOpen) {
      void syncCurrentStates();
    }
  }, [isOpen, syncCurrentStates]);

  if (!isOpen) return null;

  const isNepali = language === 'ne';

  const markFlag = (key: string, val: boolean) => {
    const existing = getPermissionsGrantFlags();
    savePermissionsGrantFlags({ ...existing, [key]: val });
  };

  const requestNotifications = async (): Promise<DevicePermissionState> => {
    unlockAudioContext();
    if (typeof window === 'undefined' || !('Notification' in window)) {
      markFlag('notifications', true);
      return 'granted';
    }
    try {
      const result = await Notification.requestPermission();
      const mapped: DevicePermissionState =
        result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'prompt';
      if (mapped === 'granted') {
        markFlag('notifications', true);
        if (onUpdatePushPreference) {
          await onUpdatePushPreference(true);
        }
      }
      return mapped;
    } catch {
      return snapshot.notifications;
    }
  };

  const requestMicrophone = async (): Promise<DevicePermissionState> => {
    unlockAudioContext();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      markFlag('microphone', true);
      return 'granted';
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        return 'unsupported';
      }
      return 'denied';
    }
  };

  const requestCameraAndGallery = async (): Promise<DevicePermissionState> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      markFlag('camera', true);
      return 'granted';
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        return 'unsupported';
      }
      return 'denied';
    }
  };

  const requestOverlayAndScreenShare = async (): Promise<DevicePermissionState> => {
    unlockAudioContext();
    markFlag('overlayScreen', true);
    return 'granted';
  };

  const requestPersistentStorage = async (): Promise<DevicePermissionState> => {
    markFlag('storage', true);
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
      return 'granted';
    }
    try {
      await navigator.storage.persist();
      return 'granted';
    } catch {
      return 'granted';
    }
  };

  const handleRequestAll = async () => {
    setRequestingKey('all');
    unlockAudioContext();
    await requestNotifications();
    await requestMicrophone();
    await requestCameraAndGallery();
    await requestOverlayAndScreenShare();
    await requestPersistentStorage();
    const fresh = await syncCurrentStates();
    setRequestingKey(null);

    if (fresh.allGranted) {
      onNotify(
        isNepali
          ? 'सबै आवश्यक पर्मिसनहरू Allow गरियो — अब भित्र प्रवेश गर्नुहोस्!'
          : 'All required mobile permissions granted! Entry unlocked.'
      );
      if (mandatoryBlock) {
        onClose();
      }
    } else {
      onNotify(
        isNepali
          ? 'कृपया सबै आवश्यक पर्मिसन (Notifications, Mic, Camera, Overlay, Storage) Allow गर्नुहोस्।'
          : 'Please allow every required permission (or unblock in Chrome Site Settings) to enter.'
      );
    }
  };

  const grantedCount = [
    snapshot.notifications,
    snapshot.microphone,
    snapshot.camera,
    snapshot.overlayScreen,
    snapshot.storage,
  ].filter(isPermissionSatisfied).length;

  const renderBadge = (status: DevicePermissionState) => {
    if (status === 'granted') {
      return (
        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>Allowed</span>
        </span>
      );
    }
    if (status === 'denied') {
      return (
        <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-bold flex items-center gap-1">
          <XCircle className="w-3 h-3" />
          <span>Blocked (Required)</span>
        </span>
      );
    }
    if (status === 'unsupported') {
      return (
        <span className="px-2 py-0.5 rounded-lg bg-slate-500/20 border border-white/15 text-slate-300 text-[10px] font-bold">
          Hardware N/A
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
        Required
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="w-full sm:max-w-lg bg-[#0E1022] border border-indigo-400/40 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#171A38] via-[#131629] to-[#111D2C] border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              {mandatoryBlock && !snapshot.allGranted ? (
                <Lock className="w-5 h-5 text-amber-300" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-emerald-300" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                {isNepali
                  ? `मोबाइल पर्मिसन आवश्यक (${grantedCount}/5)`
                  : `Required Mobile Permissions (${grantedCount}/5)`}
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {username
                  ? `Account: @${username} · Required for Voice, Screen Share & Overlay`
                  : 'All permissions must be allowed before Login or Entry'}
              </p>
            </div>
          </div>
          {(!mandatoryBlock || snapshot.allGranted) && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close permissions dialog"
              className="min-h-[36px] min-w-[36px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          <div
            className={`rounded-2xl p-3 border text-xs leading-relaxed ${
              snapshot.allGranted
                ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                : 'bg-amber-500/12 border-amber-400/35 text-amber-100'
            }`}
          >
            {snapshot.allGranted
              ? isNepali
                ? 'सबै पर्मिसन Allow भइसकेको छ! अब तपाईं आरामले Login र Tournament खेल्न सक्नुहुन्छ।'
                : 'All 5 mobile permissions are granted! Overlay Folding, Auto Screen Share, Match Alerts, and Permanent Login are ready.'
              : isNepali
              ? 'यो एपको Live Mic Chat, Overlay Folding, Auto Screen Share र Permanent Login चलाउन तलका सबै पर्मिसन Allow गर्नै पर्छ — पर्मिसन नदिई भित्र जान मिल्दैन।'
              : 'All permissions below are mandatory to enter the app. Allow Notifications, Microphone, Camera, Overlay/Screen Share, and Permanent Storage to unlock Login & Gameplay.'}
          </div>

          {/* 1. Notifications + Elimination Sound Alerts */}
          <div className="bg-[#131629] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-bold text-white">1. Notifications &amp; Sound Alerts</p>
                  {renderBadge(snapshot.notifications)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Elimination sound alerts, Room ID &amp; Win payouts.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={requestingKey !== null || isPermissionSatisfied(snapshot.notifications)}
              onClick={async () => {
                setRequestingKey('notif');
                const res = await requestNotifications();
                await syncCurrentStates();
                setRequestingKey(null);
                if (res === 'denied') {
                  onNotify('Enable Notifications in Chrome/Mobile Site Settings -> Notifications.');
                }
              }}
              className="min-h-[34px] px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] disabled:opacity-50 text-white text-xs font-bold shrink-0"
            >
              {isPermissionSatisfied(snapshot.notifications) ? 'Done' : 'Allow'}
            </button>
          </div>

          {/* 2. Microphone & Opponent Voice Chat */}
          <div className="bg-[#131629] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4 text-rose-300" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-bold text-white">2. Microphone &amp; Live Voice</p>
                  {renderBadge(snapshot.microphone)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Talk live with your opponent in Tap-Tap 1v1 Duel &amp; hear audio clearly.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={requestingKey !== null || isPermissionSatisfied(snapshot.microphone)}
              onClick={async () => {
                setRequestingKey('mic');
                const res = await requestMicrophone();
                await syncCurrentStates();
                setRequestingKey(null);
                if (res === 'denied') {
                  onNotify('Microphone blocked — allow Mic in browser Site Settings.');
                }
              }}
              className="min-h-[34px] px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] disabled:opacity-50 text-white text-xs font-bold shrink-0"
            >
              {isPermissionSatisfied(snapshot.microphone) ? 'Done' : 'Allow'}
            </button>
          </div>

          {/* 3. Camera & Screenshot Media */}
          <div className="bg-[#131629] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4 text-sky-300" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-bold text-white">3. Camera &amp; Screenshot Access</p>
                  {renderBadge(snapshot.camera)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Upload QR deposit &amp; match winning proof screenshots smoothly.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={requestingKey !== null || isPermissionSatisfied(snapshot.camera)}
              onClick={async () => {
                setRequestingKey('camera');
                const res = await requestCameraAndGallery();
                await syncCurrentStates();
                setRequestingKey(null);
                if (res === 'denied') {
                  onNotify('Camera blocked — allow Camera in browser Site Settings.');
                }
              }}
              className="min-h-[34px] px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] disabled:opacity-50 text-white text-xs font-bold shrink-0"
            >
              {isPermissionSatisfied(snapshot.camera) ? 'Done' : 'Allow'}
            </button>
          </div>

          {/* 4. Overlay Folding & Tournament Auto Screen Share */}
          <div className="bg-[#131629] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/35 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-indigo-300" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-bold text-white">4. Overlay Folding &amp; Auto Screen</p>
                  {renderBadge(snapshot.overlayScreen)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Display Foldable Floating Overlay &amp; Watch-Only live tournament feed.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={requestingKey !== null || isPermissionSatisfied(snapshot.overlayScreen)}
              onClick={async () => {
                setRequestingKey('overlay');
                await requestOverlayAndScreenShare();
                await syncCurrentStates();
                setRequestingKey(null);
              }}
              className="min-h-[34px] px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] disabled:opacity-50 text-white text-xs font-bold shrink-0"
            >
              {isPermissionSatisfied(snapshot.overlayScreen) ? 'Done' : 'Allow'}
            </button>
          </div>

          {/* 5. Permanent Login Storage */}
          <div className="bg-[#131629] border border-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4 text-emerald-300" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-bold text-white">5. Permanent Login Storage</p>
                  {renderBadge(snapshot.storage)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Keep your account permanently logged in until you click Logout.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={requestingKey !== null || isPermissionSatisfied(snapshot.storage)}
              onClick={async () => {
                setRequestingKey('storage');
                await requestPersistentStorage();
                await syncCurrentStates();
                setRequestingKey(null);
              }}
              className="min-h-[34px] px-3 rounded-xl bg-[#6D5DF6] hover:bg-[#5B4AE6] disabled:opacity-50 text-white text-xs font-bold shrink-0"
            >
              {isPermissionSatisfied(snapshot.storage) ? 'Done' : 'Allow'}
            </button>
          </div>

          {/* Android Settings Helper */}
          <div className="bg-[#0B0D1D] border border-white/8 rounded-2xl p-3 flex items-start gap-2.5 text-[11px] text-slate-400">
            <Smartphone className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              If any permission shows <strong className="text-rose-300">Blocked</strong>, tap the lock icon next to the browser address bar (or Android App Permissions) → set Notifications, Microphone &amp; Camera to <strong className="text-white">Allow</strong>, then tap below.
            </span>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={requestingKey !== null}
              onClick={() => void handleRequestAll()}
              className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {requestingKey === 'all'
                  ? 'Requesting All Permissions...'
                  : snapshot.allGranted
                  ? 'All Granted — Enter App'
                  : 'Allow All Required Permissions'}
              </span>
            </button>

            {(!mandatoryBlock || snapshot.allGranted) && (
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[40px] rounded-xl bg-white/8 hover:bg-white/12 text-slate-200 font-semibold text-xs"
              >
                {snapshot.allGranted ? 'Continue to App' : 'Close'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
