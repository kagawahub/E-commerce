import React from 'react';
import { Button } from '@/components/ui/Primitives';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent)]">
            Something went wrong
          </p>
          <h1 className="mt-2 font-serif-editorial text-3xl font-semibold text-[var(--color-ink)]">
            We encountered an unexpected pause
          </h1>
          <p className="mt-3 max-w-md text-sm text-[var(--color-muted)]">
            Your basket is safely saved. Refresh the page to continue browsing De Sista&apos;s.
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            Reload Page
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
