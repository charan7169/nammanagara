import http from 'http';
import dotenv from 'dotenv';

dotenv.config();

import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from './config/env';
import { closePool, query, testConnection } from './config/database';
import { setIO } from './config/socket';
import { globalErrorHandler, notFoundHandler } from './middleware/errorHandler';
import apiRoutes from './routes';
import { JwtPayload, UserRole } from './types';
import { logger } from './utils/logger';
import { error as errorResponse, success } from './utils/response';

const app: Application = express();
const httpServer = http.createServer(app);

// Trust first proxy when behind Nginx / load balancer for accurate rate-limit IPs
app.set('trust proxy', 1);

const corsOptions: cors.CorsOptions = {
  origin: env.corsOrigins.includes('*') ? true : env.corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Core security & HTTP middleware
app.use(helmet());
app.use(cors(corsOptions));
app.use(compression());
app.use(
  morgan(env.isProduction ? 'combined' : 'dev', {
    stream: {
      write: (message: string) => {
        logger.info(message.trim());
      },
    },
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req: Request) => req.path === '/health',
  handler: (_req: Request, res: Response) => {
    errorResponse(res, 'Too many requests, please try again later.', 429);
  },
});

const authLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req: Request, res: Response) => {
    errorResponse(
      res,
      'Too many authentication attempts, please try again later.',
      429
    );
  },
});

app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/google', authLimiter);
app.use('/api/v1/auth/citizen/login', authLimiter);
app.use('/api/v1/auth/citizen/register', authLimiter);
app.use('/api/v1', apiLimiter);

// Root health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  success(
    res,
    {
      service: 'namma-nagara-server',
      environment: env.NODE_ENV,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    'Server is running'
  );
});

// Mount API routes
app.use('/api/v1', apiRoutes);

// 404 & global error handling middleware
app.use(notFoundHandler);
app.use(globalErrorHandler);

// Setup Socket.IO on HTTP server
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: env.corsOrigins.includes('*') ? true : env.corsOrigins,
    credentials: true,
  },
});
setIO(io);

const VALID_ROLES = new Set<string>(Object.values(UserRole));

io.use((socket: Socket, next) => {
  const rawAuthHeader = socket.handshake.headers.authorization;
  const headerToken =
    typeof rawAuthHeader === 'string' && rawAuthHeader.startsWith('Bearer ')
      ? rawAuthHeader.slice(7).trim()
      : undefined;
  const authToken =
    typeof socket.handshake.auth?.token === 'string'
      ? socket.handshake.auth.token
      : headerToken;

  if (!authToken) {
    next(new Error('Authentication token is required'));
    return;
  }

  try {
    const decoded = jwt.verify(authToken, env.JWT_SECRET);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.userId !== 'string' ||
      typeof decoded.role !== 'string' ||
      !VALID_ROLES.has(decoded.role)
    ) {
      next(new Error('Invalid authentication token payload'));
      return;
    }

    socket.data.user = {
      userId: decoded.userId,
      role: decoded.role as UserRole,
      ...(typeof decoded.zonalOfficeId === 'string'
        ? { zonalOfficeId: decoded.zonalOfficeId }
        : {}),
    } satisfies JwtPayload;

    next();
  } catch {
    next(new Error('Invalid or expired authentication token'));
  }
});

io.on('connection', (socket: Socket) => {
  const user = socket.data.user as JwtPayload | undefined;

  if (user) {
    socket.join(`user:${user.userId}`);
    if (user.zonalOfficeId) {
      socket.join(`zone:${user.zonalOfficeId}`);
    }
    logger.info('Socket client connected', {
      socketId: socket.id,
      userId: user.userId,
      role: user.role,
    });
  }

  socket.on('join:complaint', (complaintId: string) => {
    if (typeof complaintId === 'string' && complaintId.trim()) {
      socket.join(`complaint:${complaintId.trim()}`);
    }
  });

  socket.on('leave:complaint', (complaintId: string) => {
    if (typeof complaintId === 'string' && complaintId.trim()) {
      socket.leave(`complaint:${complaintId.trim()}`);
    }
  });

  socket.on(
    'driver:location',
    async (payload: { lat: number; lng: number; heading?: number; speed?: number }) => {
      if (
        user?.role === UserRole.DRIVER &&
        user.zonalOfficeId &&
        typeof payload?.lat === 'number' &&
        typeof payload?.lng === 'number' &&
        payload.lat >= -90 &&
        payload.lat <= 90 &&
        payload.lng >= -180 &&
        payload.lng <= 180
      ) {
        try {
          const active = await query<{ collector_unit_id: string | null }>(
            'SELECT collector_unit_id FROM location_sessions WHERE driver_id = $1 AND is_active = true LIMIT 1',
            [user.userId]
          );
          if (!active.rows[0]) {
            return;
          }
          io.to(`zone:${user.zonalOfficeId}`).emit('driver:location:update', {
            driverId: user.userId,
            collectorUnitId: active.rows[0].collector_unit_id,
            ...payload,
            timestamp: new Date().toISOString(),
          });
        } catch {
          // Ignore transient socket telemetry errors
        }
      }
    }
  );

  socket.on('disconnect', (reason: string) => {
    logger.info('Socket client disconnected', {
      socketId: socket.id,
      userId: user?.userId,
      reason,
    });
  });
});

// Graceful shutdown handling
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    await new Promise<void>((resolve) => {
      io.close(() => {
        logger.info('Socket.IO server closed');
        resolve();
      });
    });

    if (httpServer.listening) {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      logger.info('HTTP server closed');
    }

    await closePool();
    clearTimeout(forceExitTimer);
    logger.info('Graceful shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error('Error during graceful shutdown', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise Rejection', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

process.on('uncaughtException', (err: Error) => {
  logger.error('Uncaught Exception', {
    error: err.message,
    stack: err.stack,
  });
  void shutdown('uncaughtException');
});

async function startServer(): Promise<void> {
  try {
    await testConnection();

    httpServer.listen(env.PORT, '0.0.0.0', () => {
      logger.info(
        `NAMMA NAGARA server listening on 0.0.0.0:${env.PORT} (${env.NODE_ENV})`
      );
    });
  } catch (err) {
    logger.error('Failed to start server', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }
}

void startServer();

export { app, httpServer };
