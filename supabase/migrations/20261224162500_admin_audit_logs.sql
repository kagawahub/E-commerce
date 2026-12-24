-- Append-only Admin Accountability & Security Audit Log
-- Records every product creation, edit, visibility toggle, photo update, deletion,
-- walk-in sale, stock addition/subtraction, and inventory undo with actor name,
-- email, role, and exact timestamp.
-- Security: Admins can SELECT and INSERT (strictly as themselves); NO UPDATE or DELETE
-- policies exist so audit history cannot be tampered with from the client.

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  actor_email text NOT NULL DEFAULT '',
  actor_role text NOT NULL DEFAULT 'admin' CHECK (actor_role IN ('admin', 'manager')),
  action text NOT NULL CHECK (
    action IN (
      'product_created',
      'product_updated',
      'product_deleted',
      'product_visibility_toggled',
      'product_photo_updated',
      'stock_added',
      'stock_subtracted',
      'walk_in_sale_logged',
      'inventory_movement_undone'
    )
  ),
  target_type text NOT NULL CHECK (target_type IN ('product', 'inventory')),
  target_id text,
  target_name text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_id
  ON public.admin_audit_logs(target_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_actor_id
  ON public.admin_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action
  ON public.admin_audit_logs(action);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can read audit logs"
  ON public.admin_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can insert own audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can insert own audit logs"
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

-- Append-only: explicitly grant SELECT and INSERT only (never UPDATE or DELETE)
GRANT SELECT, INSERT ON public.admin_audit_logs TO authenticated;
