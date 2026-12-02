import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import multer from 'multer';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { paginated, success } from '../../utils/response';
import { verifyUploadedPhotos, computeImageHashes } from '../../utils/trashVision';
import {
  confirmComplaintResolution,
  createCitizenComplaint,
  disputeComplaintResolution,
  findDuplicateComplaintPhoto,
  getCitizenComplaint,
  getCitizenComplaintPhotoPath,
  listCitizenComplaints,
  listCitizenNotifications,
  markCitizenNotificationRead,
} from './complaint.service';
import {
  hasSupportedImageSignature,
  isDecodableImage,
  validateComplaintPayload,
  validateDisputePayload,
  validateImageFile,
} from './complaint.validation';
import { ComplaintValidationError } from './complaint.errors';

const uploadDirectory = path.resolve(env.UPLOAD_DIR, 'complaints');
fs.mkdirSync(uploadDirectory, { recursive: true });

const extensionByMimeType: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const complaintUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, callback) => {
    if (!extensionByMimeType[file.mimetype]) {
      callback(new ComplaintValidationError('Photos must be JPEG, PNG, or WebP images'));
      return;
    }
    callback(null, true);
  },
});

function getCitizenId(req: Request): string {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }
  return req.user.userId;
}

async function removeFiles(files: Array<{ path: string }>): Promise<void> {
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.promises.unlink(file.path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    })
  );
}

function parsePositiveInteger(value: unknown, fallback: number, maximum: number): number {
  const parsed = typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
}

export async function createComplaint(req: Request, res: Response): Promise<void> {
  const files = Array.isArray(req.files) ? req.files : [];
  const savedFiles: Array<{ path: string; url: string }> = [];
  try {
    if (files.length === 0) {
      throw new ComplaintValidationError('At least one complaint photo is required');
    }

    for (const file of files) {
      validateImageFile(file);
      if (!hasSupportedImageSignature(file.buffer) || !(await isDecodableImage(file.buffer))) {
        throw new ComplaintValidationError('Uploaded photo content is not a supported image');
      }
    }

    const photoHashes = await Promise.all(files.map((file) => computeImageHashes(file.buffer)));
    const isDuplicatePhoto = await findDuplicateComplaintPhoto(photoHashes);
    if (isDuplicatePhoto) {
      throw new ComplaintValidationError(
        'Duplicate photo detected. This image has already been submitted in a previous complaint — please capture a fresh photo.'
      );
    }

    const visionCheck = await verifyUploadedPhotos(files, 'trash_present');
    if (!visionCheck.approved) {
      throw new ComplaintValidationError(visionCheck.reason);
    }

    const payload = validateComplaintPayload(req.body);
    const savedWithHashes: Array<{ path: string; url: string; imageHash: string; perceptualHash: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const filename = `${crypto.randomUUID()}${extensionByMimeType[file.mimetype]}`;
      const filePath = path.join(uploadDirectory, filename);
      await fs.promises.writeFile(filePath, file.buffer, { flag: 'wx' });
      const record = {
        path: filePath,
        url: `/uploads/complaints/${filename}`,
        imageHash: photoHashes[i].imageHash,
        perceptualHash: photoHashes[i].perceptualHash,
      };
      savedFiles.push({ path: record.path, url: record.url });
      savedWithHashes.push(record);
    }
    const complaint = await createCitizenComplaint(
      getCitizenId(req),
      payload,
      savedWithHashes.map((file) => ({
        url: file.url,
        imageHash: file.imageHash,
        perceptualHash: file.perceptualHash,
      }))
    );
    success(res, { complaint }, 'Complaint submitted successfully', 201);
  } catch (error) {
    await removeFiles(savedFiles);
    throw error;
  }
}

export async function getComplaintPhoto(req: Request, res: Response): Promise<void> {
  const filename = path.basename(req.params.filename);
  if (!filename || filename !== req.params.filename) throw new AppError('Photo not found', 404);
  const photoUrl = await getCitizenComplaintPhotoPath(getCitizenId(req), req.params.complaintId, filename);
  if (!photoUrl) throw new AppError('Photo not found', 404);
  res.sendFile(path.resolve(env.UPLOAD_DIR, photoUrl.replace(/^\/uploads\//, '')));
}

export async function listComplaints(req: Request, res: Response): Promise<void> {
  const page = parsePositiveInteger(req.query.page, 1, 1000000);
  const limit = parsePositiveInteger(req.query.limit, 20, 50);
  const result = await listCitizenComplaints(getCitizenId(req), page, limit);
  paginated(res, result.complaints, result.total, page, limit, 'Citizen complaints retrieved successfully');
}

export async function getComplaint(req: Request, res: Response): Promise<void> {
  const complaint = await getCitizenComplaint(getCitizenId(req), req.params.complaintId);
  if (!complaint) throw new AppError('Complaint not found', 404);
  success(res, { complaint }, 'Complaint retrieved successfully');
}

export async function getComplaintStatus(req: Request, res: Response): Promise<void> {
  const complaint = await getCitizenComplaint(getCitizenId(req), req.params.complaintId);
  if (!complaint) throw new AppError('Complaint not found', 404);
  success(
    res,
    {
      complaintId: complaint.id,
      complaintNumber: complaint.complaintNumber,
      status: complaint.status,
      requiresGeographicAllocation: complaint.requiresGeographicAllocation,
      updatedAt: complaint.updatedAt,
    },
    'Complaint status retrieved successfully'
  );
}

export async function verifyComplaintHandler(req: Request, res: Response): Promise<void> {
  const complaint = await confirmComplaintResolution(
    getCitizenId(req),
    req.params.complaintId,
    req.ip
  );
  success(res, { complaint }, 'Thank you! Complaint resolution confirmed.');
}

export async function disputeComplaintHandler(req: Request, res: Response): Promise<void> {
  const files = Array.isArray(req.files) ? req.files : [];
  const savedFiles: Array<{ path: string; url: string }> = [];

  try {
    for (const file of files) {
      validateImageFile(file);
      if (!hasSupportedImageSignature(file.buffer) || !(await isDecodableImage(file.buffer))) {
        throw new ComplaintValidationError('Uploaded photo content is not a supported image');
      }
    }

    const payload = validateDisputePayload(req.body);

    for (const file of files) {
      const filename = `${crypto.randomUUID()}${extensionByMimeType[file.mimetype]}`;
      const filePath = path.join(uploadDirectory, filename);
      await fs.promises.writeFile(filePath, file.buffer, { flag: 'wx' });
      savedFiles.push({ path: filePath, url: `/uploads/complaints/${filename}` });
    }

    const complaint = await disputeComplaintResolution(
      getCitizenId(req),
      req.params.complaintId,
      payload.reason,
      savedFiles.map((f) => f.url),
      req.ip
    );
    success(res, { complaint }, 'Dispute submitted for Zonal Office review');
  } catch (error) {
    await removeFiles(savedFiles);
    throw error;
  }
}

export async function listNotificationsHandler(req: Request, res: Response): Promise<void> {
  const notifications = await listCitizenNotifications(getCitizenId(req));
  success(res, { notifications }, 'Notifications retrieved successfully');
}

export async function markNotificationReadHandler(req: Request, res: Response): Promise<void> {
  await markCitizenNotificationRead(getCitizenId(req), req.params.notificationId);
  success(res, null, 'Notification marked as read');
}
