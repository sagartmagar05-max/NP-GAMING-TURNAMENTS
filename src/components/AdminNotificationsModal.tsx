import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  Bell,
  BellRing,
  CheckCheck,
  Image as ImageIcon,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { AdminNotificationCategory, AdminNotificationItem } from '../types';

interface AdminNotificationsModalProps {
  isOpen: boolean;
  notifications: AdminNotificationItem[];
  unreadCount: number;
  devicePermission: 'default' | 'granted' | 'denied' | 'unsupported';
  onRequestDevicePermission: () => Promise<void>;
  onMarkRead: (notificationId: string) => void;
  onMarkAllRead: () => void;
  onSelectNotification: (item: AdminNotificationItem) => void;
  onClose: () => void;
}

const CATEGORY_META: Record<
  AdminNotificationCategory,
  {
    label: string;
    badgeCls: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  deposit_screenshot: {
    label: 'Deposit SS',
    badgeCls: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
    icon: ImageIcon,
  },
  withdraw: {
    label: 'Withdraw',
    badgeCls: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
    icon: ArrowDownLeft,
  },
  win: {
    label: 'Winner',
    badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
    icon: Trophy,
  },
  join: {
    label: 'Joined',
    badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    icon: Users,
  },
};

export const AdminNotificationsModal: React.FC<AdminNotificationsModalProps> = ({
  isOpen,
  notifications,
  unreadCount,
  devicePermission,
  onRequestDevicePermission,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | AdminNotificationCategory>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => n.category === filter);
  }, [notifications, filter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="w-full sm:max-w-lg bg-[#0E1022] border border-amber-400/30 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#1A1D3D] via-[#131629] to-[#111D2C] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-white truncate">
                  Owner Live Alerts
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
                    {unreadCount} New
                  </span>
                )}
              </div>
              <p className="text-[11px] text-emerald-300 font-semibold truncate flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span>Private to sagartmagar05@gmail.com only</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls & Device Push Prompt */}
        <div className="px-4 py-3 border-b border-white/10 space-y-2.5 bg-[#0B0D1D] shrink-0">
          {devicePermission !== 'granted' && devicePermission !== 'unsupported' && (
            <div className="bg-amber-500/12 border border-amber-400/35 rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
              <div className="text-[11px] text-amber-100 leading-snug">
                {devicePermission === 'denied'
                  ? 'Phone alerts blocked in browser settings. Enable Site Notifications to get popup alerts.'
                  : 'Turn on Phone Push Alerts so Deposit, Withdraw, Win & Join alerts ring on your screen!'}
              </div>
              {devicePermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void onRequestDevicePermission()}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#090A16] text-[11px] font-extrabold shrink-0"
                >
                  Allow Alerts
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'deposit_screenshot', label: 'Deposit' },
                  { id: 'withdraw', label: 'Withdraw' },
                  { id: 'win', label: 'Wins' },
                  { id: 'join', label: 'Joined' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors ${
                    filter === tab.id
                      ? 'bg-[#6D5DF6] text-white'
                      : 'bg-[#131629] text-slate-400 hover:text-white border border-white/8'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Read All</span>
              </button>
            )}
          </div>
        </div>

        {/* Notifications List */}
        <div className="p-4 space-y-2 overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Bell className="w-9 h-9 text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                No notifications yet
              </p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Deposit screenshots, withdraw requests, game wins, and match/draw joins will appear here live in real time.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const meta = CATEGORY_META[item.category] || CATEGORY_META.join;
              const Icon = meta.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.read) onMarkRead(item.id);
                    onSelectNotification(item);
                  }}
                  className={`w-full text-left rounded-2xl p-3 border transition-colors flex items-start gap-3 ${
                    item.read
                      ? 'bg-[#131629]/70 border-white/8 hover:border-white/20'
                      : 'bg-gradient-to-r from-[#1A1F42] to-[#131629] border-amber-400/45 shadow-md'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeCls}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white truncate">
                        {item.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                        {!item.read && (
                          <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-200 leading-snug break-words">
                      {item.message}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {item.createdAt}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
