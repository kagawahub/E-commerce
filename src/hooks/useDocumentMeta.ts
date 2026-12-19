import { useEffect } from 'react';
import { SHOP_CONFIG } from '@/config/shop';

interface DocumentMetaOptions {
  title: string;
  description?: string;
  jsonLd?: Record<string, unknown> | null;
}

export function useDocumentMeta({ title, description, jsonLd }: DocumentMetaOptions): void {
  useEffect(() => {
    document.title = title.includes(SHOP_CONFIG.brandName)
      ? title
      : `${title} — ${SHOP_CONFIG.brandName}`;

    if (description) {
      let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'description';
        document.head.appendChild(meta);
      }
      meta.content = description;
    }

    const scriptId = 'de-sistas-jsonld';
    const existing = document.getElementById(scriptId);
    if (jsonLd) {
      const script = existing ?? document.createElement('script');
      script.id = scriptId;
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(jsonLd);
      if (!existing) document.head.appendChild(script);
    } else if (existing) {
      existing.remove();
    }

    return () => {
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [title, description, jsonLd]);
}
