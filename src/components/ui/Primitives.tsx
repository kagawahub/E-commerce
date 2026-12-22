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
          'bg-gradient-to-r from-[#14532D] to-[#16A34A] text-white hover:from-[#166534] hover:to-[#22C55E] shadow-[0_6px_18px_-6px_rgba(20,83,45,0.5)] hover:shadow-[0_10px_24px_-6px_rgba(34,197,94,0.55)]',
        secondary:
          'bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7] border border-[#BBF7D0]',
        outline:
          'bg-white text-[#334155] border border-[#BBF7D0] hover:border-[#22C55E] hover:bg-[#F0FDF4] hover:text-[#14532D]',
        ghost: 'bg-transparent text-[#334155] hover:bg-[#DCFCE7]/60 hover:text-[#14532D] hover:translate-y-0',
        wine: 'bg-gradient-to-r from-[#14532D] to-[#16A34A] text-white hover:from-[#166534] hover:to-[#22C55E] shadow-[0_6px_18px_-6px_rgba(20,83,45,0.5)] hover:shadow-[0_10px_24px_-6px_rgba(34,197,94,0.55)]',
        accent:
          'bg-[#22C55E] text-[#14532D] font-bold hover:bg-[#4ADE80] shadow-[0_6px_18px_-6px_rgba(34,197,94,0.55)]',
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
        primary: 'bg-[#14532D] text-white shadow-xs',
        accent: 'bg-[#22C55E] text-[#14532D] font-semibold border border-[#16A34A]/30',
        wine: 'bg-[#DCFCE7] text-[#14532D] border border-[#86EFAC]',
        food: 'bg-[#DCFCE7] text-[#14532D] border border-[#86EFAC]',
        laundry: 'bg-[#E0F2FE] text-[#0369A1] border border-[#7DD3FC]',
        body: 'bg-[#F0FDF4] text-[#15803D] border border-[#86EFAC]',
        gadgets: 'bg-[#E2E8F0] text-[#334155] border border-[#CBD5E1]',
        neutral: 'bg-[#F0FDF4] text-[#334155] border border-[#D1F2DC]',
        success: 'bg-[#DCFCE7] text-[#14532D] border border-[#86EFAC]',
        warning: 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]',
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
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#22C55E] bg-[#14532D] text-white shadow-[0_4px_14px_-2px_rgba(34,197,94,0.45)] transition-transform duration-300 hover:scale-105"
      >
        <svg viewBox="0 0 28 28" className="h-5 w-5" fill="none">
          <circle cx="14" cy="14" r="11.5" stroke="#22C55E" strokeWidth="1.35" opacity="0.95" />
          <path
            d="M9.5 19V9h3.4c2.9 0 4.6 1.8 4.6 5s-1.7 5-4.6 5H9.5Zm1.7-1.4h1.6c1.9 0 2.9-1.2 2.9-3.6s-1-3.6-2.9-3.6h-1.6v7.2Z"
            fill="#FFFFFF"
          />
          <circle cx="19.5" cy="18.2" r="1.45" fill="#22C55E" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-serif-editorial text-xl font-bold tracking-tight text-[#14532D] sm:text-[1.35rem]">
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
