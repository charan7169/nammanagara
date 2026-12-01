import path from 'path';
import { Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { paginated, success } from '../../utils/response';
import {
  adjudicateDisputeSchema,
  assignComplaintAreaSchema,
  collectionAreaPayloadSchema,
  complaintListQuerySchema,
  createCollectorUnitSchema,
  replaceDriverSchema,
  replaceVehicleSchema,
  updateCollectorUnitSchema,
  updateUnitAreasSchema,
} from './zonal.validation';
import {
  assignComplaintToArea,
  getZonalComplaintDetail,
  getZonalComplaintPhotoPath,
  getZonalOverview,
  listZonalComplaints,
} from './zonal.overview.service';
import {
  createCollectionArea,
  listCollectionAreas,
  toggleCollectionAreaStatus,
  updateCollectionArea,
} from './zonal.areas.service';
import {
  createCollectorUnit,
  deactivateCollectorUnit,
  getCollectorUnitDetail,
  listAvailableUnitResources,
  listCollectorUnits,
  removeDriverFromZone,
  replaceUnitDriver,
  replaceUnitVehicle,
  updateCollectorUnit,
  updateUnitAreas,
} from './zonal.units.service';
import {
  adjudicateDispute,
  getZonalAnalytics,
  getZonalSettings,
  listZonalDisputes,
  listZonalTasks,
} from './zonal.disputes.service';

function getZonalContext(req: Request): { zonalOfficeId: string; officerId: string; ip?: string } {
  if (!req.user || !req.user.zonalOfficeId) {
    throw new AppError('Zonal office authorization required', 403);
  }
  return {
    zonalOfficeId: req.user.zonalOfficeId,
    officerId: req.user.userId,
    ip: req.ip,
  };
}

export async function getOverviewHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const overview = await getZonalOverview(zonalOfficeId);
  success(res, { overview }, 'Zonal overview retrieved successfully');
}

export async function listComplaintsHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const filters = complaintListQuerySchema.parse(req.query);
  const result = await listZonalComplaints(zonalOfficeId, filters);
  paginated(
    res,
    result.complaints,
    result.total,
    filters.page,
    filters.limit,
    'Zonal complaints retrieved successfully'
  );
}

export async function getComplaintDetailHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const complaint = await getZonalComplaintDetail(zonalOfficeId, req.params.complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found in your zonal office', 404);
  }
  success(res, { complaint }, 'Complaint detail retrieved successfully');
}

export async function getComplaintPhotoHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const filename = path.basename(req.params.filename);
  if (!filename || filename !== req.params.filename) {
    throw new AppError('Photo not found', 404);
  }
  const photoUrl = await getZonalComplaintPhotoPath(zonalOfficeId, req.params.complaintId, filename);
  if (!photoUrl) {
    throw new AppError('Photo not found', 404);
  }
  res.sendFile(path.resolve(env.UPLOAD_DIR, photoUrl.replace(/^\/uploads\//, '')));
}

export async function assignComplaintAreaHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const { collectionAreaId } = assignComplaintAreaSchema.parse(req.body);
  const complaint = await assignComplaintToArea(
    zonalOfficeId,
    officerId,
    req.params.complaintId,
    collectionAreaId,
    ip
  );
  success(res, { complaint }, 'Complaint allocated to collection area');
}

export async function listAreasHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const areas = await listCollectionAreas(zonalOfficeId);
  success(res, { areas }, 'Collection areas retrieved successfully');
}

export async function createAreaHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = collectionAreaPayloadSchema.parse(req.body);
  const area = await createCollectionArea(zonalOfficeId, officerId, payload, ip);
  success(res, { area }, 'Collection area created successfully', 201);
}

export async function updateAreaHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = collectionAreaPayloadSchema.parse(req.body);
  const area = await updateCollectionArea(zonalOfficeId, officerId, req.params.areaId, payload, ip);
  success(res, { area }, 'Collection area updated successfully');
}

export async function toggleAreaStatusHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const isActive = Boolean(req.body?.isActive);
  const area = await toggleCollectionAreaStatus(
    zonalOfficeId,
    officerId,
    req.params.areaId,
    isActive,
    ip
  );
  success(res, { area }, 'Collection area status updated');
}

export async function listUnitsHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const units = await listCollectorUnits(zonalOfficeId);
  success(res, { units }, 'Collector Units retrieved successfully');
}

export async function listAvailableResourcesHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const resources = await listAvailableUnitResources(zonalOfficeId);
  success(res, resources, 'Available unit resources retrieved');
}

export async function getUnitDetailHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const unit = await getCollectorUnitDetail(zonalOfficeId, req.params.unitId);
  if (!unit) {
    throw new AppError('Collector Unit not found', 404);
  }
  success(res, { unit }, 'Collector Unit details retrieved');
}

export async function createUnitHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = createCollectorUnitSchema.parse(req.body);
  const unit = await createCollectorUnit(zonalOfficeId, officerId, payload, ip);
  success(res, { unit }, 'Collector Unit created successfully', 201);
}

export async function updateUnitHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = updateCollectorUnitSchema.parse(req.body);
  const unit = await updateCollectorUnit(zonalOfficeId, officerId, req.params.unitId, payload, ip);
  success(res, { unit }, 'Collector Unit updated successfully');
}

export async function replaceUnitDriverHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = replaceDriverSchema.parse(req.body);
  const unit = await replaceUnitDriver(zonalOfficeId, officerId, req.params.unitId, payload, ip);
  success(res, { unit }, 'Collector Unit driver replaced');
}

export async function replaceUnitVehicleHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = replaceVehicleSchema.parse(req.body);
  const unit = await replaceUnitVehicle(zonalOfficeId, officerId, req.params.unitId, payload, ip);
  success(res, { unit }, 'Collector Unit vehicle replaced');
}

export async function updateUnitAreasHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = updateUnitAreasSchema.parse(req.body);
  const unit = await updateUnitAreas(
    zonalOfficeId,
    officerId,
    req.params.unitId,
    payload.areaIds,
    payload.primaryAreaId,
    ip
  );
  success(res, { unit }, 'Collector Unit areas updated');
}

export async function listDisputesHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const disputes = await listZonalDisputes(zonalOfficeId);
  success(res, { disputes }, 'Disputes retrieved successfully');
}

export async function adjudicateDisputeHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const payload = adjudicateDisputeSchema.parse(req.body);
  const result = await adjudicateDispute(
    zonalOfficeId,
    officerId,
    req.params.complaintId,
    payload.decision,
    payload.officerNotes,
    ip
  );
  success(res, result, 'Dispute decision recorded');
}

export async function listTasksHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const tasks = await listZonalTasks(zonalOfficeId);
  success(res, { tasks }, 'Zonal tasks retrieved successfully');
}

export async function getAnalyticsHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const analytics = await getZonalAnalytics(zonalOfficeId);
  success(res, { analytics }, 'Zonal analytics retrieved successfully');
}

export async function getSettingsHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId } = getZonalContext(req);
  const settings = await getZonalSettings(zonalOfficeId);
  success(res, settings, 'Zonal settings retrieved successfully');
}

export async function removeDriverHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const result = await removeDriverFromZone(
    zonalOfficeId,
    officerId,
    req.params.driverId,
    reason,
    ip
  );
  success(res, result, 'Driver removed from zonal office');
}

export async function deleteUnitHandler(req: Request, res: Response): Promise<void> {
  const { zonalOfficeId, officerId, ip } = getZonalContext(req);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
  const result = await deactivateCollectorUnit(
    zonalOfficeId,
    officerId,
    req.params.unitId,
    reason,
    ip
  );
  success(res, result, 'Collector Unit deactivated');
}
