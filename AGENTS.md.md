# Agent.md — De Sista's E-commerce Site

Guidance for any AI coding agent working in this repository. Read this fully before making changes.

## 1. Project Overview

**De Sista's** is a shop selling German goods. This project is its web-based e-commerce storefront.

**Product categories**
1. **Food** — German pantry staples, sweets, bread and baking goods, sausages and spreads, snacks, coffee and tea
2. **Wine** — German wines (Riesling, Spätburgunder, Silvaner, Sekt, etc.)
3. **Laundry** — detergents, softeners, stain removers, household care
4. **Body Essentials** — soap, shower gels, lotions, toothpaste, deodorant, personal care

**Goals**
- A beautiful, modern, premium-feeling shopping experience
- Fast, mobile-first browsing and a frictionless checkout
- Easy for the shop owner to manage products, prices and orders

## 2. Brand & Design Direction

The site must look **very beautiful and modern**. Design quality is a core requirement, not a finishing touch.

**Tone:** warm, clean, trustworthy, with a quiet German craftsmanship feel (precision, quality, heritage) rather than kitsch (no clip-art flags, no lederhosen clichés).

**Visual language**
- Generous whitespace, strong typographic hierarchy, large high-quality product photography
- Soft rounded corners (12–20px), subtle shadows, smooth micro-interactions (150–300ms ease-out)
- Light theme by default; dark mode optional
- Category-specific accent tones used sparingly:
  - Food: warm amber / crust brown
  - Wine: deep burgundy / Riesling gold
  - Laundry: fresh blue / linen white
  - Body: soft sage / sand

**Suggested palette (define as design tokens, never hardcode)**
- `--color-bg`: #FBF9F6 (warm off-white)
- `--color-surface`: #FFFFFF
- `--color-ink`: #1B1B1F
- `--color-muted`: #6B6B75
- `--color-primary`: #1F3A34 (deep forest green)
- `--color-accent`: #C8A24A (German gold)
- `--color-wine`: #6D1F2F

**Typography**
- Headings: an elegant serif (e.g. Fraunces, Playfair Display, or similar)
- Body/UI: a clean sans (e.g. Inter, DM Sans)
- Load via `next/font` or self-host; max 2 families

**Key UI patterns**
- Sticky header with search, cart drawer and category mega-menu
- Hero with large imagery and one clear call to action
- Category tiles, featured products, "Neu" / "Bestseller" badges
- Product cards: image, name, size/weight, price (and unit price), quick-add button
- Slide-in cart drawer, not a separate page, for quick edits
- Skeleton loaders instead of spinners
- Empty, error and 404 states must be designed too

## 3. Tech Stack (defaults; confirm before changing)

The owner's preferences are **React** and **Supabase**. These are fixed; don't swap them out.

- **Frontend:** React 18+ with TypeScript, built with Vite
- **Routing:** React Router
- **Styling:** Tailwind CSS with design tokens; shadcn/ui or Radix primitives for accessible components
- **Animation:** Framer Motion (sparingly)
- **Server state:** TanStack Query for fetching/caching Supabase data
- **Client state:** Zustand for the cart (persisted to localStorage, synced to the database for logged-in users)
- **Backend (Supabase):**
  - Postgres for products, categories, orders and customers
  - Supabase Auth for accounts (email/password, magic link, optional Google)
  - Supabase Storage for product images
  - Row Level Security (RLS) on every table
  - Edge Functions for server-only work: creating Stripe checkout sessions, handling Stripe webhooks, sending order emails
- **Payments:** Stripe Checkout (cards, Apple/Google Pay; add PayPal and SEPA/Klarna if serving EU)
- **Images:** Supabase Storage with image transformations, WebP/AVIF, consistent aspect ratios, lazy loading
- **SEO note:** a plain Vite SPA is weaker for SEO. Add prerendering for product and category pages (e.g. `vite-plugin-ssr`/Vike or a prerender step), or migrate to a React framework later if needed. Raise this with the owner before launch.
- **Testing:** Vitest + Testing Library; Playwright for the checkout flow
- **Lint/format:** ESLint + Prettier, strict TypeScript

## 4. Suggested Structure

```
/src
  /pages
    Home.tsx
    Category.tsx             # /category/:slug (food, wine, laundry, body-essentials)
    Product.tsx              # /product/:slug
    Cart.tsx
    Checkout.tsx
    /account/                # login, orders, addresses
    /admin/                  # product & order management (role-protected)
  /components
    /ui/                     # buttons, inputs, badges, dialogs
    /shop/                   # ProductCard, CartDrawer, CategoryNav...
  /hooks                     # useProducts, useCart, useAuth...
  /lib
    supabase.ts              # Supabase client (anon key only)
    stripe.ts
    utils.ts
    validators.ts
  /store                     # Zustand stores
  /styles                    # tokens, globals
  /types                     # generated Supabase types
/supabase
  /migrations                # SQL migrations (source of truth for schema)
  /functions                 # Edge Functions (checkout, webhooks, emails)
  seed.sql                   # placeholder German products
/public                      # static assets
/docs
```

## 5. Core Features

**MVP**
- Home, category and product pages
- Search, filters (price, brand, region, vintage/grape for wine, dietary tags for food) and sorting
- Cart drawer, checkout, order confirmation email
- Guest checkout and optional accounts
- Responsive layout (mobile first)
- Basic SEO and sitemap

**Later**
- Wishlist, reviews, gift cards, bundles ("Frühstücks-Box")
- Subscriptions for laundry/body essentials
- Multi-language (EN/DE), multi-currency
- Admin dashboard with inventory and analytics

## 6. Data Model (minimum, as Supabase Postgres tables)

All schema changes go through SQL migrations in `/supabase/migrations`. Never edit the schema by hand in the dashboard without capturing it as a migration. Regenerate TypeScript types after each change.

- `Product`: id, slug, name, description, category, brand, price, currency, unit/size, unitPrice, stock, images[], tags[], attributes (JSON), isActive
- `Category`: id, slug, name, parentId
- `Order`, `OrderItem`, `Customer`, `Address`, `Payment`
- Wine attributes: vintage, grape, region, ABV, volume, sweetness (trocken/halbtrocken/lieblich)
- Food attributes: ingredients, allergens, nutrition, dietary flags (vegan, vegetarian, gluten-free)

## 7. Compliance & Business Rules

- **Alcohol (wine):** require an age confirmation (18+) at checkout and show a notice on wine pages; check shipping-region rules for alcohol before enabling a destination.
- **Food labeling:** show ingredients and allergens clearly on every food product.
- **Prices:** show unit price (per kg/L/100ml) where applicable; state whether VAT is included.
- **Legal pages:** Imprint, Privacy Policy, Terms, Shipping & Returns, Cookie consent. Required for EU customers (GDPR).
- **Payments:** never store card data; use the payment provider's hosted fields.
- Confirm shop currency, shipping zones and tax setup with the owner before building checkout. Keep them in config, not hardcoded.

## 8. Coding Conventions

- TypeScript strict mode; no `any` without a comment explaining why
- Small, single-purpose components; server components by default, `"use client"` only when needed
- Use design tokens and Tailwind theme values, never magic colors or pixel values
- Validate all input on the server (Zod); sanitize and escape user content
- Keep secrets in environment variables; never commit `.env`
- **Supabase security (critical):**
  - Only the `anon` key may appear in frontend code. The `service_role` key lives only in Edge Functions and must never reach the browser or the repo.
  - Enable RLS on every table. Products and categories: public read, admin-only write. Orders, addresses and customers: users can only read/write their own rows.
  - Admin rights come from a role claim or an `admin_users` table checked in RLS policies, never from client-side checks alone.
  - Orders are created and marked paid only by the Stripe webhook Edge Function, never trusted from the client.
  - Frontend env vars use the `VITE_` prefix (e.g. `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- Prices stored as integers (minor units), formatted at display time
- Write meaningful commit messages (`feat:`, `fix:`, `chore:`, `docs:`)

## 9. Quality Bar

- **Accessibility:** WCAG 2.2 AA — semantic HTML, keyboard navigation, visible focus, alt text, sufficient contrast, reduced-motion support
- **Performance:** Lighthouse ≥ 90 on mobile; LCP < 2.5s; lazy-load below-the-fold images; no layout shift
- **SEO:** unique titles/meta, Open Graph, JSON-LD `Product` schema, clean slugs, sitemap.xml, robots.txt
- **Responsive:** test at 360, 768, 1024, 1440px
- **Security:** CSRF protection, rate-limited auth, secure headers, dependency audit

## 10. Working Rules for the Agent

1. Plan before large changes; summarize what you will touch.
2. Make focused, reviewable changes; don't refactor unrelated code.
3. Keep the design consistent with Section 2; if a change affects the look and feel, show a preview or screenshot description.
4. Run lint, type-check and tests before declaring work done.
5. Don't add dependencies without a clear reason; prefer what's already in the stack.
6. Use realistic placeholder content (German products, EUR-style formatting) and clearly mark it as placeholder. Never invent legal text, certifications or health claims.
7. Ask the owner before making decisions on: brand name spelling, logo, currency, shipping regions, payment methods, hosting.
8. Never delete or overwrite data, migrations or environment config without explicit confirmation.

## 11. Commands (update once scaffolded)

```
npm install        # install dependencies
npm run dev        # start dev server
npm run build      # production build
npm run lint       # lint
npm run typecheck  # TypeScript check
npm test           # unit tests
npm run e2e        # Playwright tests

npx supabase start                 # run local Supabase (Docker)
npx supabase db reset              # re-apply migrations + seed locally
npx supabase migration new <name>  # create a migration
npx supabase gen types typescript --local > src/types/database.ts
npx supabase functions serve       # run Edge Functions locally
```

## 12. Definition of Done

- Matches the design direction and is responsive
- Accessible and keyboard-usable
- Lint, types and tests pass
- No console errors; loading, empty and error states handled
- Documented if it adds config, env vars or a new pattern
