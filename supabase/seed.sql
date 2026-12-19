-- De Sista's Sample Placeholder Catalog (GHS in pesewas: 100 pesewas = ₵1.00)
-- NOTE: Placeholder German product data & indicative GHS prices for initial setup.
-- Update prices, stock levels, and real inventory via Admin or SQL migrations before launch.

insert into public.categories (slug, name, subtitle, description, accent_token, image_url, sort_order)
values
  (
    'food',
    'Food & Pantry',
    'Brot, Kaffee & Feinkost',
    'Hearty German wholegrain loaves, heritage preserves, roasted filter coffees, marzipan confections, and pantry staples.',
    'food',
    '/images/cat-food.jpg',
    1
  ),
  (
    'wine',
    'German Wine',
    'Riesling, Spätburgunder & Sekt',
    'Estate-bottled Mosel Rieslings, elegant Pfalz Spätburgunder, crisp Franconian Silvaner, and traditional-method Sekt. 18+ only.',
    'wine',
    '/images/cat-wine.jpg',
    2
  ),
  (
    'laundry',
    'Laundry & Home',
    'Waschmittel & Pflege',
    'Concentrated German laundry detergents, gentle plant-based washes, fabric softeners, and targeted stain care.',
    'laundry',
    '/images/cat-laundry.jpg',
    3
  ),
  (
    'body-essentials',
    'Body Essentials',
    'Körperpflege & Naturkosmetik',
    'Dermatologist-trusted German soaps, botanical shower gels, classic rich creams, and daily oral care.',
    'body',
    '/images/cat-body.jpg',
    4
  )
on conflict (slug) do nothing;

-- Sample placeholder products (16 curated items across all 4 categories)
with cat as (select id, slug from public.categories)
insert into public.products (
  slug, name, short_description, description, category_id, brand,
  price_pesewas, currency, unit_label, unit_price_pesewas, unit_price_basis,
  stock, images, tags, attributes, is_active, is_featured
)
values
  -- FOOD
  (
    'mestemacher-vollkorn-roggenbrot',
    'Vollkorn-Roggenbrot (Wholegrain Rye Bread)',
    'Slow-baked Westphalian wholegrain rye sourdough, rich in natural fibre.',
    'Placeholder catalog item: Traditional German wholegrain rye bread baked slowly in small batches for a deep malty crust and moist crumb. Ready to slice or toast for breakfast with preserves or savoury spreads.',
    (select id from cat where slug = 'food'),
    'Mestemacher',
    7800, 'GHS', '500 g', 15600, 'per kg',
    34,
    array['/images/prod-rye-bread.jpg', '/images/cat-food.jpg'],
    array['Bestseller', 'Vegan', 'Wholegrain'],
    '{"kind":"food","origin":"Gütersloh, Germany","ingredients":"Wholegrain rye meal (60%), water, natural sourdough (wholegrain rye, water), sea salt, oat fibre, yeast.","allergens":["Gluten (Rye, Oats)","May contain traces of sesame and soy"],"dietary":["vegan","vegetarian"],"nutritionPer100g":{"energy":"802 kJ / 191 kcal","fat":"1.2 g","carbs":"35.4 g","fibre":"9.5 g","protein":"5.1 g","salt":"1.1 g"}}'::jsonb,
    true, true
  ),
  (
    'jacobs-kroenung-filterkaffee',
    'Krönung Classic Filter Coffee',
    'Aromatic medium-roast German filter coffee with balanced smoothness.',
    'Placeholder catalog item: Germany''s iconic everyday filter roast crafted from carefully selected Arabica and Robusta beans, gently roasted for a fragrant, rounded cup suited to pour-over or drip brewers.',
    (select id from cat where slug = 'food'),
    'Jacobs',
    19500, 'GHS', '500 g', 39000, 'per kg',
    28,
    array['/images/prod-coffee.jpg', '/images/cat-food.jpg'],
    array['Bestseller', 'Vegan', 'Gluten-Free'],
    '{"kind":"food","origin":"Bremen, Germany","ingredients":"100% roasted and ground coffee beans.","allergens":["None declared"],"dietary":["vegan","vegetarian","gluten-free"],"nutritionPer100g":{"energy":"0 kJ / 0 kcal","fat":"0 g","carbs":"0 g","fibre":"0 g","protein":"0 g","salt":"0 g"}}'::jsonb,
    true, true
  ),
  (
    'niederegger-luebeck-marzipan-klassiker',
    'Lübeck Marzipan Dark Chocolate Classics',
    'Silky roasted-almond marzipan enrobed in crisp bittersweet dark chocolate.',
    'Placeholder catalog item: Crafted in Lübeck with a high Mediterranean almond ratio and lightly sweet finish, dipped in smooth dark chocolate. Presented in a keepsake gift box.',
    (select id from cat where slug = 'food'),
    'Niederegger',
    16500, 'GHS', '200 g', 8250, 'per 100 g',
    19,
    array['/images/prod-marzipan.jpg', '/images/cat-food.jpg'],
    array['Neu', 'Vegetarian', 'Gluten-Free'],
    '{"kind":"food","origin":"Lübeck, Germany","ingredients":"Almonds (40%), dark chocolate (29%: cocoa mass, sugar, cocoa butter, whole milk powder, emulsifier: soy lecithins, vanilla extract), sugar, invert sugar syrup, alcohol.","allergens":["Tree nuts (Almonds)","Milk","Soy","May contain traces of other nuts"],"dietary":["vegetarian","gluten-free"],"nutritionPer100g":{"energy":"2074 kJ / 496 kcal","fat":"31.9 g","carbs":"39.9 g","fibre":"6.2 g","protein":"9.4 g","salt":"0.04 g"}}'::jsonb,
    true, true
  ),
  (
    'schwartau-extra-erdbeere-konfituere',
    'Extra Erdbeere Strawberry Preserve',
    'Sun-ripened whole strawberry fruit spread prepared the traditional German way.',
    'Placeholder catalog item: Generously packed with 50% real strawberries for bright garden-fresh flavour without artificial colours or preservatives. Ideal on warm rolls or sourdough.',
    (select id from cat where slug = 'food'),
    'Schwartau',
    9200, 'GHS', '340 g', 27059, 'per kg',
    42,
    array['/images/prod-preserve.jpg', '/images/cat-food.jpg'],
    array['Vegan', 'Gluten-Free'],
    '{"kind":"food","origin":"Bad Schwartau, Germany","ingredients":"Strawberries (50%), sugar, glucose syrup, lemon juice concentrate, gelling agent: fruit pectin.","allergens":["None declared"],"dietary":["vegan","vegetarian","gluten-free"],"nutritionPer100g":{"energy":"952 kJ / 224 kcal","fat":"0.2 g","carbs":"54.0 g","fibre":"1.2 g","protein":"0.5 g","salt":"0.02 g"}}'::jsonb,
    true, false
  ),

  -- WINE
  (
    'dr-loosen-mosel-riesling-kabinett',
    'Bernkasteler Lay Riesling Kabinett 2023',
    'Slate-driven Mosel Riesling with crisp green apple, white peach, and vibrant acidity.',
    'Placeholder catalog item: Harvested from steep blue-slate vineyards along the Mosel river. Delicately off-dry with electrifying mineral precision and fragrant orchard fruit. Serve chilled at 8–10 °C.',
    (select id from cat where slug = 'wine'),
    'Dr. Loosen',
    38500, 'GHS', '750 ml', 51333, 'per L',
    18,
    array['/images/prod-riesling.jpg', '/images/cat-wine.jpg'],
    array['Bestseller', 'Mosel', '18+'],
    '{"kind":"wine","vintage":2023,"grape":"Riesling","region":"Mosel","abv":"8.5% vol.","volumeMl":750,"sweetness":"halbtrocken","tastingNotes":["White peach","Green apple","Wet slate minerality"],"pairings":["Spicy grilled tilapia","Light poultry","Fresh salads"],"allergens":["Contains sulfites"]}'::jsonb,
    true, true
  ),
  (
    'villa-wolf-pfalz-spaetburgunder',
    'Pfalz Spätburgunder (Pinot Noir) Trocken 2022',
    'Silky dry German Pinot Noir with ripe wild cherry, soft oak spice, and velvety tannins.',
    'Placeholder catalog item: Grown in the warm, sunny Pfalz region of southwestern Germany. Medium-bodied and food-friendly, aged gently in neutral oak casks to highlight pure red-berry aromatics.',
    (select id from cat where slug = 'wine'),
    'Villa Wolf',
    36000, 'GHS', '750 ml', 48000, 'per L',
    14,
    array['/images/prod-pinot.jpg', '/images/cat-wine.jpg'],
    array['Neu', 'Pfalz', '18+'],
    '{"kind":"wine","vintage":2022,"grape":"Spätburgunder","region":"Pfalz","abv":"13.0% vol.","volumeMl":750,"sweetness":"trocken","tastingNotes":["Dark cherry","Forest floor","Subtle clove"],"pairings":["Roasted lamb","Chargrilled meats","Aged cheeses"],"allergens":["Contains sulfites"]}'::jsonb,
    true, true
  ),
  (
    'juliusspital-wuerzburger-silvaner-trocken',
    'Würzburger Silvaner Trocken 2023 (Bocksbeutel)',
    'Dry Franconian classic with crisp pear, meadow herbs, and chalky elegance.',
    'Placeholder catalog item: Bottled in the signature Franconian style from historic Würzburg limestone slopes. Bone-dry, structured, and effortlessly refreshing in warm weather.',
    (select id from cat where slug = 'wine'),
    'Juliusspital',
    41000, 'GHS', '750 ml', 54667, 'per L',
    11,
    array['/images/cat-wine.jpg', '/images/prod-riesling.jpg'],
    array['Franken', '18+'],
    '{"kind":"wine","vintage":2023,"grape":"Silvaner","region":"Franken","abv":"12.5% vol.","volumeMl":750,"sweetness":"trocken","tastingNotes":["Crisp pear","Wild herbs","Limestone finish"],"pairings":["Grilled seafood","Vegetable dishes","Soft cheeses"],"allergens":["Contains sulfites"]}'::jsonb,
    true, false
  ),
  (
    'rotkaeppchen-riesling-sekt-trocken',
    'Flaschengärung Riesling Sekt Trocken',
    'Fine-bubbled German sparkling Riesling with citrus zest and brioche finesse.',
    'Placeholder catalog item: Traditional German sparkling wine crafted from crisp Riesling base wines, offering lively mousse, lemon blossom aromatics, and a clean celebratory finish.',
    (select id from cat where slug = 'wine'),
    'Rotkäppchen',
    29500, 'GHS', '750 ml', 39333, 'per L',
    22,
    array['/images/prod-riesling.jpg', '/images/cat-wine.jpg'],
    array['Bestseller', 'Saale-Unstrut', '18+'],
    '{"kind":"wine","vintage":2023,"grape":"Riesling","region":"Saale-Unstrut","abv":"12.0% vol.","volumeMl":750,"sweetness":"trocken","tastingNotes":["Citrus zest","Green pear","Toasted brioche"],"pairings":["Aperitif","Canapés","Fruit tarts"],"allergens":["Contains sulfites"]}'::jsonb,
    true, false
  ),

  -- LAUNDRY
  (
    'persil-universal-megaperls',
    'Persil Universal Megaperls Laundry Detergent',
    'Concentrated German deep-clean detergent effective even in cold 20 °C washes.',
    'Placeholder catalog item: High-efficiency German Megaperls formula engineered to lift stubborn stains while keeping white cottons luminous and preventing fibre greying. Delivers 20 concentrated washes.',
    (select id from cat where slug = 'laundry'),
    'Persil',
    21500, 'GHS', '1.48 kg (20 washes)', 1075, 'per wash',
    30,
    array['/images/prod-laundry.jpg', '/images/cat-laundry.jpg'],
    array['Bestseller', 'Concentrated'],
    '{"kind":"laundry","washes":20,"scent":"Classic Crisp Linen","ecoFriendly":false,"sensitiveSkin":false,"usageNotes":"Use 1 scoop (74 g) for standard medium-soiled loads in 20–95 °C cycles.","keyIngredients":"15–30% oxygen-based bleaching agents, 5–15% anionic surfactants, enzymes, optical brighteners."}'::jsonb,
    true, true
  ),
  (
    'frosch-aloe-vera-sensitiv-waschmittel',
    'Frosch Aloe Vera Sensitive Liquid Wash',
    'Plant-based dermatologically tested detergent gentle on sensitive skin and fabrics.',
    'Placeholder catalog item: Formulated in Mainz with natural Aloe Vera extracts and biodegradable plant surfactants. Free from added dyes and harsh preservatives—ideal for baby clothes and delicate linens.',
    (select id from cat where slug = 'laundry'),
    'Frosch',
    18900, 'GHS', '1.5 L (22 washes)', 12600, 'per L',
    25,
    array['/images/cat-laundry.jpg', '/images/prod-laundry.jpg'],
    array['Neu', 'Eco-Friendly', 'Sensitive'],
    '{"kind":"laundry","washes":22,"scent":"Gentle Aloe Botanical","ecoFriendly":true,"sensitiveSkin":true,"usageNotes":"Suitable for colours and whites from 20–60 °C. Pour directly into dispenser drawer.","keyIngredients":"5–15% non-ionic surfactants, soap, <5% anionic surfactants, enzymes, Aloe Barbadensis extract."}'::jsonb,
    true, true
  ),
  (
    'lenor-aprilfrisch-weichspueler',
    'Lenor Aprilfrisch Fabric Softener',
    'Long-lasting spring freshness and cloud-soft cotton fibres in humid climates.',
    'Placeholder catalog item: Beloved German fabric conditioner that leaves sheets, towels, and daily garments softly cushioned, easier to iron, and delicately scented with spring blossom and white patchouli.',
    (select id from cat where slug = 'laundry'),
    'Lenor',
    13500, 'GHS', '1.2 L (48 washes)', 11250, 'per L',
    36,
    array['/images/prod-laundry.jpg', '/images/cat-laundry.jpg'],
    array['Bestseller'],
    '{"kind":"laundry","washes":48,"scent":"Aprilfrisch Blossom","ecoFriendly":false,"sensitiveSkin":false,"usageNotes":"Add 25 ml to your washing machine softener compartment for standard 4–5 kg loads.","keyIngredients":"5–15% cationic surfactants, plant-derived softening agents, fragrance."}'::jsonb,
    true, false
  ),
  (
    'dr-beckmann-fleckenteufel-universal',
    'Dr. Beckmann Precision Stain Remover Gel',
    'Targeted German stain treatment with soft applicator brush for collars and spills.',
    'Placeholder catalog item: Fast-acting pre-wash stain gel formulated to break down oil, sauce, coffee, and sweat marks without fading colourfast textiles.',
    (select id from cat where slug = 'laundry'),
    'Dr. Beckmann',
    8800, 'GHS', '250 ml', 3520, 'per 100 ml',
    40,
    array['/images/cat-laundry.jpg', '/images/prod-laundry.jpg'],
    array['Targeted Care'],
    '{"kind":"laundry","washes":25,"scent":"Neutral Clean","ecoFriendly":true,"sensitiveSkin":false,"usageNotes":"Apply directly onto dry stain, leave 10–15 minutes, then wash normally.","keyIngredients":"5–15% non-ionic surfactants, <5% anionic surfactants, natural gall soap extract."}'::jsonb,
    true, false
  ),

  -- BODY ESSENTIALS
  (
    'weleda-sanddorn-pflegedusche',
    'Weleda Sea Buckthorn Creamy Body Wash',
    'Uplifting natural shower cream with organic sea buckthorn, sesame oil, and sunlit citrus.',
    'Placeholder catalog item: Certified natural German body wash blending cold-pressed organic sea buckthorn and sesame oil with gentle sugar surfactants to cleanse while preserving skin hydration.',
    (select id from cat where slug = 'body-essentials'),
    'Weleda',
    16200, 'GHS', '200 ml', 8100, 'per 100 ml',
    27,
    array['/images/prod-body.jpg', '/images/cat-body.jpg'],
    array['Bestseller', 'Natural', 'Vegan'],
    '{"kind":"body","skinType":"All skin types, dry skin","scent":"Sunlit Mandarin & Sea Buckthorn","dermatologicallyTested":true,"vegan":true,"keyIngredients":"Water, Sesamum Indicum Seed Oil, Coco-Glucoside, Hippophae Rhamnoides Oil, Natural Essential Oils."}'::jsonb,
    true, true
  ),
  (
    'nivea-creme-klassik-dose',
    'Nivea Creme Original German Tin',
    'The iconic Hamburg-made intensive moisturiser in the classic metal tin.',
    'Placeholder catalog item: Rich, protective all-purpose moisturising cream enriched with Eucerit to nourish hands, elbows, face, and body—imported directly from Germany.',
    (select id from cat where slug = 'body-essentials'),
    'Nivea',
    8400, 'GHS', '250 ml', 3360, 'per 100 ml',
    52,
    array['/images/cat-body.jpg', '/images/prod-body.jpg'],
    array['Bestseller', 'Iconic'],
    '{"kind":"body","skinType":"All skin types, intensive care","scent":"Classic Nivea Signature","dermatologicallyTested":true,"vegan":false,"keyIngredients":"Aqua, Paraffinum Liquidum, Cera Microcristallina, Glycerin, Lanolin Alcohol (Eucerit), Panthenol."}'::jsonb,
    true, true
  ),
  (
    'sebamed-seifenfreies-waschstueck',
    'Sebamed Soap-Free Cleansing Bar (pH 5.5)',
    'Dermatologist-formulated mild cleansing bar that supports the skin''s natural barrier.',
    'Placeholder catalog item: 100% soap- and alkali-free cleansing bar formulated in Boppard at pH 5.5 with vitamin E and amino acids for gentle daily face and body care.',
    (select id from cat where slug = 'body-essentials'),
    'Sebamed',
    7600, 'GHS', '150 g', 5067, 'per 100 g',
    38,
    array['/images/prod-body.jpg', '/images/cat-body.jpg'],
    array['Sensitive', 'pH 5.5'],
    '{"kind":"body","skinType":"Sensitive & problematic skin","scent":"Mild Fresh","dermatologicallyTested":true,"vegan":true,"keyIngredients":"Disodium Lauryl Sulfosuccinate, Triticum Vulgare Starch, Panthenol, Tocopheryl Acetate (Vitamin E), Lecithin."}'::jsonb,
    true, false
  ),
  (
    'elmex-kariesschutz-zahnpasta',
    'Elmex Caries Protection Toothpaste',
    'German pharmacy-favourite amine fluoride toothpaste for strong, remineralised enamel.',
    'Placeholder catalog item: Clinically trusted daily toothpaste featuring Olaflur amine fluoride to shield enamel against mineral loss and leave a clean, understated mint finish.',
    (select id from cat where slug = 'body-essentials'),
    'Elmex',
    6800, 'GHS', '75 ml', 9067, 'per 100 ml',
    45,
    array['/images/cat-body.jpg', '/images/prod-body.jpg'],
    array['Neu', 'Pharmacy Care'],
    '{"kind":"body","skinType":"Daily oral care (Adults & 7+)","scent":"Clean Mild Mint","dermatologicallyTested":true,"vegan":true,"keyIngredients":"Aqua, Hydrated Silica, Sorbitol, Hydroxyethylcellulose, Olaflur (Amine Fluoride 1400 ppm F-), Aroma."}'::jsonb,
    true, false
  )
on conflict (slug) do nothing;
