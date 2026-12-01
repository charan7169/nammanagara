import { Router } from 'express';
import { UserRole } from '../../types';
import { asyncHandler } from '../../middleware/errorHandler';
import { requireRole, verifyToken } from '../../middleware/auth';
import {
  complaintUpload,
  createComplaint,
  disputeComplaintHandler,
  getComplaint,
  getComplaintPhoto,
  getComplaintStatus,
  listComplaints,
  listNotificationsHandler,
  markNotificationReadHandler,
  verifyComplaintHandler,
} from './complaint.controller';

const router = Router();

router.use(verifyToken, requireRole(UserRole.CITIZEN));
router.get('/notifications', asyncHandler(listNotificationsHandler));
router.patch('/notifications/:notificationId/read', asyncHandler(markNotificationReadHandler));

router.post('/', complaintUpload.array('photos', 3), asyncHandler(createComplaint));
router.get('/', asyncHandler(listComplaints));
router.get('/:complaintId/photos/:filename', asyncHandler(getComplaintPhoto));
router.get('/:complaintId/status', asyncHandler(getComplaintStatus));
router.post('/:complaintId/verify', asyncHandler(verifyComplaintHandler));
router.post(
  '/:complaintId/dispute',
  complaintUpload.array('photos', 3),
  asyncHandler(disputeComplaintHandler)
);
router.get('/:complaintId', asyncHandler(getComplaint));

export default router;
