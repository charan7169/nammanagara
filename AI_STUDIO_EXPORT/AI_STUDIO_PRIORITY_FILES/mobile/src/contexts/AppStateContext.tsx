import NetInfo from '@react-native-community/netinfo';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { flushOfflineQueue } from '../services/offlineQueue';
import {
  connectCollectorSocket,
  disconnectCollectorSocket,
  requestNotificationPermission,
  showLocalNotification,
} from '../services/socketService';
import {
  DEFAULT_SETTINGS,
  getAppSettings,
  getNotifications,
  getOfflineQueue,
  saveAppSettings,
  saveNotifications,
} from '../services/storage';
import type { AppSettings, CollectorNotification } from '../types';
import { useAuth } from './AuthContext';

interface AppStateContextValue {
  isOnline: boolean;
  isSocketConnected: boolean;
  pendingSyncCount: number;
  isSyncing: boolean;
  notifications: CollectorNotification[];
  unreadCount: number;
  settings: AppSettings;
  lastTaskEventAt: number;
  syncNow: () => Promise<void>;
  refreshQueueCount: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearNotifications: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, token } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [notifications, setNotifications] = useState<CollectorNotification[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [lastTaskEventAt, setLastTaskEventAt] = useState(0);

  const refreshQueueCount = useCallback(async () => {
    const queue = await getOfflineQueue();
    setPendingSyncCount(queue.length);
  }, []);

  const syncNow = useCallback(async () => {
    if (!token) return;
    setIsSyncing(true);
    try {
      const result = await flushOfflineQueue();
      setPendingSyncCount(result.remaining);
      if (result.processed > 0) {
        setLastTaskEventAt(Date.now());
      }
    } finally {
      setIsSyncing(false);
    }
  }, [token]);

  useEffect(() => {
    void Promise.all([
      getAppSettings().then(setSettings),
      getNotifications().then(setNotifications),
      refreshQueueCount(),
    ]);
  }, [refreshQueueCount]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
      if (online && token) {
        void syncNow();
      }
    });
    return () => unsubscribe();
  }, [token, syncNow]);

  const appendNotification = useCallback(
    async (item: Omit<CollectorNotification, 'id' | 'receivedAt' | 'read'>) => {
      const entry: CollectorNotification = {
        ...item,
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        receivedAt: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => {
        const updated = [entry, ...prev].slice(0, 100);
        void saveNotifications(updated);
        return updated;
      });
    },
    []
  );

  useEffect(() => {
    if (!user || !token) {
      disconnectCollectorSocket();
      setIsSocketConnected(false);
      return;
    }

    void requestNotificationPermission();

    void connectCollectorSocket({
      onConnectionChange: (connected) => setIsSocketConnected(connected),
      onTaskAssigned: (event) => {
        setLastTaskEventAt(Date.now());
        const title = 'New Collection Task Assigned';
        const body = `Complaint ${event.complaintNumber} has been assigned to your unit.`;
        void appendNotification({
          type: 'task_assigned',
          title,
          body,
          taskId: event.taskId,
          complaintNumber: event.complaintNumber,
        });
        if (settings.notificationsEnabled) {
          void showLocalNotification(title, body);
        }
      },
      onComplaintVerified: (event) => {
        setLastTaskEventAt(Date.now());
        const title =
          event.status === 'resolved'
            ? 'Collection Verified by Citizen'
            : 'Collection Disputed';
        const body = `Complaint ${event.complaintNumber} status: ${event.status.replace('_', ' ')}.`;
        void appendNotification({
          type: 'complaint_verified',
          title,
          body,
          complaintNumber: event.complaintNumber,
        });
        if (settings.notificationsEnabled) {
          void showLocalNotification(title, body);
        }
      },
    });

    return () => {
      disconnectCollectorSocket();
    };
  }, [user, token, settings.notificationsEnabled, appendNotification]);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, read: true }));
      void saveNotifications(updated);
      return updated;
    });
  }, []);

  const clearNotifications = useCallback(async () => {
    setNotifications([]);
    await saveNotifications([]);
  }, []);

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      void saveAppSettings(next);
      return next;
    });
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      isOnline,
      isSocketConnected,
      pendingSyncCount,
      isSyncing,
      notifications,
      unreadCount,
      settings,
      lastTaskEventAt,
      syncNow,
      refreshQueueCount,
      markAllNotificationsRead,
      clearNotifications,
      updateSettings,
    }),
    [
      isOnline,
      isSocketConnected,
      pendingSyncCount,
      isSyncing,
      notifications,
      unreadCount,
      settings,
      lastTaskEventAt,
      syncNow,
      refreshQueueCount,
      markAllNotificationsRead,
      clearNotifications,
      updateSettings,
    ]
  );

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
