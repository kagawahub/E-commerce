-- Inventory & Walk-in Sales ledger for De Sista's Owner Admin Portal
-- Tracks walk-in shop sales (with GHS revenue in integer pesewas), restocks (+),
-- and manual stock deductions (-) with full admin-only RLS.

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('walk_in_sale', 'restock', 'adjustment_out')),
  quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
  unit_price_pesewas integer NOT NULL DEFAULT 0 CHECK (unit_price_pesewas >= 0),
  total_pesewas integer NOT NULL DEFAULT 0 CHECK (total_pesewas >= 0),
  payment_method text NOT NULL DEFAULT 'cash' CHECK (
    payment_method IN ('cash', 'momo_mtn', 'momo_telecel', 'momo_airteltigo', 'card', 'none')
  ),
  buyer_name text NOT NULL DEFAULT 'Walk-in Buyer',
  notes text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_created_at
  ON public.inventory_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_id
  ON public.inventory_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type
  ON public.inventory_movements(movement_type);

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read inventory movements" ON public.inventory_movements;
CREATE POLICY "Admins can read inventory movements"
  ON public.inventory_movements
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can insert inventory movements" ON public.inventory_movements;
CREATE POLICY "Admins can insert inventory movements"
  ON public.inventory_movements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can delete inventory movements" ON public.inventory_movements;
CREATE POLICY "Admins can delete inventory movements"
  ON public.inventory_movements
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

GRANT SELECT, INSERT, DELETE ON public.inventory_movements TO authenticated;
