import { Router } from 'express';
import { requireRole, verifyToken } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { UserRole } from '../../types';
import {
  createOfficeStaffHandler,
  createSuperAdminHandler,
  createZoneHandler,
  deleteUserHandler,
  getComplaintDetailHandler,
  getComplaintPhotoHandler,
  getDashboardHandler,
  getUserDetailHandler,
  getZoneDetailHandler,
  interveneComplaintHandler,
  listAuditLogsHandler,
  listCollectorsHandler,
  listComplaintsHandler,
  listUsersHandler,
  listVehiclesHandler,
  listZonesHandler,
  updateOfficeStaffRoleHandler,
  updateUserStatusHandler,
  updateZoneHandler,
} from './admin.controller';
import {
  finalizeLeaderboardAdminHandler,
  listRewardClaimsAdminHandler,
  markRewardClaimPaidAdminHandler,
} from '../leaderboard/leaderboard.controller';

const router = Router();

router.use(verifyToken, requireRole(UserRole.SUPER_ADMIN));

router.get('/dashboard', asyncHandler(getDashboardHandler));

// Zonal Office Management
router.get('/zones', asyncHandler(listZonesHandler));
router.post('/zones', asyncHandler(createZoneHandler));
router.get('/zones/:zoneId', asyncHandler(getZoneDetailHandler));
router.patch('/zones/:zoneId', asyncHandler(updateZoneHandler));

// User Management
router.get('/users', asyncHandler(listUsersHandler));
router.post('/users/super-admins', asyncHandler(createSuperAdminHandler));
router.post('/users/office-staff', asyncHandler(createOfficeStaffHandler));
router.patch('/users/office-staff/:userId/role', asyncHandler(updateOfficeStaffRoleHandler));
router.get('/users/:role/:userId', asyncHandler(getUserDetailHandler));
router.patch('/users/:role/:userId/status', asyncHandler(updateUserStatusHandler));
router.delete('/users/:role/:userId', asyncHandler(deleteUserHandler));

// Platform-wide Complaint Monitoring
router.get('/complaints', asyncHandler(listComplaintsHandler));
router.get('/complaints/:complaintId', asyncHandler(getComplaintDetailHandler));
router.get('/complaints/:complaintId/photos/:filename', asyncHandler(getComplaintPhotoHandler));
router.post('/complaints/:complaintId/intervene', asyncHandler(interveneComplaintHandler));

// Collector Unit & Vehicle Oversight
router.get('/collectors', asyncHandler(listCollectorsHandler));
router.get('/vehicles', asyncHandler(listVehiclesHandler));

// Immutable Audit Logs (read-only)
router.get('/audit-logs', asyncHandler(listAuditLogsHandler));

// Monthly Citizen Leaderboard & Cash Prize Claims
router.get('/leaderboard/claims', asyncHandler(listRewardClaimsAdminHandler));
router.post('/leaderboard/finalize', asyncHandler(finalizeLeaderboardAdminHandler));
router.patch('/leaderboard/claims/:claimId/paid', asyncHandler(markRewardClaimPaidAdminHandler));

export default router;
