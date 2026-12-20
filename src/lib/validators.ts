import { z } from 'zod';
import { getShippingZone } from '@/config/shop';

export const ghanaPhoneRegex = /^(\+233|0)[235]\d{8}$/;

export function normalizeGhanaPhone(raw: string): string {
  return raw.replace(/[\s-()]/g, '');
}

export const checkoutFormSchema = z
  .object({
    guestName: z
      .string()
      .trim()
      .min(2, 'Please enter your full name')
      .max(120, 'Name is too long'),
    guestEmail: z.string().trim().email('Please enter a valid email address'),
    guestPhone: z
      .string()
      .transform(normalizeGhanaPhone)
      .refine((v) => ghanaPhoneRegex.test(v), {
        message: 'Enter a valid Ghana phone number (e.g. 0241234567 or +233241234567)',
      }),
    shippingZoneId: z.string().min(1, 'Please select a delivery zone'),
    streetLine: z
      .string()
      .trim()
      .min(3, 'Enter your street address, house number, or pickup note')
      .max(200),
    landmark: z.string().trim().max(150).optional().default(''),
    city: z.string().trim().min(2, 'Enter your city or neighbourhood').max(80),
    region: z.string().trim().min(2, 'Enter your region').max(80),
    ghanaPostGps: z.string().trim().max(30).optional().default(''),
    paymentMethod: z.enum(['momo_mtn', 'momo_telecel', 'momo_airteltigo', 'cash_on_delivery']),
    momoNumber: z
      .string()
      .optional()
      .default('')
      .transform((v) => normalizeGhanaPhone(v)),
    ageVerified18Plus: z.boolean(),
    notes: z.string().trim().max(400).optional().default(''),
    containsAlcohol: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const zone = getShippingZone(data.shippingZoneId);

    if (data.paymentMethod !== 'cash_on_delivery') {
      if (!data.momoNumber || !ghanaPhoneRegex.test(data.momoNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['momoNumber'],
          message: 'Enter a valid Ghana Mobile Money number for payment approval',
        });
      }
    }

    if (data.paymentMethod === 'cash_on_delivery' && !zone.allowsCod) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paymentMethod'],
        message: 'Cash on Delivery is available only in Greater Accra or Accra Showroom Pickup',
      });
    }

    if (data.containsAlcohol && !data.ageVerified18Plus) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ageVerified18Plus'],
        message: 'You must confirm you are 18+ to purchase German wine',
      });
    }

    if (data.containsAlcohol && !zone.allowsAlcohol) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['shippingZoneId'],
        message:
          'Wine delivery is currently available for Greater Accra, Kumasi, Takoradi/Cape Coast, and Accra Pickup',
      });
    }
  });

export type CheckoutFormValues = z.input<typeof checkoutFormSchema>;
export type CheckoutPayload = z.output<typeof checkoutFormSchema>;

export const authSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().trim().max(120).optional(),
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
  categorySlug: z.enum(['food', 'wine', 'laundry', 'body-essentials']),
  short_description: z.string().trim().max(220).optional().default(''),
  description: z.string().trim().max(2000).optional().default(''),
  priceGhs: z.coerce.number().min(0.5, 'Enter a valid price in GHS (₵)').max(100000),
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
});

export type CreateProductFormInput = z.input<typeof createProductSchema>;
export type CreateProductFormValues = z.output<typeof createProductSchema>;
