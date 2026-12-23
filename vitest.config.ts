import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Edge Functions import from esm.sh for Deno. In tests, load the same packages from npm instead,
// so handlers run offline and can be mocked. Zod stays on the v3 API the functions pin.
const edgeFunctionImports: Plugin = {
  name: 'edge-function-imports',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('/supabase/functions/')) return;
    return code
      .replace(/https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+/g, '@supabase/supabase-js')
      .replace(/https:\/\/esm\.sh\/zod@3[\d.]+/g, 'zod/v3');
  },
};

export default defineConfig({
  plugins: [edgeFunctionImports, react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    env: {
      VITE_DEMO_MODE: 'true',
    },
  },
});
