import { Router } from 'express';
import { requireRole, verifyToken } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { UserRole } from '../../types';
import { complaintUpload } from '../complaints/complaint.controller';
import {
  completeTaskHandler,
  endDutyHandler,
  getDashboardHandler,
  getHistoryHandler,
  getProfileHandler,
  getTaskDetailHandler,
  getTaskPhotoHandler,
  startDutyHandler,
  transitionTaskHandler,
  updateLocationHandler,
} from './driver.controller';

const router = Router();

router.use(verifyToken, requireRole(UserRole.DRIVER));

router.get('/dashboard', asyncHandler(getDashboardHandler));
router.post('/duty/start', asyncHandler(startDutyHandler));
router.post('/duty/end', asyncHandler(endDutyHandler));
router.post('/location', asyncHandler(updateLocationHandler));

router.get('/tasks/:taskId', asyncHandler(getTaskDetailHandler));
router.get('/tasks/:taskId/photos/:filename', asyncHandler(getTaskPhotoHandler));
router.patch('/tasks/:taskId/status', asyncHandler(transitionTaskHandler));
router.post(
  '/tasks/:taskId/complete',
  complaintUpload.array('photos', 3),
  asyncHandler(completeTaskHandler)
);

router.get('/history', asyncHandler(getHistoryHandler));
router.get('/profile', asyncHandler(getProfileHandler));

export default router;
