export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes for Owner / Manager
export const CUSTOMER_IDLE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000; // 7 days for Shoppers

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
