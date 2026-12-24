import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Clock, History, Loader2, RefreshCw, Search, ShieldCheck, User } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useAdminAuditLogs, useCategories } from '@/hooks/useCatalog';
import { extractAuditDetails, formatAuditSummary } from '@/lib/auditDetails';
import { isSupabaseConfigured } from '@/lib/supabase';
import { cn, formatDateTime } from '@/lib/utils';
import type { AdminAuditAction } from '@/types/database';

type FilterGroup = 'all' | 'added' | 'stock' | 'edited' | 'deleted' | 'orders' | 'admin';

const ACTION_META: Record<
  AdminAuditAction,
  { label: string; tone: 'success' | 'primary' | 'warning' | 'neutral' | 'accent' }
> = {
  product_created: { label: 'Added Item', tone: 'success' },
  product_updated: { label: 'Edited Item', tone: 'primary' },
  product_deleted: { label: 'Deleted Item', tone: 'warning' },
  product_visibility_toggled: { label: 'Visibility Changed', tone: 'neutral' },
  product_photo_updated: { label: 'Photo Updated', tone: 'neutral' },
  stock_added: { label: 'Stock Added (+)', tone: 'success' },
  stock_subtracted: { label: 'Stock Subtracted (−)', tone: 'warning' },
  walk_in_sale_logged: { label: 'Walk-in Sale', tone: 'accent' },
  inventory_movement_undone: { label: 'Entry Undone', tone: 'warning' },
  order_status_changed: { label: 'Order Status', tone: 'primary' },
  cash_payment_recorded: { label: 'Cash Received', tone: 'success' },
  settings_updated: { label: 'Settings Changed', tone: 'neutral' },
  staff_added: { label: 'Staff Added', tone: 'success' },
  staff_role_changed: { label: 'Role Changed', tone: 'accent' },
  staff_removed: { label: 'Staff Removed', tone: 'warning' },
  staff_password_reset: { label: 'Password Reset', tone: 'warning' },
};

function matchesGroup(action: AdminAuditAction, group: FilterGroup): boolean {
  if (group === 'all') return true;
  if (group === 'added') return action === 'product_created' || action === 'stock_added';
  if (group === 'stock') {
    return (
      action === 'stock_added' ||
      action === 'stock_subtracted' ||
      action === 'walk_in_sale_logged' ||
      action === 'inventory_movement_undone'
    );
  }
  if (group === 'edited') {
    return (
      action === 'product_updated' ||
      action === 'product_visibility_toggled' ||
      action === 'product_photo_updated'
    );
  }
  if (group === 'orders') {
    return action === 'order_status_changed' || action === 'cash_payment_recorded';
  }
  if (group === 'admin') return action === 'settings_updated' || action.startsWith('staff_');
  return action === 'product_deleted';
}

export function AdminAuditLogPanel() {
  const queryClient = useQueryClient();
  const { data: logs = [], isLoading, isError } = useAdminAuditLogs(true);
  const { data: categories = [] } = useCategories();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState<FilterGroup>('all');

  const categoryNames = useMemo(
    () => Object.fromEntries(categories.map((cat) => [cat.id, cat.name])),
    [categories],
  );

  const enrichedLogs = useMemo(
    () =>
      logs.map((log) => {
        const details = extractAuditDetails(log, categoryNames);
        const headline = formatAuditSummary(log, details);
        return { log, details, headline };
      }),
    [logs, categoryNames],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedLogs.filter(({ log, details, headline }) => {
      if (!matchesGroup(log.action, group)) return false;
      if (!q) return true;
      const detailsText = details
        .map((d) => `${d.label} ${d.from ?? ''} ${d.to ?? ''} ${d.value ?? ''}`)
        .join(' ');
      return `${log.target_name} ${log.actor_name} ${log.actor_email} ${log.summary} ${headline} ${detailsText} ${log.action}`
        .toLowerCase()
        .includes(q);
    });
  }, [enrichedLogs, search, group]);

  return (
    <div className="mt-6 space-y-5">
      {/* Header & Security Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <History className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                Admin Activity &amp; Accountability Log
              </h2>
              <Badge tone="primary">
                <ShieldCheck className="h-3 w-3" />
                Append-Only Trail
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Permanent trace of every product, stock, order, cash, settings, and staff change, with
              the person&apos;s name, role, and exact timestamp.
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] })}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Log
        </Button>
      </div>

      {/* Search & Action Group Filters */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by item, person, or action…"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${logs.length})` },
              { id: 'added', label: 'Added / Restocked' },
              { id: 'stock', label: 'Stock & Walk-in' },
              { id: 'edited', label: 'Edited' },
              { id: 'deleted', label: 'Deleted' },
              { id: 'orders', label: 'Orders & Cash' },
              { id: 'admin', label: 'Settings & Staff' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setGroup(item.id)}
              className={cn(
                'cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                group === item.id
                  ? 'bg-[var(--color-primary)] text-white'
                  : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-primary)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Activity Timeline */}
      <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-card)] sm:p-6">
        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-sm text-[var(--color-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading activity log…
          </div>
        ) : isError ? (
          <p
            role="alert"
            className="rounded-[var(--radius-md)] bg-[var(--color-danger-bg)] p-8 text-center text-sm text-[var(--color-danger)]"
          >
            The activity log could not be loaded. Refresh to try again.
          </p>
        ) : filtered.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-8 text-center text-sm text-[var(--color-muted)]">
            {!isSupabaseConfigured
              ? 'Demo mode does not keep an activity log.'
              : logs.length === 0
                ? 'No changes have been recorded yet. Every change that staff make will appear here automatically.'
                : 'No activity entries match your current filter.'}
          </p>
        ) : (
          <div className="space-y-3">
            {filtered.map(({ log, details, headline }) => {
              const meta = ACTION_META[log.action] ?? {
                label: log.action.replaceAll('_', ' '),
                tone: 'neutral' as const,
              };
              const isDelete = log.action === 'product_deleted';

              return (
                <div
                  key={log.id}
                  className={cn(
                    'min-w-0 rounded-[var(--radius-lg)] border p-4',
                    isDelete
                      ? 'border-[#FCA5A5] bg-[#FEF2F2]/60'
                      : 'border-[var(--color-border)] bg-[var(--color-bg)]/60',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <span className="break-words text-sm font-bold text-[var(--color-heading)]">
                          {log.target_name}
                        </span>
                      </div>
                      <p className="mt-1.5 break-words text-xs leading-relaxed text-[var(--color-ink)]">
                        {headline}
                      </p>
                    </div>

                    <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-white px-3 py-1 text-[11px] font-medium text-[var(--color-muted)]">
                      <Clock className="h-3 w-3 text-[var(--color-primary)]" />
                      <span>{formatDateTime(log.created_at)}</span>
                    </div>
                  </div>

                  {details.length > 0 && (
                    <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-border)]/80 bg-white/90 px-3 py-2.5">
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                        Change Details
                      </p>
                      <dl className="space-y-1.5 text-xs">
                        {details.map((item, idx) => (
                          <div
                            key={`${log.id}-${item.label}-${idx}`}
                            className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
                          >
                            <dt className="shrink-0 font-semibold text-[var(--color-heading)]">
                              {item.label}:
                            </dt>
                            <dd className="flex min-w-0 flex-wrap items-center gap-1.5 break-words text-[var(--color-ink)]">
                              {item.from !== undefined && item.to !== undefined ? (
                                <>
                                  <span className="rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[11px] text-[#991B1B] line-through decoration-[#DC2626]/60">
                                    {item.from}
                                  </span>
                                  <ArrowRight
                                    className="h-3 w-3 shrink-0 text-[var(--color-muted)]"
                                    aria-hidden="true"
                                  />
                                  <span className="rounded bg-[var(--color-primary-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary)]">
                                    {item.to}
                                  </span>
                                </>
                              ) : (
                                <span className="font-medium text-[var(--color-heading)]">
                                  {item.value}
                                </span>
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-border)]/70 pt-2.5 text-xs text-[var(--color-muted)]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-heading)]">
                      <User className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      {log.actor_name}
                    </span>
                    <Badge tone={log.actor_role === 'admin' ? 'accent' : 'neutral'}>
                      {log.actor_role === 'admin' ? 'Owner / Admin' : 'Manager'}
                    </Badge>
                    {log.actor_email && (
                      <span className="break-all text-[11px] text-[var(--color-muted)]">
                        {log.actor_email}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
