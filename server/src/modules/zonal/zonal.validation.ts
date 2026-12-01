import { z } from 'zod';
import { ComplaintStatus, Priority, VehicleType, WasteCategory } from '../../types';
import { buildPolygonAroundPoint } from '../../utils/geo';

const coordinateTupleSchema = z.tuple([
  z.number().finite().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180'),
  z.number().finite().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90'),
]);

const coordinateObjectSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

export function normalizeRingCoordinates(
  rawPoints: Array<[number, number] | { lat: number; lng: number }>
): [number, number][] {
  const ring: [number, number][] = rawPoints.map((pt) =>
    Array.isArray(pt) ? [pt[0], pt[1]] : [pt.lng, pt.lat]
  );

  if (ring.length >= 3) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
  }

  return ring;
}

export const complaintListQuerySchema = z.object({
  status: z.nativeEnum(ComplaintStatus).optional(),
  wasteCategory: z.nativeEnum(WasteCategory).optional(),
  priority: z.nativeEnum(Priority).optional(),
  unallocatedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const assignComplaintAreaSchema = z.object({
  collectionAreaId: z.string().uuid('Valid collection area ID is required'),
});

export const collectionAreaPayloadSchema = z
  .object({
    name: z.string().trim().min(2, 'Area name must be at least 2 characters').max(150),
    code: z
      .string()
      .trim()
      .min(2, 'Area code must be at least 2 characters')
      .max(30)
      .regex(/^[A-Za-z0-9_-]+$/, 'Area code may only contain letters, numbers, hyphens, and underscores'),
    wardNumber: z.string().trim().max(20).optional().nullable(),
    isActive: z.boolean().optional().default(true),
    coordinates: z
      .array(z.union([coordinateTupleSchema, coordinateObjectSchema]))
      .min(3, 'Polygon boundary must contain at least 3 distinct points')
      .optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    radiusMeters: z.coerce.number().min(100).max(25000).optional().default(1500),
  })
  .transform((data, ctx) => {
    if (data.coordinates && data.coordinates.length >= 3) {
      return {
        name: data.name,
        code: data.code,
        wardNumber: data.wardNumber,
        isActive: data.isActive,
        coordinates: data.coordinates,
      };
    }
    if (data.latitude !== undefined && data.longitude !== undefined) {
      return {
        name: data.name,
        code: data.code,
        wardNumber: data.wardNumber,
        isActive: data.isActive,
        coordinates: buildPolygonAroundPoint(data.latitude, data.longitude, data.radiusMeters),
      };
    }
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Provide either polygon coordinates or center latitude/longitude',
      path: ['coordinates'],
    });
    return z.NEVER;
  });

export const newDriverInputSchema = z.object({
  name: z.string().trim().min(2, 'Driver name must be at least 2 characters').max(100),
  phone: z.string().trim().min(8, 'Valid phone number is required').max(20),
  email: z.string().trim().email('Valid email address is required').max(255),
  licenseNumber: z.string().trim().min(3, 'License number is required').max(50),
  password: z.string().min(8, 'Driver password must be at least 8 characters').max(100),
});

export const newVehicleInputSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .min(4, 'Vehicle registration number is required')
    .max(30),
  vehicleType: z.nativeEnum(VehicleType, {
    errorMap: () => ({ message: 'Invalid vehicle type' }),
  }),
  capacityKg: z.coerce.number().positive('Capacity must be greater than 0').max(50000),
});

export const createCollectorUnitSchema = z
  .object({
    unitCode: z
      .string()
      .trim()
      .min(2, 'Unit code is required')
      .max(30)
      .regex(/^[A-Za-z0-9_-]+$/, 'Unit code may only contain letters, numbers, hyphens, and underscores'),
    name: z.string().trim().min(2, 'Unit name is required').max(120),
    driverId: z.string().uuid().optional(),
    newDriver: newDriverInputSchema.optional(),
    vehicleId: z.string().uuid().optional(),
    newVehicle: newVehicleInputSchema.optional(),
    areaIds: z.array(z.string().uuid()).optional(),
    collectionAreaIds: z.array(z.string().uuid()).optional(),
    primaryAreaId: z.string().uuid().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .transform((data) => ({
    ...data,
    areaIds: data.areaIds ?? data.collectionAreaIds ?? [],
  }))
  .refine((data) => Boolean(data.driverId) !== Boolean(data.newDriver), {
    message: 'Select an existing driver or register a new driver',
    path: ['driverId'],
  })
  .refine((data) => Boolean(data.vehicleId) !== Boolean(data.newVehicle), {
    message: 'Select an existing vehicle or register a new vehicle',
    path: ['vehicleId'],
  });

export const updateCollectorUnitSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  unitCode: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  isActive: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const replaceDriverSchema = z
  .object({
    driverId: z.string().uuid().optional(),
    newDriver: newDriverInputSchema.optional(),
    reason: z.string().trim().min(3, 'Replacement reason is required').max(300),
  })
  .refine((data) => Boolean(data.driverId) !== Boolean(data.newDriver), {
    message: 'Select an existing driver or register a new driver',
    path: ['driverId'],
  });

export const replaceVehicleSchema = z
  .object({
    vehicleId: z.string().uuid().optional(),
    newVehicle: newVehicleInputSchema.optional(),
    reason: z.string().trim().min(3, 'Replacement reason is required').max(300),
  })
  .refine((data) => Boolean(data.vehicleId) !== Boolean(data.newVehicle), {
    message: 'Select an existing vehicle or register a new vehicle',
    path: ['vehicleId'],
  });

export const updateUnitAreasSchema = z.object({
  areaIds: z.array(z.string().uuid()).min(1, 'At least one collection area is required'),
  primaryAreaId: z.string().uuid().optional(),
});

export const adjudicateDisputeSchema = z.object({
  decision: z.enum(['accept_completion', 'reopen', 'needs_inspection']),
  officerNotes: z.string().trim().min(3, 'Officer review notes are required').max(1000),
});
