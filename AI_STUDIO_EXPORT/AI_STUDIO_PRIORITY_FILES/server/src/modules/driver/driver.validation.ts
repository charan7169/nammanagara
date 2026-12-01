import { z } from 'zod';
import { AppError } from '../../middleware/errorHandler';
import { TaskStatus } from '../../types';

const latitudeSchema = z.coerce
  .number({ invalid_type_error: 'Latitude must be a number' })
  .finite()
  .min(-90, 'Latitude must be between -90 and 90')
  .max(90, 'Latitude must be between -90 and 90');

const longitudeSchema = z.coerce
  .number({ invalid_type_error: 'Longitude must be a number' })
  .finite()
  .min(-180, 'Longitude must be between -180 and 180')
  .max(180, 'Longitude must be between -180 and 180');

export const startDutySchema = z
  .object({
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    accuracy: z.coerce.number().min(0).optional(),
  })
  .refine(
    (data) =>
      (data.latitude === undefined && data.longitude === undefined) ||
      (data.latitude !== undefined && data.longitude !== undefined),
    { message: 'Both latitude and longitude are required when sending initial GPS location' }
  );

export const locationUpdateSchema = z.object({
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  accuracy: z.coerce.number().min(0).optional(),
  speed: z.coerce.number().min(0).optional(),
  heading: z.coerce.number().min(0).max(360).optional(),
});

export const taskTransitionSchema = z
  .object({
    status: z.enum([TaskStatus.EN_ROUTE, TaskStatus.ARRIVED, TaskStatus.IN_PROGRESS]),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .refine(
    (data) =>
      (data.latitude === undefined && data.longitude === undefined) ||
      (data.latitude !== undefined && data.longitude !== undefined),
    { message: 'Both latitude and longitude must be provided together' }
  );

export const completeTaskSchema = z.object({
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  notes: z.string().trim().max(500).optional(),
});

export const historyQuerySchema = z.object({
  range: z.enum(['today', 'week', 'month']).default('today'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  [TaskStatus.PENDING]: [TaskStatus.ASSIGNED, TaskStatus.CANCELLED],
  [TaskStatus.ASSIGNED]: [TaskStatus.EN_ROUTE, TaskStatus.CANCELLED],
  [TaskStatus.EN_ROUTE]: [TaskStatus.ARRIVED, TaskStatus.FAILED],
  [TaskStatus.ARRIVED]: [TaskStatus.IN_PROGRESS, TaskStatus.FAILED],
  [TaskStatus.IN_PROGRESS]: [TaskStatus.COMPLETED, TaskStatus.FAILED],
  [TaskStatus.COMPLETED]: [],
  [TaskStatus.FAILED]: [],
  [TaskStatus.CANCELLED]: [],
};

export function assertValidTaskTransition(current: TaskStatus, next: TaskStatus): void {
  const allowed = ALLOWED_TASK_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new AppError(
      `Invalid task status transition from '${current}' to '${next}'`,
      400
    );
  }
}
