# De Sista's — Curated German Goods Storefront (Ghana)

Modern, responsive e-commerce storefront for **De Sista's**, selling authentic German **Food**, **Wine (18+)**, **Laundry**, and **Body Essentials** across Ghana in **GHS (₵)** with **Mobile Money (MTN MoMo, Telecel Cash, AirtelTigo Money)** and **Cash on Delivery**.

## Stack

- **Frontend:** React 19 + TypeScript (strict) + Vite + React Router
- **Styling:** Tailwind CSS v4 with CSS design tokens (`src/styles/tokens.css`) + Radix UI primitives + Framer Motion
- **Data & State:** TanStack Query + Zustand (`localStorage` persisted cart + optional Supabase sync) + Zod validation
- **Backend:** Supabase Postgres (migrations, strict RLS on every table, Storage policies), Supabase Auth, and Deno Edge Functions (`create-order`, `payment-webhook`, `send-order-email`)
- **Demo Fallback:** Works out of the box without Supabase keys using the built-in placeholder catalog mirroring `supabase/seed.sql`.

## Commands

```bash
npm install        # install dependencies
npm run dev        # start Vite dev server
npm run build      # production build
npm run lint       # ESLint check
npm run typecheck  # TypeScript strict check
npm test           # Vitest unit & component tests
```

## Connecting Supabase

1. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (never expose `service_role` in frontend env vars).
2. Apply migrations & placeholder seed:
   ```bash
   npx supabase start
   npx supabase db reset
   ```
3. Grant your owner account admin access by inserting your Auth user UUID into `public.admin_users`.
4. Deploy Edge Functions (`create-order`, `verify-payment`, `payment-webhook`, `confirm-pickup`, `record-cash-payment`, `manage-admins`, `send-order-email`) and set server-only secrets via `supabase secrets set`. Checkout refuses Mobile Money orders until `PAYSTACK_SECRET_KEY` is set.

## Stock and payments

`products.stock` is what can still be sold. Checkout subtracts from it when the order is created and holds it for 30 minutes (`STOCK_HOLD_MINUTES` in `create-order`). Payment keeps it; expiry or cancelling the order returns it. `orders.stock_status` records where each order stands.

Cash orders are for pickup only, one open order per phone number, and are held for 48 hours (`CASH_HOLD_HOURS` in `create-order`, and `cashHoldHours` in `src/config/shop.ts`). Staff record the cash in the admin order list, which marks the order paid. If the buyer also pays online, the owner is emailed to refund that payment.

If a buyer pays after the hold ended and the item has sold out, the order is marked paid with `stock_status = 'short'`, is not confirmed, and the owner is emailed to restock or refund.

`npm test` runs these rules against an in-memory Postgres. `supabase/tests/race.sh` checks them with truly simultaneous connections on a throwaway local Postgres.

Staff stock changes go through the `record_inventory_movement` and `undo_inventory_movement` database functions, which add to or subtract from the current stock. The product form only saves a stock figure if nobody changed the stock while it was open.

## Activity log

Database triggers write `admin_audit_logs` in the same transaction as each staff change to products, stock, order status and settings. Cash payments and staff accounts are logged by `record_cash_payment` and the `manage-admins` function. Nobody can write to the log through the Data API. Changes made in the Supabase dashboard are not logged, because no staff member is signed in there.

## Configuration & Launch Checklist

- Shop currency (`GHS ₵`), Ghana delivery zones, and Mobile Money / Cash rules live in `src/config/shop.ts`.
- Replace placeholder product copy/prices in `supabase/seed.sql` and placeholder legal text in `src/pages/Legal.tsx` before going live.
- **SEO note:** Because this is a Vite SPA, consider adding a prerender step (e.g., Vike or static route prerendering) for `/category/*` and `/product/*` pages before public launch for stronger search engine indexing.
