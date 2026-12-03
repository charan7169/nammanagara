import { z } from 'zod';
import { ComplaintStatus, OfficeUserRole, WasteCategory } from '../../types';
import { buildPolygonAroundPoint } from '../../utils/geo';
import { normalizeRingCoordinates } from '../zonal/zonal.validation';

const coordinateTupleSchema = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
]);

const coordinateObjectSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

export const createZonalOfficeSchema = z
  .object({
    name: z.string().trim().min(2, 'Office name is required').max(150),
    code: z
      .string()
      .trim()
      .min(2, 'Office code is required')
      .max(30)
      .regex(/^[A-Za-z0-9_-]+$/, 'Office code may only contain letters, numbers, hyphens, and underscores'),
    address: z.string().trim().min(4, 'Address is required').max(500),
    city: z.string().trim().min(2).max(100).default('Bengaluru'),
    state: z.string().trim().min(2).max(100).default('Karnataka'),
    phone: z.string().trim().max(20).optional().nullable(),
    email: z.string().trim().email('Valid email is required').max(255).optional().nullable(),
    coordinates: z
      .array(z.union([coordinateTupleSchema, coordinateObjectSchema]))
      .min(3)
      .optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    radiusMeters: z.coerce.number().min(200).max(25000).optional(),
    radiusKm: z.coerce.number().min(0.2).max(25).optional(),
    radius: z.coerce.number().min(0.2).max(25000).optional(),
    initialManager: z
      .object({
        name: z.string().trim().min(2).max(100),
        email: z.string().trim().email().max(255),
        password: z.string().min(8).max(100),
      })
      .optional(),
  })
  .transform((data) => {
    const effectiveRadiusMeters =
      data.radiusMeters ??
      (data.radiusKm !== undefined
        ? Math.round(data.radiusKm * 1000)
        : data.radius !== undefined
          ? data.radius <= 50
            ? Math.round(data.radius * 1000)
            : Math.round(data.radius)
          : 1500);
    const resolvedCoords =
      data.coordinates ??
      (data.latitude !== undefined && data.longitude !== undefined
        ? buildPolygonAroundPoint(data.latitude, data.longitude, effectiveRadiusMeters)
        : undefined);
    return {
      name: data.name,
      code: data.code,
      address: data.address,
      city: data.city,
      state: data.state,
      phone: data.phone,
      email: data.email,
      coordinates: resolvedCoords,
      initialManager: data.initialManager,
    };
  });

export const updateZonalOfficeSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    address: z.string().trim().min(4).max(500).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    state: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    email: z.string().trim().email().max(255).nullable().optional(),
    isActive: z.boolean().optional(),
    coordinates: z
      .array(z.union([coordinateTupleSchema, coordinateObjectSchema]))
      .min(3)
      .optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    radiusMeters: z.coerce.number().min(200).max(25000).optional(),
    radiusKm: z.coerce.number().min(0.2).max(25).optional(),
    radius: z.coerce.number().min(0.2).max(25000).optional(),
  })
  .transform((data) => {
    const effectiveRadiusMeters =
      data.radiusMeters ??
      (data.radiusKm !== undefined
        ? Math.round(data.radiusKm * 1000)
        : data.radius !== undefined
          ? data.radius <= 50
            ? Math.round(data.radius * 1000)
            : Math.round(data.radius)
          : 1500);
    const resolvedCoords =
      data.coordinates ??
      (data.latitude !== undefined && data.longitude !== undefined
        ? buildPolygonAroundPoint(data.latitude, data.longitude, effectiveRadiusMeters)
        : undefined);
    return {
      name: data.name,
      address: data.address,
      city: data.city,
      state: data.state,
      phone: data.phone,
      email: data.email,
      isActive: data.isActive,
      coordinates: resolvedCoords,
    };
  });

export const userListQuerySchema = z.object({
  role: z
    .enum(['super_admin', 'manager', 'operator', 'verifier', 'driver', 'citizen'])
    .optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createSuperAdminSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

export const createOfficeUserSchema = z.object({
  zonalOfficeId: z.string().uuid('Valid zonal office ID is required'),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(100),
  role: z.nativeEnum(OfficeUserRole),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export const updateOfficeUserRoleSchema = z.object({
  role: z.nativeEnum(OfficeUserRole),
  reason: z.string().trim().min(3, 'Reason is required for role change').max(300),
});

export const adminComplaintQuerySchema = z.object({
  status: z.nativeEnum(ComplaintStatus).optional(),
  wasteCategory: z.nativeEnum(WasteCategory).optional(),
  zonalOfficeId: z.string().uuid().optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminComplaintInterventionSchema = z.object({
  action: z.enum([
    'escalate_urgent',
    'escalate',
    'force_close',
    'close',
    'reopen',
    'flag_review',
  ]),
  reason: z.string().trim().min(10, 'Exceptional intervention requires a detailed reason (min 10 chars)').max(500),
});

export const auditLogQuerySchema = z.object({
  actorType: z.enum(['citizen', 'driver', 'office_user', 'super_admin', 'system']).optional(),
  entityType: z.string().trim().max(50).optional(),
  action: z.string().trim().max(100).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export { normalizeRingCoordinates };
