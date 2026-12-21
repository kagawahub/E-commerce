-- Add Gadgets & Appliances department and 2 sample German home gadgets

insert into public.categories (slug, name, subtitle, description, accent_token, image_url, sort_order)
values (
  'gadgets',
  'Gadgets & Appliances',
  'Home & Kitchen Tech',
  'Precision German home appliances, steam irons, electric kettles, and reliable everyday gadgets built to last.',
  'gadgets',
  '/images/cat-gadgets.jpg',
  5
)
on conflict (slug) do update set
  name = excluded.name,
  subtitle = excluded.subtitle,
  description = excluded.description,
  accent_token = excluded.accent_token,
  image_url = excluded.image_url,
  sort_order = excluded.sort_order;

with cat as (select id from public.categories where slug = 'gadgets')
insert into public.products (
  slug, name, short_description, description, category_id, brand,
  price_pesewas, currency, unit_label, unit_price_pesewas, unit_price_basis,
  stock, images, tags, attributes, is_active, is_featured
)
values
  (
    'bosch-sensixx-steam-iron-2400w',
    'Sensixx Ceramic Steam Iron (2400W)',
    'Fast-heating German steam iron with smooth PalladiumGlissée ceramic soleplate.',
    'Sample placeholder listing: Engineered for effortless crease removal on crisp cotton shirts and heavy linens. Features powerful continuous steam, drip-stop protection, and built-in anti-calc cleaning.',
    (select id from cat),
    'Bosch',
    68000, 'GHS', '2400 W · 220–240V', null, null,
    12,
    array['/images/prod-iron.jpg', '/images/cat-gadgets.jpg'],
    array['New', 'Bestseller'],
    '{"kind":"gadgets","powerSpec":"2400W · 220–240V (Ghana compatible)","warranty":"12-month store warranty","keyFeatures":["Ceramic non-stick glide soleplate","140 g/min steam shot + vertical steam","3AntiCalc self-clean system & DripStop"],"whatsInBox":"Bosch Sensixx Steam Iron, filling beaker, user manual."}'::jsonb,
    true, true
  ),
  (
    'wmf-stelio-stainless-electric-kettle',
    'Stelio Brushed Steel Electric Kettle (1.7L)',
    'Cromargan stainless-steel cordless German kettle with rapid 2400W boil.',
    'Sample placeholder listing: Crafted in satin-finish German Cromargan 18/10 stainless steel with one-hand lid release, concealed heating element, washable limescale filter, and dry-boil safety shutoff.',
    (select id from cat),
    'WMF',
    59500, 'GHS', '1.7 L · 2400 W', null, null,
    15,
    array['/images/prod-kettle.jpg', '/images/cat-gadgets.jpg'],
    array['New'],
    '{"kind":"gadgets","powerSpec":"2400W · 220–240V (Ghana compatible)","warranty":"12-month store warranty","keyFeatures":["Cromargan 18/10 brushed stainless steel body","360° cordless base with integrated cord wrap","Removable washable anti-scale filter & auto shutoff"],"whatsInBox":"WMF Stelio 1.7L Kettle, 360° power base, user manual."}'::jsonb,
    true, true
  )
on conflict (slug) do nothing;
