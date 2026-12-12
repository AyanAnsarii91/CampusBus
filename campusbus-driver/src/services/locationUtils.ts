import type { LocationObject } from 'expo-location';

import {
  MAX_VALID_ACCURACY_M,
  MAX_VALID_SPEED_KMH,
} from '@/constants/config';
import type { DriverLocationPayload } from '@/types/driver';

const MAX_FUTURE_SKEW_MS = 2 * 60 * 1000;

export function normalizeLocationObject(
  location: LocationObject,
  busId: string,
  tripId: string
): DriverLocationPayload | null {
  // Reject mocked / spoofed GPS fixes reported by the OS
  if (location.mocked === true) {
    return null;
  }

  const { latitude, longitude, speed, heading, accuracy } = location.coords;

  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  if (accuracy != null && Number.isFinite(accuracy) && accuracy > MAX_VALID_ACCURACY_M) {
    return null;
  }

  let speedKmh: number | null = null;
  if (speed != null && Number.isFinite(speed) && speed >= 0) {
    const computedKmh = Math.round(speed * 3.6 * 10) / 10;
    // Reject impossible speed spikes rather than silently clamping them
    if (computedKmh > MAX_VALID_SPEED_KMH) {
      return null;
    }
    speedKmh = computedKmh;
  }

  const normalizedHeading =
    heading != null && Number.isFinite(heading) && heading >= 0
      ? Math.round(heading)
      : null;

  const normalizedAccuracy =
    accuracy != null && Number.isFinite(accuracy) && accuracy >= 0
      ? Math.round(accuracy)
      : null;

  const tsMs = location.timestamp ? Number(location.timestamp) : Date.now();
  if (!Number.isFinite(tsMs) || tsMs > Date.now() + MAX_FUTURE_SKEW_MS) {
    return null;
  }
  const timestamp = new Date(tsMs).toISOString();

  return {
    busId,
    tripId,
    latitude,
    longitude,
    speed: speedKmh,
    heading: normalizedHeading,
    timestamp,
    accuracy: normalizedAccuracy,
  };
}

export function formatRelativeAge(isoOrMs: string | number | null, nowMs: number): string {
  if (!isoOrMs) return 'Never';
  const timeMs = typeof isoOrMs === 'number' ? isoOrMs : new Date(isoOrMs).getTime();
  if (!Number.isFinite(timeMs)) return 'Never';
  const diffSec = Math.max(0, Math.floor((nowMs - timeMs) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

export function formatBusTitle(busNumber?: string | null): string {
  const raw = String(busNumber || '').trim();
  if (!raw) return 'Bus';
  if (/^bus\b/i.test(raw)) return raw;
  return `Bus ${raw}`;
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '--';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function findRouteProgress(
  stops: { latitude?: number; longitude?: number }[],
  location: { latitude: number | null; longitude: number | null } | null
): number | null {
  if (
    !location ||
    location.latitude == null ||
    location.longitude == null ||
    !Number.isFinite(location.latitude) ||
    !Number.isFinite(location.longitude) ||
    stops.length < 2
  ) {
    return null;
  }
  if (
    stops.some(
      (s) => !Number.isFinite(s.latitude) || !Number.isFinite(s.longitude)
    )
  ) {
    return null;
  }

  const latitudeScale = Math.cos((location.latitude * Math.PI) / 180);
  const point = {
    x: location.longitude * latitudeScale,
    y: location.latitude,
  };
  let closest = { distance: Infinity, position: 0 };

  for (let i = 0; i < stops.length - 1; i++) {
    const start = {
      x: stops[i].longitude! * latitudeScale,
      y: stops[i].latitude!,
    };
    const end = {
      x: stops[i + 1].longitude! * latitudeScale,
      y: stops[i + 1].latitude!,
    };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lenSq = dx * dx + dy * dy;
    const fraction = lenSq
      ? Math.max(
          0,
          Math.min(
            1,
            ((point.x - start.x) * dx + (point.y - start.y) * dy) / lenSq
          )
        )
      : 0;
    const dist =
      (point.x - (start.x + fraction * dx)) ** 2 +
      (point.y - (start.y + fraction * dy)) ** 2;
    if (dist < closest.distance) {
      closest = { distance: dist, position: i + fraction };
    }
  }

  return closest.position;
}

export interface ComputedDelay {
  text: string;
  type: 'late' | 'early' | 'on_time' | 'arrived';
  diffMinutes: number;
}

export function calculateStopDelay(
  scheduledTime?: string | null,
  etaArrival?: string | null,
  actualArrivalAt?: string | null
): ComputedDelay | null {
  const parseSched = (refDate: Date): Date | null => {
    if (!scheduledTime) return null;
    const match = String(scheduledTime)
      .trim()
      .match(/^(\d{1,2}):(\d{2})(?:\s*([aApP][mM]))?$/);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    if (match[3]?.toUpperCase() === 'PM' && h < 12) h += 12;
    if (match[3]?.toUpperCase() === 'AM' && h === 12) h = 0;
    const d = new Date(refDate);
    d.setHours(h, m, 0, 0);
    return d;
  };

  if (actualArrivalAt) {
    const arrDate = new Date(actualArrivalAt);
    if (Number.isNaN(arrDate.getTime())) return null;
    const sched = parseSched(arrDate);
    if (sched) {
      const diff = Math.round((arrDate.getTime() - sched.getTime()) / 60000);
      if (diff > 2) return { text: `${diff} min late`, type: 'late', diffMinutes: diff };
      if (diff < -2) return { text: `${Math.abs(diff)} min early`, type: 'early', diffMinutes: diff };
      return { text: 'On time', type: 'on_time', diffMinutes: 0 };
    }
    return { text: 'Arrived', type: 'arrived', diffMinutes: 0 };
  }

  if (etaArrival && scheduledTime) {
    const predDate = new Date(etaArrival);
    if (Number.isNaN(predDate.getTime())) return null;
    const sched = parseSched(predDate);
    if (sched) {
      const diff = Math.round((predDate.getTime() - sched.getTime()) / 60000);
      if (diff > 2) return { text: `${diff} min late`, type: 'late', diffMinutes: diff };
      if (diff < -2) return { text: `${Math.abs(diff)} min early`, type: 'early', diffMinutes: diff };
      return { text: 'On time', type: 'on_time', diffMinutes: 0 };
    }
  }

  return null;
}
