import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { DEFAULT_API_BASE_URL } from '../config/env';
import type {
  AppSettings,
  AuthUser,
  CollectorNotification,
  DriverDashboardData,
  QueuedAction,
} from '../types';

const TOKEN_KEY = 'nn_collector_jwt';
const USER_KEY = 'nn_collector_user';
const API_URL_KEY = 'nn_collector_api_url';
const SETTINGS_KEY = 'nn_collector_settings';
const NOTIFICATIONS_KEY = 'nn_collector_notifications';
const QUEUE_KEY = 'nn_collector_offline_queue';
const DASHBOARD_CACHE_KEY = 'nn_collector_dashboard_cache';

export const DEFAULT_SETTINGS: AppSettings = {
  highAccuracyGps: true,
  notificationsEnabled: true,
  soundAlertsEnabled: true,
  language: 'en',
  serverBaseUrl: DEFAULT_API_BASE_URL,
};

export async function getStoredToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setStoredToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getStoredUser(): Promise<AuthUser | null> {
  try {
    const raw = await SecureStore.getItemAsync(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export async function setStoredUser(user: AuthUser): Promise<void> {
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function clearAuthStorage(): Promise<void> {
  await Promise.allSettled([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

export async function getApiBaseUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(API_URL_KEY);
    return saved?.trim() || DEFAULT_API_BASE_URL;
  } catch {
    return DEFAULT_API_BASE_URL;
  }
}

export async function setApiBaseUrl(url: string): Promise<void> {
  const cleaned = url.trim().replace(/\/+$/, '');
  await AsyncStorage.setItem(API_URL_KEY, cleaned);
}

export async function getAppSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  if (settings.serverBaseUrl) {
    await setApiBaseUrl(settings.serverBaseUrl);
  }
}

export async function getNotifications(): Promise<CollectorNotification[]> {
  try {
    const raw = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
    return raw ? (JSON.parse(raw) as CollectorNotification[]) : [];
  } catch {
    return [];
  }
}

export async function saveNotifications(items: CollectorNotification[]): Promise<void> {
  await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(items.slice(0, 100)));
}

export async function getOfflineQueue(): Promise<QueuedAction[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedAction[]) : [];
  } catch {
    return [];
  }
}

export async function saveOfflineQueue(queue: QueuedAction[]): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export async function getCachedDashboard(): Promise<DriverDashboardData | null> {
  try {
    const raw = await AsyncStorage.getItem(DASHBOARD_CACHE_KEY);
    return raw ? (JSON.parse(raw) as DriverDashboardData) : null;
  } catch {
    return null;
  }
}

export async function setCachedDashboard(data: DriverDashboardData): Promise<void> {
  try {
    await AsyncStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore cache write failures
  }
}
