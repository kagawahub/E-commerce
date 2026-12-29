import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Mail, RefreshCw, Search, Send, Trash2 } from 'lucide-react';
import { Badge, Button, Input } from '@/components/ui/Primitives';
import { useNewsletterSubscribers } from '@/hooks/useCatalog';
import {
  removeNewsletterSubscriberAdmin,
  sendNewsletterBroadcastAdmin,
} from '@/lib/dataService';
import { formatDateTime } from '@/lib/utils';

interface AdminSubscribersPanelProps {
  onToast: (message: string) => void;
}

export function AdminSubscribersPanel({ onToast }: AdminSubscribersPanelProps) {
  const queryClient = useQueryClient();
  const { data: subscribers = [], isLoading } = useNewsletterSubscribers(true);

  const [search, setSearch] = useState('');
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Shop Fresh Arrivals');
  const [ctaPath, setCtaPath] = useState('/shop');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter((s) => s.email.toLowerCase().includes(q));
  }, [subscribers, search]);

  async function handleRemove(id: string, email: string) {
    setRemovingId(id);
    setError(null);
    try {
      await removeNewsletterSubscriberAdmin(id);
      await queryClient.invalidateQueries({ queryKey: ['newsletter-subscribers'] });
      onToast(`Removed ${email} from the arrival list`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove subscriber');
    } finally {
      setRemovingId(null);
    }
  }

  async function handleSendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (subscribers.length === 0) {
      setError('No subscribers on your arrival list yet.');
      return;
    }
    setSending(true);
    try {
      const res = await sendNewsletterBroadcastAdmin({
        subject,
        message,
        ctaLabel,
        ctaPath,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      if (res.skipped) {
        onToast('Set RESEND_API_KEY in Supabase Secrets to send live emails.');
      } else {
        onToast(`Sent update to ${res.sentCount} of ${res.totalCount} subscriber(s)`);
        setSubject('');
        setMessage('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send newsletter update');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-[#FCA5A5] bg-[var(--color-danger-bg)] px-4 py-3 text-xs font-medium text-[var(--color-danger)]"
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Send Fresh Arrivals Broadcast */}
        <form
          onSubmit={(e) => void handleSendBroadcast(e)}
          className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-6"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Send className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                Send Fresh Arrivals Update
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Email all <strong>{subscribers.length}</strong> subscriber(s) via Resend when new
                German shipments or flash sales arrive.
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="nl-subject" className="text-xs font-semibold text-[var(--color-heading)]">
                Email Subject *
              </label>
              <Input
                id="nl-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. New German Shipment Just Landed in Spintex!"
                required
                minLength={3}
                className="mt-1"
              />
            </div>

            <div>
              <label htmlFor="nl-message" className="text-xs font-semibold text-[var(--color-heading)]">
                Message *
              </label>
              <textarea
                id="nl-message"
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell shoppers what just arrived (e.g. Bavarian Single Malt Whisky, Paulaner Spezi, fresh Sunflower Oil & Flash Sale deals)…"
                required
                minLength={10}
                className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="nl-cta-label" className="text-xs font-semibold text-[var(--color-heading)]">
                  Button Text
                </label>
                <Input
                  id="nl-cta-label"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Shop Fresh Arrivals"
                  className="mt-1"
                />
              </div>

              <div>
                <label htmlFor="nl-cta-path" className="text-xs font-semibold text-[var(--color-heading)]">
                  Button Destination
                </label>
                <select
                  id="nl-cta-path"
                  value={ctaPath}
                  onChange={(e) => setCtaPath(e.target.value)}
                  className="mt-1 h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                >
                  <option value="/shop">All Goods (/shop)</option>
                  <option value="/flash-sales">Flash Sales (/flash-sales)</option>
                  <option value="/category/food">Food &amp; Groceries</option>
                  <option value="/category/wine">Drinks &amp; Cellar</option>
                  <option value="/category/laundry">Laundry &amp; Home</option>
                  <option value="/category/body-essentials">Body Essentials</option>
                  <option value="/category/gadgets">Gadgets &amp; Appliances</option>
                </select>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={sending || subscribers.length === 0}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {sending
                ? 'Sending to Subscribers…'
                : `Send Email to ${subscribers.length} Subscriber${subscribers.length === 1 ? '' : 's'}`}
            </Button>
          </div>
        </form>

        {/* Subscribers Roster */}
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-serif-editorial text-lg font-bold text-[var(--color-heading)]">
                Arrival List Subscribers
              </h2>
              <Badge tone="primary">{subscribers.length}</Badge>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                void queryClient.invalidateQueries({ queryKey: ['newsletter-subscribers'] })
              }
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscriber email…"
              className="pl-9"
            />
          </div>

          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
            {isLoading ? (
              <div className="flex items-center justify-center py-10 text-sm text-[var(--color-muted)]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading subscribers…
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-8 text-center text-sm text-[var(--color-muted)]">
                {subscribers.length === 0
                  ? 'No one has joined the Fresh Arrivals list yet.'
                  : 'No subscriber matches your search.'}
              </div>
            ) : (
              filtered.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]/60 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                      <Mail className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-heading)]">
                        {sub.email}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted)]">
                        Joined {formatDateTime(sub.created_at)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={removingId === sub.id}
                    onClick={() => void handleRemove(sub.id, sub.email)}
                    aria-label={`Remove ${sub.email}`}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)] disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
