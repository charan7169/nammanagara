import fs from 'fs';
import path from 'path';
import { Router, Request, Response } from 'express';
import authRoutes from './auth.routes';
import adminRoutes from '../modules/admin/admin.routes';
import citizenComplaintRoutes from '../modules/complaints/complaint.routes';
import citizenLeaderboardRoutes from '../modules/leaderboard/leaderboard.routes';
import driverRoutes from '../modules/driver/driver.routes';
import zonalRoutes from '../modules/zonal/zonal.routes';
import { error as errorResponse, success } from '../utils/response';

const router = Router();

function createNotImplementedRouter(prefix: string): Router {
  const placeholder = Router();
  placeholder.use((req: Request, res: Response) => {
    errorResponse(
      res,
      `Endpoint /api/v1${prefix}${req.path === '/' ? '' : req.path} is not implemented yet`,
      501
    );
  });
  return placeholder;
}

/**
 * Resolves a sub-router module when present on disk, falling back to a 501 router
 * so the application compiles and boots cleanly while feature modules are added.
 */
function loadSubRouter(moduleBaseName: string, prefix: string): Router {
  const tsFile = path.join(__dirname, `${moduleBaseName}.ts`);
  const jsFile = path.join(__dirname, `${moduleBaseName}.js`);

  if (fs.existsSync(tsFile) || fs.existsSync(jsFile)) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const loaded = require(`./${moduleBaseName}`) as
      | { default?: Router }
      | Router;
    const resolved =
      typeof loaded === 'function' ? loaded : loaded?.default;

    if (resolved) {
      return resolved;
    }
  }

  return createNotImplementedRouter(prefix);
}

router.get('/health', (_req: Request, res: Response) => {
  success(res, { status: 'ok', timestamp: new Date().toISOString() }, 'NAMMA NAGARA API is healthy');
});

// Mount sub-routers
router.use('/auth', authRoutes);
router.use('/citizen/complaints', citizenComplaintRoutes);
router.use('/citizen/leaderboard', citizenLeaderboardRoutes);
router.use('/driver', driverRoutes);
router.use('/admin', adminRoutes);
router.use('/zonal', zonalRoutes);
router.use('/drivers', loadSubRouter('drivers.routes', '/drivers'));
router.use('/vehicles', loadSubRouter('vehicles.routes', '/vehicles'));
router.use('/areas', loadSubRouter('areas.routes', '/areas'));
router.use('/complaints', loadSubRouter('complaints.routes', '/complaints'));
router.use('/tasks', loadSubRouter('tasks.routes', '/tasks'));
router.use('/notifications', loadSubRouter('notifications.routes', '/notifications'));

export default router;
