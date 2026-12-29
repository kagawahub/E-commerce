import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, Package } from 'lucide-react';
import { useCustomerNotifications } from '@/hooks/useCatalog';
import { markNotificationsRead } from '@/lib/dataService';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { cn, formatDateTime } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

export function NotificationBell() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: notifications = [] } = useCustomerNotifications(user?.id);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  // Instant real-time order-status notifications for the signed-in customer
  useEffect(() => {
    const client = supabase;
    if (!user?.id || !isSupabaseConfigured || !client) return;

    const channel = client
      .channel(`customer-notifs-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_notifications',
          filter: `customer_id=eq.${user.id}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['customer-notifications', user.id] });
          void queryClient.invalidateQueries({ queryKey: ['orders', user.id] });
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [user?.id, queryClient]);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!user) return null;

  async function handleMarkAllRead() {
    if (!user) return;
    await markNotificationsRead(user.id);
    await queryClient.invalidateQueries({ queryKey: ['customer-notifications', user.id] });
  }

  async function handleSelectNotification(notificationId: string, isRead: boolean) {
    setOpen(false);
    if (user && !isRead) {
      await markNotificationsRead(user.id, notificationId);
      await queryClient.invalidateQueries({ queryKey: ['customer-notifications', user.id] });
    }
    navigate('/account');
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Order notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#22C55E] px-1 text-[10px] font-bold text-[#14532D] ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white shadow-[var(--shadow-card-hover)] sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-heading)]">
                  Order Updates
                </span>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--color-primary)] hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--color-border)]/70">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[var(--color-muted)]">
                  No order updates yet. You&apos;ll be notified here and by email as your orders
                  move from confirmed to delivered.
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSelectNotification(n.id, n.is_read)}
                    className={cn(
                      'flex w-full cursor-pointer flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-[var(--color-bg)]',
                      !n.is_read && 'bg-[var(--color-primary-soft)]/35',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--color-heading)]">
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#22C55E]" />
                      )}
                    </div>
                    <p className="text-xs leading-snug text-[var(--color-ink)]/85">{n.message}</p>
                    <span className="mt-0.5 text-[10px] text-[var(--color-muted)]">
                      {formatDateTime(n.created_at)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
