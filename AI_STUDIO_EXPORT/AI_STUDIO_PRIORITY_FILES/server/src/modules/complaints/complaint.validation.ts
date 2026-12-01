import { z } from 'zod';
import sharp from 'sharp';
import { WasteCategory } from '../../types';
import { ComplaintValidationError } from './complaint.errors';

const complaintPayloadSchema = z.object({
  latitude: z.coerce
    .number({ invalid_type_error: 'Latitude must be a number' })
    .finite('Latitude must be a finite number')
    .min(-90, 'Latitude must be between -90 and 90')
    .max(90, 'Latitude must be between -90 and 90'),
  longitude: z.coerce
    .number({ invalid_type_error: 'Longitude must be a number' })
    .finite('Longitude must be a finite number')
    .min(-180, 'Longitude must be between -180 and 180')
    .max(180, 'Longitude must be between -180 and 180'),
  wasteCategory: z.nativeEnum(WasteCategory, {
    errorMap: () => ({ message: 'Invalid waste category' }),
  }),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be 500 characters or fewer')
    .optional()
    .transform((value) => value || undefined),
});

export type ComplaintPayload = z.infer<typeof complaintPayloadSchema>;

const disputePayloadSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a brief reason (at least 5 characters)')
    .max(500, 'Dispute reason must be 500 characters or fewer'),
});

export type DisputePayload = z.infer<typeof disputePayloadSchema>;

export function validateDisputePayload(input: unknown): DisputePayload {
  return disputePayloadSchema.parse(input);
}

export interface UploadMetadata {
  mimetype: string;
  size: number;
  originalname: string;
}

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const maxImageSizeBytes = 10 * 1024 * 1024;

export function validateComplaintPayload(input: unknown): ComplaintPayload {
  return complaintPayloadSchema.parse(input);
}

export function validateImageFile(file: UploadMetadata): void {
  if (!allowedImageTypes.has(file.mimetype)) {
    throw new ComplaintValidationError('Photos must be JPEG, PNG, or WebP images');
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new ComplaintValidationError('Uploaded photo is empty or invalid');
  }

  if (file.size > maxImageSizeBytes) {
    throw new ComplaintValidationError('Each photo must be 10 MB or smaller');
  }
}

export function hasSupportedImageSignature(buffer: Buffer): boolean {
  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  return isJpeg || isPng || isWebp;
}

/** Fully decodes the image so spoofed or truncated files are rejected before persistence. */
export async function isDecodableImage(buffer: Buffer): Promise<boolean> {
  try {
    await sharp(buffer, { limitInputPixels: 40_000_000 }).rotate().toBuffer();
    return true;
  } catch {
    return false;
  }
}
