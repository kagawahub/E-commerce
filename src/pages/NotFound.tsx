import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Primitives';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';

export function NotFoundPage() {
  useDocumentMeta({ title: 'Page Not Found' });

  return (
    <div className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-accent)]">
        404 · Page Not Found
      </p>
      <h1 className="mt-3 font-serif-editorial text-4xl font-semibold text-[var(--color-ink)] sm:text-5xl">
        This aisle doesn&apos;t exist
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
        The page you&apos;re looking for may have moved or been renamed. Explore our curated German
        food, wine, laundry, and body essentials instead.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link to="/">
          <Button size="lg" className="rounded-full px-7">
            Return Home
          </Button>
        </Link>
        <Link to="/shop">
          <Button size="lg" variant="outline" className="rounded-full px-7">
            Browse All Goods
          </Button>
        </Link>
      </div>
    </div>
  );
}
