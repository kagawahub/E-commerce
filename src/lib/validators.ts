import { z } from 'zod';
import { sanitizePlainText } from '@/lib/utils';

export { sanitizePlainText };

export const ghanaPhoneRegex = /^(\+233|0)[235]\d{8}$/;

export function normalizeGhanaPhone(raw: string): string {
  return raw.replace(/[\s-()]/g, '');
}

export const checkoutFormSchema = z
  .object({
    guestName: z
      .string()
      .transform(sanitizePlainText)
      .pipe(z.string().min(2, 'Please enter your full name').max(120, 'Name is too long')),
    guestEmail: z.string().trim().toLowerCase().email('Please enter a valid email address'),
    guestPhone: z
      .string()
      .transform(normalizeGhanaPhone)
      .refine((v) => ghanaPhoneRegex.test(v), {
        message: 'Enter a valid Ghana phone number (e.g. 0241234567 or +233241234567)',
      }),
    shippingZoneId: z.enum(['greater-accra-delivery', 'accra-pickup'], {
      message: 'Please choose Delivery or Pick up in Greater Accra',
    }),
    streetLine: z
      .string()
      .transform(sanitizePlainText)
      .pipe(z.string().max(200))
      .optional()
      .default('Greater Accra (Destination set on rider app)'),
    landmark: z.string().transform(sanitizePlainText).pipe(z.string().max(150)).optional().default(''),
    city: z.string().transform(sanitizePlainText).pipe(z.string().max(80)).optional().default('Accra'),
    region: z
      .string()
      .transform(sanitizePlainText)
      .pipe(z.string().max(80))
      .optional()
      .default('Greater Accra'),
    ghanaPostGps: z
      .string()
      .transform(sanitizePlainText)
      .pipe(z.string().max(30))
      .optional()
      .default(''),
    deliveryPlatform: z.enum(['uber', 'bolt', 'yango']).nullable().optional().default(null),
    pickupConfirmed: z.boolean().optional().default(false),
    paymentMethod: z.enum(['momo_mtn', 'momo_telecel', 'momo_airteltigo', 'cash_on_delivery']),
    momoNumber: z.string().optional().default('').transform((v) => normalizeGhanaPhone(v)),
    ageVerified18Plus: z.boolean().optional().default(true),
    notes: z.string().transform(sanitizePlainText).pipe(z.string().max(400)).optional().default(''),
    containsAlcohol: z.boolean().optional().default(false),
  })
  .superRefine((values, ctx) => {
    if (values.paymentMethod === 'cash_on_delivery' && values.shippingZoneId !== 'accra-pickup') {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'Cash is only accepted when you pick up your order',
      });
    }
  });

export type CheckoutFormValues = z.input<typeof checkoutFormSchema>;
export type CheckoutPayload = z.output<typeof checkoutFormSchema>;

export const authSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().transform(sanitizePlainText).pipe(z.string().max(120)).optional(),
});

export const adminProductSchema = z.object({
  name: z.string().trim().min(3).max(160),
  brand: z.string().trim().min(2).max(80),
  priceGhs: z.coerce.number().min(1, 'Price must be at least ₵1.00').max(100000),
  stock: z.coerce.number().int().min(0).max(9999),
  unit_label: z.string().trim().min(1).max(60),
  is_active: z.boolean(),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(160),
  brand: z.string().trim().max(80).optional().default(''),
  categorySlug: z.enum(['food', 'wine', 'laundry', 'body-essentials', 'gadgets']),
  short_description: z.string().trim().max(220).optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
  priceGhs: z.coerce.number().min(0.5, 'Enter a valid price in GHS (₵)').max(100000),
  discountPriceGhs: z.union([z.literal(''), z.coerce.number().min(0).max(100000)]).optional(),
  unit_label: z.string().trim().max(60).optional().default(''),
  unitPriceGhs: z.union([z.literal(''), z.coerce.number().min(0).max(100000)]).optional(),
  unitPriceBasis: z.string().trim().max(30).optional().default(''),
  stock: z
    .union([z.literal(''), z.coerce.number().int().min(0).max(9999)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? 10 : v)),
  tags: z.string().trim().max(200).optional().default(''),
  is_featured: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
  // Food (all optional)
  foodOrigin: z.string().trim().max(100).optional().default('Germany'),
  foodIngredients: z.string().trim().max(800).optional().default(''),
  foodAllergens: z.string().trim().max(300).optional().default(''),
  foodDietary: z.array(z.enum(['vegan', 'vegetarian', 'gluten-free'])).optional().default([]),
  // Wine (all optional)
  wineVintage: z
    .union([z.literal(''), z.coerce.number().int().min(1980).max(2035)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? new Date().getFullYear() : v)),
  wineGrape: z.string().trim().max(80).optional().default(''),
  wineRegion: z.string().trim().max(80).optional().default('Germany'),
  wineAbv: z.string().trim().max(24).optional().default(''),
  wineSweetness: z.enum(['trocken', 'halbtrocken', 'lieblich']).optional().default('trocken'),
  // Laundry (all optional)
  laundryWashes: z
    .union([z.literal(''), z.coerce.number().int().min(0).max(500)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? 0 : v)),
  laundryScent: z.string().trim().max(80).optional().default(''),
  laundryEco: z.boolean().optional().default(false),
  laundrySensitive: z.boolean().optional().default(false),
  laundryUsage: z.string().trim().max(400).optional().default(''),
  // Body (all optional)
  bodySkinType: z.string().trim().max(100).optional().default('All skin types'),
  bodyScent: z.string().trim().max(80).optional().default(''),
  bodyVegan: z.boolean().optional().default(false),
  bodyIngredients: z.string().trim().max(800).optional().default(''),
  // Gadgets (all optional)
  gadgetPower: z.string().trim().max(80).optional().default('220–240V (Ghana compatible)'),
  gadgetWarranty: z.string().trim().max(80).optional().default('12-month store warranty'),
  gadgetFeatures: z.string().trim().max(400).optional().default(''),
  gadgetBox: z.string().trim().max(240).optional().default(''),
}).superRefine((val, ctx) => {
  if (
    typeof val.discountPriceGhs === 'number' &&
    val.discountPriceGhs > 0 &&
    val.discountPriceGhs >= val.priceGhs
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['discountPriceGhs'],
      message: 'Discount price must be lower than the regular price',
    });
  }
});

export type CreateProductFormInput = z.input<typeof createProductSchema>;
export type CreateProductFormValues = z.output<typeof createProductSchema>;
