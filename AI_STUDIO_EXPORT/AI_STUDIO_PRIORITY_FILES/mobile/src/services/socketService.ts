import * as Notifications from 'expo-notifications';
import { io, type Socket } from 'socket.io-client';
import { deriveSocketUrl } from '../config/env';
import { getApiBaseUrl, getStoredToken } from './storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface TaskAssignedEvent {
  taskId: string;
  complaintId: string;
  complaintNumber: string;
  collectorUnitId: string;
}

export interface ComplaintVerifiedEvent {
  complaintId: string;
  complaintNumber: string;
  status: string;
}

interface SocketCallbacks {
  onTaskAssigned?: (event: TaskAssignedEvent) => void;
  onComplaintVerified?: (event: ComplaintVerifiedEvent) => void;
  onConnectionChange?: (connected: boolean) => void;
}

let socketInstance: Socket | null = null;

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function showLocalNotification(
  title: string,
  body: string
): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: null,
    });
  } catch {
    // Ignore notification failures in unsupported environments
  }
}

export async function connectCollectorSocket(
  callbacks: SocketCallbacks
): Promise<void> {
  disconnectCollectorSocket();

  const [token, apiBaseUrl] = await Promise.all([
    getStoredToken(),
    getApiBaseUrl(),
  ]);
  if (!token) return;

  const socketUrl = deriveSocketUrl(apiBaseUrl);
  const socket = io(socketUrl, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 2000,
    reconnectionAttempts: Infinity,
  });

  socket.on('connect', () => {
    callbacks.onConnectionChange?.(true);
  });

  socket.on('disconnect', () => {
    callbacks.onConnectionChange?.(false);
  });

  socket.on('task:assigned', (payload: TaskAssignedEvent) => {
    callbacks.onTaskAssigned?.(payload);
  });

  socket.on('complaint:verified', (payload: ComplaintVerifiedEvent) => {
    callbacks.onComplaintVerified?.(payload);
  });

  socketInstance = socket;
}

export function emitSocketLocation(payload: {
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
}): void {
  if (socketInstance?.connected) {
    socketInstance.emit('driver:location', payload);
  }
}

export function disconnectCollectorSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
}
