import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Mail,
  Package,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import {
  playAdminChime,
  setAdminSoundEnabled,
  type AdminChimeKind,
} from '@/lib/adminSound';
import { cn, formatDateTime } from '@/lib/utils';

export interface AdminLiveAlert {
  id: string;
  kind: AdminChimeKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  targetTab: 'orders' | 'subscribers';
}

interface AdminAlertsCenterProps {
  alerts: AdminLiveAlert[];
  soundEnabled: boolean;
  onSoundChange: (enabled: boolean) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onSelectAlert: (alert: AdminLiveAlert) => void;
}

export function AdminAlertsCenter({
  alerts,
  soundEnabled,
  onSoundChange,
  onMarkAllRead,
  onClearAll,
  onSelectAlert,
}: AdminAlertsCenterProps) {
  const [open, setOpen] = useState(false);
  const [desktopPermission, setDesktopPermission] = useState<NotificationPermission | 'unsupported'>(
    () => {
      if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
      return Notification.permission;
    },
  );
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = alerts.filter((a) => !a.read).length;

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  function handleToggleSound() {
    const next = !soundEnabled;
    setAdminSoundEnabled(next);
    onSoundChange(next);
    if (next) {
      playAdminChime('order');
    }
  }

  async function handleEnableDesktopAlerts() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setDesktopPermission(result);
    } catch {
      // Ignore permission errors
    }
  }

  function renderIcon(kind: AdminChimeKind) {
    if (kind === 'pickup') {
      return <CheckCircle2 className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />;
    }
    if (kind === 'subscriber') {
      return <Mail className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />;
    }
    if (kind === 'cancel') {
      return <XCircle className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />;
    }
    return <Package className="h-4 w-4 text-[#14532D]" aria-hidden="true" />;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Sound Alert Toggle */}
      <button
        type="button"
        onClick={handleToggleSound}
        title={
          soundEnabled
            ? 'Notification chime is ON (click to mute)'
            : 'Notification chime is muted (click to enable & test)'
        }
        className={cn(
          'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
          soundEnabled
            ? 'border-[#86EFAC] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7]'
            : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:border-[var(--color-primary)]',
        )}
      >
        {soundEnabled ? (
          <>
            <Volume2 className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
            Sound On
          </>
        ) : (
          <>
            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            Muted
          </>
        )}
      </button>

      {/* Optional Browser Desktop Alerts */}
      {desktopPermission === 'default' && (
        <button
          type="button"
          onClick={() => void handleEnableDesktopAlerts()}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)] hover:bg-[#F0FDF4]"
        >
          <BellRing className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
          Desktop Popups
        </button>
      )}
      {desktopPermission === 'granted' && (
        <span
          title="Browser desktop popups are enabled for background tabs"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-white px-3 text-xs font-medium text-[#15803D]"
        >
          <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
          Popups On
        </span>
      )}

      {/* Live Alerts Bell & Feed Dropdown */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={`Admin alerts (${unreadCount} unread)`}
          aria-expanded={open}
          className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)] hover:bg-[#F0FDF4]"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white shadow-sm ring-2 ring-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 z-40 mt-2 w-[90vw] max-w-sm overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
              <div>
                <p className="text-sm font-bold text-[var(--color-heading)]">Live Shop Alerts</p>
                <p className="text-[11px] text-[var(--color-muted)]">
                  Real-time order, pickup &amp; subscriber updates
                </p>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onMarkAllRead}
                    className="h-7 px-2 text-[11px]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Read
                  </Button>
                )}
                {alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    aria-label="Clear all alerts"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-80 divide-y divide-[var(--color-border)] overflow-y-auto">
              {alerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--color-muted)]">
                  No live alerts yet this session. New orders, pickup confirmations, and subscribers
                  will chime and appear here automatically.
                </div>
              ) : (
                alerts.map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => {
                      onSelectAlert(alert);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F0FDF4]',
                      !alert.read && 'bg-[#F0FDF4]/60',
                    )}
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-[var(--color-border)]">
                      {renderIcon(alert.kind)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-[var(--color-ink)]">
                          {alert.title}
                        </p>
                        {!alert.read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#16A34A]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">{alert.body}</p>
                      <p className="mt-1 text-[10px] text-[var(--color-muted)]">
                        {formatDateTime(alert.createdAt)}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
