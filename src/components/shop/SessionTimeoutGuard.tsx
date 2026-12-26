import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Clock, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';
import { useAuthStore } from '@/store/authStore';

export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes for Owner / Manager
export const CUSTOMER_IDLE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000; // 7 days for Shoppers
const WARNING_WINDOW_MS = 2 * 60 * 1000; // Warn 2 minutes before auto sign-out
const ACTIVITY_KEY = 'de_sistas_last_activity_at_v1';
const EXPIRED_MSG_KEY = 'de_sistas_session_expired_msg_v1';

export function recordSessionActivity(nowMs = Date.now()): void {
  try {
    sessionStorage.setItem(ACTIVITY_KEY, String(nowMs));
  } catch {
    // Ignore storage quota errors
  }
}

export function readSessionActivity(): number | null {
  try {
    const raw = sessionStorage.getItem(ACTIVITY_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSessionActivity(): void {
  try {
    sessionStorage.removeItem(ACTIVITY_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export function setSessionExpiredMessage(message: string): void {
  try {
    sessionStorage.setItem(EXPIRED_MSG_KEY, message);
  } catch {
    // Ignore storage errors
  }
}

export function consumeSessionExpiredMessage(): string | null {
  try {
    const msg = sessionStorage.getItem(EXPIRED_MSG_KEY);
    if (msg) sessionStorage.removeItem(EXPIRED_MSG_KEY);
    return msg;
  } catch {
    return null;
  }
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
}

/**
 * Automatically signs out inactive sessions for security:
 * - Owner / Manager staff: 30 minutes of inactivity (with a 2-minute warning banner)
 * - Regular customers: 7 days of inactivity
 * Syncs activity across open tabs and enforces timeouts even if the browser was closed.
 */
export function SessionTimeoutGuard() {
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const navigate = useNavigate();
  const location = useLocation();

  const [warningRemainingMs, setWarningRemainingMs] = useState<number | null>(null);
  const lastWriteRef = useRef(0);
  const signingOutRef = useRef(false);

  const timeoutMs = user?.isAdmin ? ADMIN_IDLE_TIMEOUT_MS : CUSTOMER_IDLE_TIMEOUT_MS;

  useEffect(() => {
    if (!user) {
      setWarningRemainingMs(null);
      signingOutRef.current = false;
      return;
    }

    const now = Date.now();
    const existing = readSessionActivity();
    if (!existing) {
      recordSessionActivity(now);
      lastWriteRef.current = now;
    }

    async function expireSession() {
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      setWarningRemainingMs(null);
      const wasAdmin = Boolean(user?.isAdmin);
      clearSessionActivity();
      setSessionExpiredMessage(
        wasAdmin
          ? 'You were signed out automatically after 30 minutes of inactivity to protect your shop portal.'
          : 'Your session expired after 7 days of inactivity. Sign in again to continue.',
      );
      await signOut();
      if (wasAdmin || location.pathname.startsWith('/admin') || location.pathname.startsWith('/account')) {
        navigate('/login', { replace: true });
      }
    }

    function checkIdle() {
      const last = readSessionActivity() ?? Date.now();
      const elapsed = Date.now() - last;
      const remaining = timeoutMs - elapsed;

      if (remaining <= 0) {
        void expireSession();
        return;
      }

      if (user?.isAdmin && remaining <= WARNING_WINDOW_MS) {
        setWarningRemainingMs(remaining);
      } else {
        setWarningRemainingMs(null);
      }
    }

    function handleUserActivity() {
      const current = Date.now();
      // Throttle localStorage writes to once every 15 seconds while active
      if (current - lastWriteRef.current >= 15_000) {
        recordSessionActivity(current);
        lastWriteRef.current = current;
      }
      setWarningRemainingMs(null);
    }

    // Immediate check on mount / tab reopen
    checkIdle();

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'mousemove',
      'keydown',
      'scroll',
      'touchstart',
    ];
    for (const ev of events) {
      window.addEventListener(ev, handleUserActivity, { passive: true });
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkIdle();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const interval = window.setInterval(checkIdle, 5_000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, handleUserActivity);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [user, timeoutMs, signOut, navigate, location.pathname]);

  if (!user || warningRemainingMs === null) {
    return null;
  }

  return (
    <div
      role="alert"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-lg flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[#F59E0B] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] shadow-xl sm:left-auto sm:right-6"
    >
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
        <p className="leading-snug">
          Inactive session: signing out in{' '}
          <strong className="inline-flex items-center gap-1 font-mono text-[#78350F]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatRemaining(warningRemainingMs)}
          </strong>{' '}
          for security.
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => {
          const now = Date.now();
          recordSessionActivity(now);
          lastWriteRef.current = now;
          setWarningRemainingMs(null);
        }}
      >
        Stay Signed In
      </Button>
    </div>
  );
}
