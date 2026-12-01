import { Router } from 'express';
import { requireZonalOffice, verifyToken } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import {
  adjudicateDisputeHandler,
  assignComplaintAreaHandler,
  createAreaHandler,
  createUnitHandler,
  deleteUnitHandler,
  getAnalyticsHandler,
  getComplaintDetailHandler,
  getComplaintPhotoHandler,
  getOverviewHandler,
  getSettingsHandler,
  getUnitDetailHandler,
  listAreasHandler,
  listAvailableResourcesHandler,
  listComplaintsHandler,
  listDisputesHandler,
  listTasksHandler,
  listUnitsHandler,
  removeDriverHandler,
  replaceUnitDriverHandler,
  replaceUnitVehicleHandler,
  toggleAreaStatusHandler,
  updateAreaHandler,
  updateUnitAreasHandler,
  updateUnitHandler,
} from './zonal.controller';

const router = Router();

router.use(verifyToken, requireZonalOffice);

// Overview
router.get('/overview', asyncHandler(getOverviewHandler));

// Complaints & Geographical Exception Triage
router.get('/complaints', asyncHandler(listComplaintsHandler));
router.get('/complaints/:complaintId', asyncHandler(getComplaintDetailHandler));
router.get('/complaints/:complaintId/photos/:filename', asyncHandler(getComplaintPhotoHandler));
router.post('/complaints/:complaintId/assign-area', asyncHandler(assignComplaintAreaHandler));

// Collection Areas
router.get('/areas', asyncHandler(listAreasHandler));
router.post('/areas', asyncHandler(createAreaHandler));
router.put('/areas/:areaId', asyncHandler(updateAreaHandler));
router.patch('/areas/:areaId/status', asyncHandler(toggleAreaStatusHandler));

// Collector Units (Unified Driver + Vehicle Management)
router.get('/units', asyncHandler(listUnitsHandler));
router.get('/units/resources/available', asyncHandler(listAvailableResourcesHandler));
router.post('/units', asyncHandler(createUnitHandler));
router.get('/units/:unitId', asyncHandler(getUnitDetailHandler));
router.patch('/units/:unitId', asyncHandler(updateUnitHandler));
router.post('/units/:unitId/replace-driver', asyncHandler(replaceUnitDriverHandler));
router.post('/units/:unitId/replace-vehicle', asyncHandler(replaceUnitVehicleHandler));
router.put('/units/:unitId/areas', asyncHandler(updateUnitAreasHandler));
router.delete('/units/:unitId', asyncHandler(deleteUnitHandler));
router.delete('/drivers/:driverId', asyncHandler(removeDriverHandler));

// Task Monitoring
router.get('/tasks', asyncHandler(listTasksHandler));

// Verification & Disputes
router.get('/disputes', asyncHandler(listDisputesHandler));
router.post('/disputes/:complaintId/adjudicate', asyncHandler(adjudicateDisputeHandler));

// Analytics & Settings
router.get('/analytics', asyncHandler(getAnalyticsHandler));
router.get('/settings', asyncHandler(getSettingsHandler));

export default router;
