import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { api, isNetworkError } from '../api/client';
import { enqueueOfflineAction } from './offlineQueue';
import { getStoredToken } from './storage';

export const BACKGROUND_LOCATION_TASK = 'NAMMA_NAGARA_BACKGROUND_LOCATION';

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    return;
  }

  const token = await getStoredToken();
  if (!token) {
    return;
  }

  const locationData = data as { locations?: Location.LocationObject[] } | undefined;
  const latest = locationData?.locations?.[locationData.locations.length - 1];
  if (!latest) {
    return;
  }

  const payload: Record<string, unknown> = {
    latitude: latest.coords.latitude,
    longitude: latest.coords.longitude,
    ...(typeof latest.coords.accuracy === 'number' && latest.coords.accuracy >= 0
      ? { accuracy: latest.coords.accuracy }
      : {}),
    ...(typeof latest.coords.speed === 'number' && latest.coords.speed >= 0
      ? { speed: latest.coords.speed }
      : {}),
    ...(typeof latest.coords.heading === 'number' &&
    latest.coords.heading >= 0 &&
    latest.coords.heading <= 360
      ? { heading: latest.coords.heading }
      : {}),
  };

  try {
    await api.post('/driver/location', payload);
  } catch (err) {
    if (isNetworkError(err)) {
      await enqueueOfflineAction('location', 'latest_location', payload);
    }
  }
});

export async function requestLocationPermissions(): Promise<{
  foreground: boolean;
  background: boolean;
}> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    return { foreground: false, background: false };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  return {
    foreground: true,
    background: bg.status === 'granted',
  };
}

export async function startBackgroundLocationTracking(
  highAccuracy = true
): Promise<boolean> {
  const perms = await requestLocationPermissions();
  if (!perms.foreground) {
    return false;
  }

  const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
    BACKGROUND_LOCATION_TASK
  );
  if (alreadyRunning) {
    return true;
  }

  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: highAccuracy
      ? Location.Accuracy.High
      : Location.Accuracy.Balanced,
    timeInterval: 20000,
    distanceInterval: 15,
    deferredUpdatesInterval: 20000,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Namma Nagara — On Duty',
      notificationBody: 'Live GPS tracking is active for waste collection tasks.',
      notificationColor: '#14532D',
    },
  });

  return true;
}

export async function stopBackgroundLocationTracking(): Promise<void> {
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(
      BACKGROUND_LOCATION_TASK
    );
    if (started) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {
    // Ignore if task was not registered on current platform
  }
}

export async function isBackgroundTrackingActive(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  } catch {
    return false;
  }
}

export async function getCurrentGpsCoordinates(
  highAccuracy = true
): Promise<{
  latitude: number;
  longitude: number;
  accuracy?: number;
} | null> {
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') {
      return null;
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: highAccuracy
        ? Location.Accuracy.High
        : Location.Accuracy.Balanced,
    });

    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      ...(typeof pos.coords.accuracy === 'number' && pos.coords.accuracy >= 0
        ? { accuracy: pos.coords.accuracy }
        : {}),
    };
  } catch {
    return null;
  }
}
