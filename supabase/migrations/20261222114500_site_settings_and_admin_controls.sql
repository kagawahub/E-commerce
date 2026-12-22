-- Site Control Settings singleton table for Owner Admin Portal
-- Publicly readable so the storefront reflects live owner settings immediately.
-- Writable strictly by authenticated admins present in public.admin_users.

CREATE TABLE IF NOT EXISTS public.site_settings (
  id text PRIMARY KEY CHECK (id = 'default'),
  store_name text NOT NULL DEFAULT 'De Sista''s',
  announcement_text text NOT NULL DEFAULT '',
  hero_title text NOT NULL DEFAULT '',
  hero_subtitle text NOT NULL DEFAULT '',
  contact_phone text NOT NULL DEFAULT '+233 (0) 55 737 2750',
  whatsapp_digits text NOT NULL DEFAULT '233557372750',
  contact_email text NOT NULL DEFAULT 'ghowusuboss@gmail.com',
  pickup_address text NOT NULL DEFAULT 'Agblezaa, Spintex, Accra, Ghana',
  opening_hours text NOT NULL DEFAULT 'Mon – Sat · 8:00 AM – 9:00 PM GMT',
  maintenance_mode boolean NOT NULL DEFAULT false,
  maintenance_message text NOT NULL DEFAULT 'We are currently restocking fresh German goods. Please check back shortly or message us on WhatsApp.',
  delivery_enabled boolean NOT NULL DEFAULT true,
  pickup_enabled boolean NOT NULL DEFAULT true,
  momo_mtn_enabled boolean NOT NULL DEFAULT true,
  momo_telecel_enabled boolean NOT NULL DEFAULT true,
  momo_airteltigo_enabled boolean NOT NULL DEFAULT true,
  whatsapp_button_enabled boolean NOT NULL DEFAULT true,
  language_switcher_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Site settings are publicly readable" ON public.site_settings;
CREATE POLICY "Site settings are publicly readable"
  ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert site settings" ON public.site_settings;
CREATE POLICY "Admins can insert site settings"
  ON public.site_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can update site settings" ON public.site_settings;
CREATE POLICY "Admins can update site settings"
  ON public.site_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.site_settings TO authenticated;

INSERT INTO public.site_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;
