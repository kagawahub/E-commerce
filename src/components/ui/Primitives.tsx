import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-200 ease-out cursor-pointer disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97]',
  {
    variants: {
      variant: {
        primary:
          'bg-gradient-to-r from-[#0D9488] to-[#059669] text-white hover:from-[#0F766E] hover:to-[#047857] shadow-[0_6px_18px_-6px_rgba(13,148,136,0.55)] hover:shadow-[0_10px_24px_-6px_rgba(13,148,136,0.65)]',
        secondary:
          'bg-[var(--color-surface-subtle)] text-[var(--color-ink)] hover:bg-[#E1EFF9] border border-[var(--color-border)]',
        outline:
          'bg-white/90 text-[var(--color-ink)] border border-[var(--color-border-strong)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]/35 hover:text-[var(--color-primary-hover)]',
        ghost: 'bg-transparent text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] hover:translate-y-0',
        wine: 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white hover:from-[#BE123C] hover:to-[#9F1239] shadow-[0_6px_18px_-6px_rgba(225,29,72,0.5)]',
        accent:
          'bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-white hover:from-[#D97706] hover:to-[#EA580C] shadow-[0_6px_18px_-6px_rgba(245,158,11,0.55)]',
      },
      size: {
        sm: 'h-9 px-3.5 text-sm rounded-[var(--radius-sm)]',
        md: 'h-11 px-5 text-sm rounded-[var(--radius-md)]',
        lg: 'h-12 px-7 text-base rounded-[var(--radius-md)]',
        icon: 'h-10 w-10 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tracking-wide',
  {
    variants: {
      tone: {
        primary: 'bg-gradient-to-r from-[#0D9488] to-[#059669] text-white shadow-xs',
        accent: 'bg-[var(--color-accent-soft)] text-[#B45309] border border-[#FCD34D]',
        wine: 'bg-[var(--color-wine-soft)] text-[#BE123C] border border-[#FDA4AF]',
        food: 'bg-[var(--color-cat-food-bg)] text-[var(--color-cat-food)] border border-[#FDBA74]',
        laundry:
          'bg-[var(--color-cat-laundry-bg)] text-[var(--color-cat-laundry)] border border-[#7DD3FC]',
        body: 'bg-[var(--color-cat-body-bg)] text-[var(--color-cat-body)] border border-[#6EE7B7]',
        gadgets:
          'bg-[var(--color-cat-gadgets-bg)] text-[var(--color-cat-gadgets)] border border-[#A5B4FC]',
        neutral:
          'bg-[var(--color-surface-subtle)] text-[var(--color-muted)] border border-[var(--color-border)]',
        success: 'bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[#6EE7B7]',
        warning: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] border border-[#FCD34D]',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'w-full h-11 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)]/70 transition-colors focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15 disabled:opacity-60',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton-shimmer rounded-[var(--radius-md)]', className)} />;
}

/**
 * Editorial Brand Wordmark + Minimalist Crest Emblem for De Sista's
 */
export function BrandLogo({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap select-none">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#FCD34D] bg-gradient-to-br from-[#0D9488] via-[#059669] to-[#0284C7] text-white shadow-[0_4px_14px_-2px_rgba(13,148,136,0.55)] transition-transform duration-300 hover:scale-105"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <circle cx="14" cy="14" r="11.5" stroke="#FDE68A" strokeWidth="1.25" opacity="0.95" />
          <path
            d="M9.5 19V9h3.4c2.9 0 4.6 1.8 4.6 5s-1.7 5-4.6 5H9.5Zm1.7-1.4h1.6c1.9 0 2.9-1.2 2.9-3.6s-1-3.6-2.9-3.6h-1.6v7.2Z"
            fill="#FFFFFF"
          />
          <circle cx="19.5" cy="18.2" r="1.4" fill="#FBBF24" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-serif-editorial text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-[1.35rem]">
          De Sista&apos;s
        </span>
        {!compact && (
          <span className="mt-0.5 hidden text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--color-muted)] sm:block">
            {t.brandSubtitle}
          </span>
        )}
      </span>
    </span>
  );
}
