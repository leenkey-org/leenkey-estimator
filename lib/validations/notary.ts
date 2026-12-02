import { z } from "zod";

// The notary of a property (DECISIONS.md 2026-12-02, « Coordonnées du
// notaire »): the same rules as the table property_notaries (migration
// 20261202100000_property_notaries.sql), checked here first to say which
// field is wrong.

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

/** « 01 23 45 67 89 », « +33 1 23 45 67 89 »: 6 to 15 digits, spaces, dots, dashes, brackets. */
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 .()-]{6,30}$/)
  .refine((value) => {
    const digits = value.replace(/[^0-9]/g, "").length;
    return digits >= 6 && digits <= 15;
  });

export const notaryContactSchema = z.object({
  propertyId: z.string().uuid(),
  name: text(2, 120),
  office: text(2, 160),
  email: z
    .string()
    .trim()
    .max(254)
    .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/),
  phone,
  // Facultative: an empty field is no address.
  address: z
    .string()
    .trim()
    .max(300)
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || value.length >= 5),
});

export type NotaryContactInput = z.input<typeof notaryContactSchema>;
export type NotaryContactField = Exclude<keyof NotaryContactInput, "propertyId">;

export const notaryPropertySchema = z.object({ propertyId: z.string().uuid() });
