import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { paginated, success } from '../../utils/response';
import { verifyCompletionAgainstComplaint } from '../../utils/trashVision';
import { ComplaintValidationError } from '../complaints/complaint.errors';
import {
  hasSupportedImageSignature,
  isDecodableImage,
  validateImageFile,
} from '../complaints/complaint.validation';
import {
  completeDriverTask,
  endDuty,
  getComplaintPhotoUrlsForTask,
  getDriverDashboard,
  getDriverFullProfile,
  getDriverTaskDetail,
  getDriverTaskHistory,
  getDriverTaskPhotoPath,
  recordDriverLocation,
  startDuty,
  transitionDriverTask,
} from './driver.service';
import {
  completeTaskSchema,
  historyQuerySchema,
  locationUpdateSchema,
  startDutySchema,
  taskTransitionSchema,
} from './driver.validation';

const uploadDirectory = path.resolve(env.UPLOAD_DIR, 'complaints');
fs.mkdirSync(uploadDirectory, { recursive: true });

const extensionByMimeType: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function getDriverId(req: Request): string {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }
  return req.user.userId;
}

export async function getDashboardHandler(req: Request, res: Response): Promise<void> {
  const dashboard = await getDriverDashboard(getDriverId(req));
  success(res, dashboard, 'Driver dashboard retrieved');
}

export async function startDutyHandler(req: Request, res: Response): Promise<void> {
  const parsed = startDutySchema.parse(req.body ?? {});
  const coords =
    parsed.latitude !== undefined && parsed.longitude !== undefined
      ? { latitude: parsed.latitude, longitude: parsed.longitude, accuracy: parsed.accuracy }
      : undefined;
  const result = await startDuty(getDriverId(req), coords, req.ip);
  success(res, result, 'Duty started successfully', 201);
}

export async function endDutyHandler(req: Request, res: Response): Promise<void> {
  const result = await endDuty(getDriverId(req), req.ip);
  success(res, result, 'Duty ended successfully');
}

export async function updateLocationHandler(req: Request, res: Response): Promise<void> {
  const payload = locationUpdateSchema.parse(req.body);
  const result = await recordDriverLocation(getDriverId(req), payload);
  success(res, result, 'Location recorded');
}

export async function getTaskDetailHandler(req: Request, res: Response): Promise<void> {
  const task = await getDriverTaskDetail(getDriverId(req), req.params.taskId);
  if (!task) {
    throw new AppError('Task not found', 404);
  }
  success(res, { task }, 'Task detail retrieved');
}

export async function getTaskPhotoHandler(req: Request, res: Response): Promise<void> {
  const filename = path.basename(req.params.filename);
  if (!filename || filename !== req.params.filename) {
    throw new AppError('Photo not found', 404);
  }
  const photoUrl = await getDriverTaskPhotoPath(
    getDriverId(req),
    req.params.taskId,
    filename
  );
  if (!photoUrl) {
    throw new AppError('Photo not found', 404);
  }
  res.sendFile(path.resolve(env.UPLOAD_DIR, photoUrl.replace(/^\/uploads\//, '')));
}

export async function transitionTaskHandler(req: Request, res: Response): Promise<void> {
  const payload = taskTransitionSchema.parse(req.body);
  const coords =
    payload.latitude !== undefined && payload.longitude !== undefined
      ? { latitude: payload.latitude, longitude: payload.longitude }
      : undefined;
  const task = await transitionDriverTask(
    getDriverId(req),
    req.params.taskId,
    payload.status,
    coords,
    payload.notes
  );
  success(res, { task }, 'Task status updated');
}

export async function completeTaskHandler(req: Request, res: Response): Promise<void> {
  const files = Array.isArray(req.files) ? req.files : [];
  const savedFiles: Array<{ path: string; url: string }> = [];

  try {
    if (files.length === 0) {
      throw new ComplaintValidationError('At least one completion photo is required');
    }

    for (const file of files) {
      validateImageFile(file);
      if (!hasSupportedImageSignature(file.buffer) || !(await isDecodableImage(file.buffer))) {
        throw new ComplaintValidationError('Uploaded photo content is not a supported image');
      }
    }

    const driverId = getDriverId(req);
    const beforePhotoUrls = await getComplaintPhotoUrlsForTask(driverId, req.params.taskId);
    const beforeBuffers: Buffer[] = [];
    for (const url of beforePhotoUrls) {
      const resolvedPath = path.resolve(env.UPLOAD_DIR, url.replace(/^\/uploads\//, ''));
      try {
        beforeBuffers.push(await fs.promises.readFile(resolvedPath));
      } catch {
        // Ignore if original photo is not present on local disk
      }
    }

    const visionCheck = await verifyCompletionAgainstComplaint(beforeBuffers, files);
    if (!visionCheck.approved) {
      throw new ComplaintValidationError(visionCheck.reason);
    }

    const payload = completeTaskSchema.parse(req.body);

    for (const file of files) {
      const ext = extensionByMimeType[file.mimetype] ?? '.jpg';
      const filename = `${crypto.randomUUID()}${ext}`;
      const filePath = path.join(uploadDirectory, filename);
      await fs.promises.writeFile(filePath, file.buffer, { flag: 'wx' });
      savedFiles.push({ path: filePath, url: `/uploads/complaints/${filename}` });
    }

    const task = await completeDriverTask(
      getDriverId(req),
      req.params.taskId,
      savedFiles.map((f) => f.url),
      { latitude: payload.latitude, longitude: payload.longitude },
      payload.notes
    );
    success(res, { task }, 'Collection submitted for verification');
  } catch (err) {
    await Promise.all(
      savedFiles.map((f) => fs.promises.unlink(f.path).catch(() => undefined))
    );
    throw err;
  }
}

export async function getHistoryHandler(req: Request, res: Response): Promise<void> {
  const queryParams = historyQuerySchema.parse(req.query);
  const result = await getDriverTaskHistory(
    getDriverId(req),
    queryParams.range,
    queryParams.page,
    queryParams.limit
  );
  res.status(200).json({
    success: true,
    message: 'Driver collection history retrieved',
    data: result.items,
    summary: {
      total: result.total,
      verifiedCount: result.verifiedCount,
    },
    pagination: {
      total: result.total,
      page: queryParams.page,
      limit: queryParams.limit,
      totalPages: Math.max(1, Math.ceil(result.total / queryParams.limit)),
      hasNextPage: queryParams.page * queryParams.limit < result.total,
      hasPrevPage: queryParams.page > 1,
    },
  });
}

export async function getProfileHandler(req: Request, res: Response): Promise<void> {
  const profile = await getDriverFullProfile(getDriverId(req));
  success(res, profile, 'Driver profile retrieved');
}
