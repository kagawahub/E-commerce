-- Update Food & Pantry department:
-- 1. Remove Bread (mestemacher-vollkorn-roggenbrot) and Chocolate (niederegger-luebeck-marzipan-klassiker)
-- 2. Add Oil, Sardine, Corned Beef, and Rice
-- 3. Refresh Food category subtitle & description

DELETE FROM public.products
WHERE slug IN (
  'mestemacher-vollkorn-roggenbrot',
  'niederegger-luebeck-marzipan-klassiker'
);

UPDATE public.categories
SET
  subtitle = 'Oil, Rice, Coffee & Pantry',
  description = 'Everyday European pantry staples including sunflower cooking oil, long-grain parboiled rice, sardines, corned beef, filter coffee, and fruit preserves.'
WHERE slug = 'food';

WITH food_cat AS (
  SELECT id FROM public.categories WHERE slug = 'food' LIMIT 1
)
INSERT INTO public.products (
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
SELECT
  v.slug,
  v.name,
  v.short_description,
  v.description,
  food_cat.id,
  v.brand,
  v.price_pesewas,
  'GHS',
  v.unit_label,
  v.unit_price_pesewas,
  v.unit_price_basis,
  v.stock,
  v.images,
  v.tags,
  v.attributes,
  true,
  v.is_featured
FROM food_cat
CROSS JOIN (
  VALUES
    (
      'german-sunflower-cooking-oil',
      'Pure Sunflower Cooking Oil',
      'Light, golden German sunflower cooking oil ideal for everyday frying, sautéing, and baking.',
      'Pure refined German sunflower cooking oil with a clean, neutral taste and high smoke point. Naturally rich in Vitamin E—versatile for frying, stews, salads, and everyday family cooking.',
      'Thomy',
      8500,
      '1 L',
      8500,
      'per L',
      45,
      ARRAY['/images/prod-oil.jpg', '/images/cat-food.jpg'],
      ARRAY['Bestseller', 'Vegan', 'Gluten-Free'],
      '{"kind":"food","origin":"Germany","ingredients":"100% pure sunflower oil.","allergens":["None declared"],"dietary":["vegan","vegetarian","gluten-free"],"nutritionPer100g":{"energy":"3404 kJ / 828 kcal","fat":"92.0 g","carbs":"0 g","fibre":"0 g","protein":"0 g","salt":"0 g"}}'::jsonb,
      true
    ),
    (
      'gourmet-sardines-vegetable-oil',
      'Sardines in Vegetable Oil',
      'Tender whole European sardines packed in light vegetable oil with easy pull-tab lid.',
      'Carefully selected whole sardines gently cooked and sealed in light vegetable oil for rich savoury flavour and natural omega-3 goodness. Ready to enjoy with rice, bread, gari, or salads.',
      'Appel',
      3200,
      '125 g',
      25600,
      'per kg',
      60,
      ARRAY['/images/prod-sardine.jpg', '/images/cat-food.jpg'],
      ARRAY['New', 'Gluten-Free'],
      '{"kind":"food","origin":"Cuxhaven, Germany","ingredients":"Sardines (70%), sunflower vegetable oil (29%), salt.","allergens":["Fish"],"dietary":["gluten-free"],"nutritionPer100g":{"energy":"930 kJ / 223 kcal","fat":"15.2 g","carbs":"0 g","fibre":"0 g","protein":"21.5 g","salt":"1.1 g"}}'::jsonb,
      true
    ),
    (
      'premium-corned-beef-340g',
      'Premium Corned Beef',
      'Rich, tender ready-to-serve corned beef in a classic 340 g tin—perfect for stews and rice.',
      'Hearty, finely cured European corned beef crafted for rich flavour and firm, sliceable texture. Ideal for classic Ghanaian corned beef stew, jollof sides, sandwiches, and quick family meals.',
      'Tulip',
      6800,
      '340 g',
      20000,
      'per kg',
      40,
      ARRAY['/images/prod-corned-beef.jpg', '/images/cat-food.jpg'],
      ARRAY['Bestseller', 'Gluten-Free'],
      '{"kind":"food","origin":"Germany / EU","ingredients":"Cooked beef (80%), beef broth, salt, sugar, spices, preservative: sodium nitrite.","allergens":["None declared"],"dietary":["gluten-free"],"nutritionPer100g":{"energy":"920 kJ / 220 kcal","fat":"13.0 g","carbs":"0.5 g","fibre":"0 g","protein":"25.0 g","salt":"1.8 g"}}'::jsonb,
      true
    ),
    (
      'long-grain-parboiled-rice-5kg',
      'Long-Grain Parboiled Rice',
      'Fluffy, non-sticky German-packed long-grain parboiled rice for jollof, waakye, and everyday meals.',
      'Selected long-grain parboiled rice that cooks up light, separate, and aromatic every time without clumping. Packed in a sturdy 5 kg pantry bag built for family kitchens.',
      'Oryza',
      18500,
      '5 kg',
      3700,
      'per kg',
      35,
      ARRAY['/images/prod-rice.jpg', '/images/cat-food.jpg'],
      ARRAY['Bestseller', 'Vegan', 'Gluten-Free'],
      '{"kind":"food","origin":"Hamburg, Germany","ingredients":"100% long-grain parboiled rice.","allergens":["None declared"],"dietary":["vegan","vegetarian","gluten-free"],"nutritionPer100g":{"energy":"1485 kJ / 350 kcal","fat":"0.6 g","carbs":"78.0 g","fibre":"1.4 g","protein":"7.4 g","salt":"0.01 g"}}'::jsonb,
      true
    )
) AS v(
  slug,
  name,
  short_description,
  description,
  brand,
  price_pesewas,
  unit_label,
  unit_price_pesewas,
  unit_price_basis,
  stock,
  images,
  tags,
  attributes,
  is_featured
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  short_description = EXCLUDED.short_description,
  description = EXCLUDED.description,
  brand = EXCLUDED.brand,
  price_pesewas = EXCLUDED.price_pesewas,
  unit_label = EXCLUDED.unit_label,
  unit_price_pesewas = EXCLUDED.unit_price_pesewas,
  unit_price_basis = EXCLUDED.unit_price_basis,
  stock = EXCLUDED.stock,
  images = EXCLUDED.images,
  tags = EXCLUDED.tags,
  attributes = EXCLUDED.attributes,
  is_active = true,
  is_featured = EXCLUDED.is_featured;
