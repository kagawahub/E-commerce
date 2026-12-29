-- Rename the wine department to "Drinks & Cellar" (Wines, Spirits & Soft Drinks)
-- and add German Whisky, Champagne-style Sekt, and German Soft Drinks.

update public.categories
set
  name = 'Drinks & Cellar',
  subtitle = 'Wines, Spirits & Soft Drinks',
  description = 'Estate German wines, Bavarian single malt whisky, celebratory sparkling champagne-style Sekt, and crisp German soft drinks like Spezi & Apfelschorle.',
  image_url = '/images/cat-drinks.jpg'
where slug = 'wine';

insert into public.products (
  slug,
  name,
  short_description,
  description,
  category_id,
  brand,
  price_pesewas,
  currency,
  unit_label,
  unit_price_pesewas,
  unit_price_basis,
  stock,
  images,
  tags,
  attributes,
  is_active,
  is_featured
)
select
  item.slug,
  item.name,
  item.short_description,
  item.description,
  cat.id,
  item.brand,
  item.price_pesewas,
  'GHS',
  item.unit_label,
  item.unit_price_pesewas,
  item.unit_price_basis,
  item.stock,
  item.images,
  item.tags,
  item.attributes,
  true,
  item.is_featured
from public.categories cat
cross join (
  values
    (
      'slyrs-bavarian-single-malt-whisky',
      'Bavarian Single Malt Whisky',
      'Smooth German single malt whisky aged in American white oak casks in the Bavarian Alps.',
      'Distilled from finest Bavarian malted barley and pure Alpine spring water at Lake Schliersee, then matured in new American white oak barrels for rich vanilla, honey, and toasted spice notes.',
      'Slyrs',
      69500,
      '700 ml',
      99286,
      'per L',
      14,
      array['/images/prod-whisky.jpg', '/images/cat-drinks.jpg'],
      array['New', 'Whisky', 'Bavaria'],
      '{"kind":"wine","vintage":2022,"grape":"Malted Barley (Single Malt)","region":"Bavaria (Schliersee)","abv":"43.0% vol.","volumeMl":700,"sweetness":"trocken","tastingNotes":["Warm vanilla","Caramelized oak","Alpine honey & gentle spice"],"pairings":["Neat or on the rocks","Dark chocolate","Evening celebrations"],"allergens":["None declared"]}'::jsonb,
      true
    ),
    (
      'fuerst-von-metternich-riesling-champagne-sekt-brut',
      'Riesling Sekt Brut (Champagne Style)',
      'Crisp, celebratory German sparkling wine with fine persistent bubbles and white-peach elegance.',
      'Crafted in the Rheingau from hand-selected German Riesling grapes, this refined Brut sparkling wine delivers a lively champagne-style mousse, fresh citrus aromatics, and a dry, clean finish.',
      'Fürst von Metternich',
      31000,
      '750 ml',
      41333,
      'per L',
      18,
      array['/images/prod-champagne.jpg', '/images/cat-drinks.jpg'],
      array['New', 'Champagne Style', 'Rheingau'],
      '{"kind":"wine","vintage":2023,"grape":"Riesling Brut","region":"Rheingau","abv":"12.5% vol.","volumeMl":750,"sweetness":"trocken","tastingNotes":["White peach","Fine brioche","Crisp lime mousse"],"pairings":["Toasts & celebrations","Seafood platters","Light appetizers"],"allergens":["Contains sulfites"]}'::jsonb,
      true
    ),
    (
      'paulaner-spezi-cola-orange-6-pack',
      'Original Spezi Cola-Orange (6-Pack)',
      'Iconic Munich sparkling cola blended with zesty sun-ripened orange soda — 0.0% alcohol.',
      'Germany’s beloved refreshing soft drink combining smooth cola with bright, tangy orange lemonade. Served ice-cold, it is a crowd favorite for family meals, parties, and Accra afternoons.',
      'Paulaner',
      11500,
      '6 × 500 ml',
      3833,
      'per L',
      32,
      array['/images/prod-spezi.jpg', '/images/cat-drinks.jpg'],
      array['New', 'Soft Drink', 'Alcohol-Free'],
      '{"kind":"wine","vintage":2026,"grape":"Cola & Orange Soft Drink","region":"Munich, Germany","abv":"0.0% vol.","volumeMl":3000,"sweetness":"halbtrocken","tastingNotes":["Zesty orange","Classic cola","Crisp sparkling refreshment"],"pairings":["Served ice-cold","Grilled dishes","Everyday refreshment"],"allergens":["None"]}'::jsonb,
      true
    ),
    (
      'gerolsteiner-apfelschorle-apple-spritzer-6-pack',
      'German Apfelschorle Sparkling Apple (6-Pack)',
      'Naturally crisp German sparkling apple juice spritzer made with mineral water — 0.0% alcohol.',
      'A classic German refreshment blending 60% orchard-pressed apple juice with naturally sparkling German mineral water. No artificial sweeteners, lightly fizzy, and wonderfully thirst-quenching.',
      'Gerolsteiner',
      13000,
      '6 × 330 ml',
      6566,
      'per L',
      28,
      array['/images/prod-apfelschorle.jpg', '/images/cat-drinks.jpg'],
      array['New', 'Soft Drink', 'Alcohol-Free'],
      '{"kind":"wine","vintage":2026,"grape":"Apple Juice & Mineral Water","region":"Eifel, Germany","abv":"0.0% vol.","volumeMl":1980,"sweetness":"halbtrocken","tastingNotes":["Crisp green apple","Natural mineral fizz","Clean orchard finish"],"pairings":["Chilled over ice","Lunch & brunch","Family refreshment"],"allergens":["None"]}'::jsonb,
      false
    )
) as item (
  slug, name, short_description, description, brand, price_pesewas, unit_label,
  unit_price_pesewas, unit_price_basis, stock, images, tags, attributes, is_featured
)
where cat.slug = 'wine'
on conflict (slug) do nothing;
