import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { BACKGROUND_LOCATION_TASK } from '@/constants/config';
import {
  ApiError,
  recordLocationApi,
  recordLocationBatchApi,
} from '@/services/api';
import {
  enqueueLocation,
  getQueueCount,
  getQueuedLocations,
  removeQueuedLocations,
} from '@/services/locationQueue';
import { normalizeLocationObject } from '@/services/locationUtils';
import {
  dismissDriverTripNotification,
  updateDriverTripNotification,
} from '@/services/notifications';
import {
  clearActiveTripContext,
  clearAuthSession,
  getActiveTripContext,
  getAuthToken,
} from '@/services/storage';
import type { DriverLocationPayload } from '@/types/driver';

export interface BackgroundSyncEvent {
  latestPayload?: DriverLocationPayload;
  acceptedTimestamp?: string;
  queueCount: number;
  error?: string;
  tripEndedOnServer?: boolean;
  authRevoked?: boolean;
}

type BackgroundSyncListener = (event: BackgroundSyncEvent) => void;
let listener: BackgroundSyncListener | null = null;

export function setBackgroundSyncListener(
  cb: BackgroundSyncListener | null
): void {
  listener = cb;
}

async function stopBackgroundUpdatesSafely(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(
      BACKGROUND_LOCATION_TASK
    );
    if (started) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {
    // Ignore cleanup errors
  }
}

if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      if (__DEV__) console.warn('[BackgroundLocation] Task error:', error.message);
      return;
    }

    const [ctx, token] = await Promise.all([
      getActiveTripContext(),
      getAuthToken(),
    ]);
    if (!ctx || !token) {
      await stopBackgroundUpdatesSafely();
      return;
    }

    const rawLocations =
      (data as { locations?: Location.LocationObject[] } | undefined)
        ?.locations ?? [];
    if (!rawLocations.length) return;

    const payloads = rawLocations
      .map((loc) => normalizeLocationObject(loc, ctx.busId, ctx.tripId))
      .filter((p): p is DriverLocationPayload => p !== null);

    if (!payloads.length) return;

    const latestPayload = payloads[payloads.length - 1];

    try {
      const queuedRows = await getQueuedLocations(ctx.tripId);
      if (queuedRows.length > 0 || payloads.length > 1) {
        const combined = [...queuedRows.map((r) => r.payload), ...payloads];
        const res = await recordLocationBatchApi(
          ctx.serverUrl,
          token,
          ctx.tripId,
          combined
        );
        if (queuedRows.length > 0) {
          await removeQueuedLocations(queuedRows.map((r) => r.id));
        }
        const queueCount = await getQueueCount(ctx.tripId);
        void updateDriverTripNotification({
          busTitle: ctx.busTitle || 'CampusBus',
          shift: ctx.shift,
          speed: latestPayload.speed,
          queueCount,
          timestamp: latestPayload.timestamp,
        });
        listener?.({
          latestPayload,
          acceptedTimestamp: res.latestTimestamp || latestPayload.timestamp,
          queueCount,
        });
      } else {
        const res = await recordLocationApi(
          ctx.serverUrl,
          token,
          ctx.tripId,
          payloads[0]
        );
        const queueCount = await getQueueCount(ctx.tripId);
        void updateDriverTripNotification({
          busTitle: ctx.busTitle || 'CampusBus',
          shift: ctx.shift,
          speed: latestPayload.speed,
          queueCount,
          timestamp: latestPayload.timestamp,
        });
        listener?.({
          latestPayload,
          acceptedTimestamp: res.timestamp || latestPayload.timestamp,
          queueCount,
        });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearAuthSession();
        await stopBackgroundUpdatesSafely();
        void dismissDriverTripNotification();
        listener?.({
          latestPayload,
          queueCount: 0,
          error: 'Session expired. Please sign in again.',
          tripEndedOnServer: true,
          authRevoked: true,
        });
        return;
      }
      if (
        err instanceof ApiError &&
        (err.status === 403 ||
          (err.status === 404 && !err.message.startsWith('Route not found')))
      ) {
        await clearActiveTripContext();
        await stopBackgroundUpdatesSafely();
        void dismissDriverTripNotification();
        listener?.({
          latestPayload,
          queueCount: 0,
          error: err.message,
          tripEndedOnServer: true,
        });
        return;
      }

      for (const p of payloads) {
        await enqueueLocation(p);
      }
      const queueCount = await getQueueCount(ctx.tripId);
      void updateDriverTripNotification({
        busTitle: ctx.busTitle || 'CampusBus',
        shift: ctx.shift,
        speed: latestPayload.speed,
        queueCount,
        timestamp: latestPayload.timestamp,
      });
      listener?.({
        latestPayload,
        queueCount,
        error:
          err instanceof Error
            ? err.message
            : 'Offline: GPS point queued locally',
      });
    }
  });
  } catch (err) {
    if (__DEV__) console.warn('[BackgroundLocation] Task registration failed:', err);
  }
}
