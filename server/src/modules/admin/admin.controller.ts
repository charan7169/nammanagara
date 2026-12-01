import path from 'path';
import { Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { paginated, success } from '../../utils/response';
import {
  adminComplaintInterventionSchema,
  adminComplaintQuerySchema,
  auditLogQuerySchema,
  createOfficeUserSchema,
  createSuperAdminSchema,
  createZonalOfficeSchema,
  updateOfficeUserRoleSchema,
  updateUserStatusSchema,
  updateZonalOfficeSchema,
  userListQuerySchema,
} from './admin.validation';
import {
  createOfficeStaffAccount,
  createSuperAdminAccount,
  createZonalOffice,
  deletePlatformUser,
  getAdminComplaintDetail,
  getAdminComplaintPhotoPath,
  getAdminDashboardData,
  getPlatformUserDetail,
  getZonalOfficeDetail,
  interveneComplaint,
  listAllCollectorUnits,
  listAllPlatformComplaints,
  listAllVehicles,
  listAuditLogs,
  listPlatformUsers,
  listZonalOffices,
  setPlatformUserStatus,
  updateOfficeStaffRole,
  updateZonalOffice,
} from './admin.service';

function getAdminId(req: Request): string {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }
  return req.user.userId;
}

export async function getDashboardHandler(_req: Request, res: Response): Promise<void> {
  const data = await getAdminDashboardData();
  success(res, data, 'Super Admin dashboard retrieved');
}

export async function listZonesHandler(_req: Request, res: Response): Promise<void> {
  const zones = await listZonalOffices();
  success(res, { zones }, 'Zonal offices retrieved');
}

export async function getZoneDetailHandler(req: Request, res: Response): Promise<void> {
  const zone = await getZonalOfficeDetail(req.params.zoneId);
  if (!zone) {
    throw new AppError('Zonal Office not found', 404);
  }
  success(res, zone, 'Zonal office detail retrieved');
}

export async function createZoneHandler(req: Request, res: Response): Promise<void> {
  const payload = createZonalOfficeSchema.parse(req.body);
  const zone = await createZonalOffice(getAdminId(req), payload, req.ip);
  success(res, zone, 'Zonal office created successfully', 201);
}

export async function updateZoneHandler(req: Request, res: Response): Promise<void> {
  const payload = updateZonalOfficeSchema.parse(req.body);
  const zone = await updateZonalOffice(getAdminId(req), req.params.zoneId, payload, req.ip);
  success(res, zone, 'Zonal office updated successfully');
}

export async function listUsersHandler(req: Request, res: Response): Promise<void> {
  const filters = userListQuerySchema.parse(req.query);
  const result = await listPlatformUsers(filters);
  paginated(res, result.users, result.total, filters.page, filters.limit, 'Platform users retrieved');
}

export async function getUserDetailHandler(req: Request, res: Response): Promise<void> {
  const user = await getPlatformUserDetail(req.params.role, req.params.userId);
  if (!user) {
    throw new AppError('User account not found', 404);
  }
  success(res, { user }, 'User detail retrieved');
}

export async function updateUserStatusHandler(req: Request, res: Response): Promise<void> {
  const payload = updateUserStatusSchema.parse(req.body);
  const user = await setPlatformUserStatus(
    getAdminId(req),
    req.params.role,
    req.params.userId,
    payload.isActive,
    payload.reason,
    req.ip
  );
  success(res, { user }, `User account ${payload.isActive ? 'activated' : 'deactivated'}`);
}

export async function deleteUserHandler(req: Request, res: Response): Promise<void> {
  const reason =
    typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Removed by Super Admin';
  const user = await deletePlatformUser(
    getAdminId(req),
    req.params.role,
    req.params.userId,
    reason,
    req.ip
  );
  success(res, { user }, 'User account removed');
}

export async function createSuperAdminHandler(req: Request, res: Response): Promise<void> {
  const payload = createSuperAdminSchema.parse(req.body);
  const user = await createSuperAdminAccount(getAdminId(req), payload, req.ip);
  success(res, { user }, 'Super Admin account created', 201);
}

export async function createOfficeStaffHandler(req: Request, res: Response): Promise<void> {
  const payload = createOfficeUserSchema.parse(req.body);
  const user = await createOfficeStaffAccount(getAdminId(req), payload, req.ip);
  success(res, { user }, 'Office staff account created', 201);
}

export async function updateOfficeStaffRoleHandler(req: Request, res: Response): Promise<void> {
  const payload = updateOfficeUserRoleSchema.parse(req.body);
  const user = await updateOfficeStaffRole(
    getAdminId(req),
    req.params.userId,
    payload.role,
    payload.reason,
    req.ip
  );
  success(res, { user }, 'Office staff role updated');
}

export async function listComplaintsHandler(req: Request, res: Response): Promise<void> {
  const filters = adminComplaintQuerySchema.parse(req.query);
  const result = await listAllPlatformComplaints(filters);
  paginated(
    res,
    result.complaints,
    result.total,
    filters.page,
    filters.limit,
    'Platform complaints retrieved'
  );
}

export async function getComplaintDetailHandler(req: Request, res: Response): Promise<void> {
  const complaint = await getAdminComplaintDetail(req.params.complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  success(res, { complaint }, 'Complaint detail retrieved');
}

export async function getComplaintPhotoHandler(req: Request, res: Response): Promise<void> {
  const filename = path.basename(req.params.filename);
  if (!filename || filename !== req.params.filename) {
    throw new AppError('Photo not found', 404);
  }
  const photoUrl = await getAdminComplaintPhotoPath(req.params.complaintId, filename);
  if (!photoUrl) {
    throw new AppError('Photo not found', 404);
  }
  res.sendFile(path.resolve(env.UPLOAD_DIR, photoUrl.replace(/^\/uploads\//, '')));
}

export async function interveneComplaintHandler(req: Request, res: Response): Promise<void> {
  const payload = adminComplaintInterventionSchema.parse(req.body);
  const complaint = await interveneComplaint(
    getAdminId(req),
    req.params.complaintId,
    payload.action,
    payload.reason,
    req.ip
  );
  success(res, { complaint }, 'Administrative intervention recorded');
}

export async function listCollectorsHandler(_req: Request, res: Response): Promise<void> {
  const collectors = await listAllCollectorUnits();
  success(res, { collectors }, 'Collector Units retrieved');
}

export async function listVehiclesHandler(_req: Request, res: Response): Promise<void> {
  const vehicles = await listAllVehicles();
  success(res, { vehicles }, 'Vehicles retrieved');
}

export async function listAuditLogsHandler(req: Request, res: Response): Promise<void> {
  const filters = auditLogQuerySchema.parse(req.query);
  const result = await listAuditLogs(filters);
  paginated(res, result.logs, result.total, filters.page, filters.limit, 'Audit logs retrieved');
}
