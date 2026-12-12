import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';

import type {
  BusInfo,
  BusTrackingSnapshot,
  DriverLocationPayload,
  DriverUser,
  RouteInfo,
  ShiftType,
  TripInfo,
} from '@/types/driver';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  serverUrl: string,
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const { method = 'GET', token, body, timeoutMs = 12000 } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const base = serverUrl.replace(/\/+$/, '');
  const url = `${base}/api${path}`;

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      const msg =
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : `Request failed (${res.status})`;
      throw new ApiError(msg, res.status);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Server request timed out. Check your connection.', 0);
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error',
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function loginUser(
  serverUrl: string,
  email: string,
  password: string
): Promise<{ token: string; user: DriverUser }> {
  return request(serverUrl, '/auth/login', {
    method: 'POST',
    body: { email: email.trim(), password },
  });
}

export async function registerStudent(
  serverUrl: string,
  payload: { name: string; email: string; password: string; studentId?: string }
): Promise<{ token: string; user: DriverUser }> {
  return request(serverUrl, '/auth/register', {
    method: 'POST',
    body: {
      name: payload.name.trim(),
      email: payload.email.trim(),
      password: payload.password,
      ...(payload.studentId?.trim() ? { studentId: payload.studentId.trim() } : {}),
    },
  });
}

export async function fetchMe(
  serverUrl: string,
  token: string
): Promise<{ user: DriverUser }> {
  return request(serverUrl, '/auth/me', { token });
}

export async function updateProfileApi(
  serverUrl: string,
  token: string,
  payload: {
    name?: string;
    email?: string;
    phone?: string;
    dob?: string;
    studentId?: string;
  }
): Promise<{ message: string; user: DriverUser }> {
  return request(serverUrl, '/auth/profile', {
    method: 'PUT',
    token,
    body: payload,
  });
}

export async function uploadProfilePhotoApi(
  serverUrl: string,
  token: string,
  photo:
    | File
    | { uri: string; name: string; type: string }
): Promise<{ message: string; photoUrl: string | null; user: DriverUser }> {
  const formData = new FormData();

  if (Platform.OS === 'web') {
    if (typeof File !== 'undefined' && photo instanceof File) {
      formData.append('photo', photo);
    } else if (typeof Blob !== 'undefined' && photo instanceof Blob) {
      formData.append('photo', photo, 'profile.jpg');
    } else {
      throw new ApiError('Invalid image file selected for upload.', 400);
    }
  } else {
    if (
      !photo ||
      typeof photo !== 'object' ||
      !('uri' in photo) ||
      typeof photo.uri !== 'string' ||
      !photo.uri.trim()
    ) {
      throw new ApiError('Invalid image URI. Please select a valid photo.', 400);
    }
    const uri = photo.uri.trim();
    const nativeFile = new FileSystem.File(uri);
    if (!nativeFile.exists) {
      throw new ApiError('Selected image file no longer exists. Please pick it again.', 400);
    }
    const mimeType =
      typeof photo.type === 'string' && photo.type.trim()
        ? photo.type.trim()
        : nativeFile.type || 'image/jpeg';
    const fileName =
      typeof photo.name === 'string' && photo.name.trim()
        ? photo.name.trim()
        : nativeFile.name || 'profile.jpg';

    // Expo SDK 58 WinterCG fetch requires a Blob or an object implementing .bytes()
    // (such as expo-file-system's File instance) rather than a plain { uri, name, type } object.
    const filePart = {
      name: fileName,
      type: mimeType,
      bytes: () => nativeFile.bytes(),
    };
    formData.append('photo', filePart as unknown as Blob);
  }

  const base = serverUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch(`${base}/api/auth/profile/photo`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: formData,
      signal: controller.signal,
    });

    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      const msg =
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : `Photo upload failed (${res.status})`;
      throw new ApiError(msg, res.status);
    }

    return data as {
      message: string;
      photoUrl: string | null;
      user: DriverUser;
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Photo upload timed out.', 0);
    }
    throw new ApiError(
      err instanceof Error ? err.message : 'Photo upload failed',
      0
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function deleteProfilePhotoApi(
  serverUrl: string,
  token: string
): Promise<{ message: string; user: DriverUser }> {
  return request(serverUrl, '/auth/profile/photo', {
    method: 'DELETE',
    token,
  });
}

export async function fetchBuses(
  serverUrl: string,
  token: string
): Promise<{ buses: BusInfo[] }> {
  return request(serverUrl, '/buses', { token });
}

export async function fetchBusLocation(
  serverUrl: string,
  token: string,
  busId: string
): Promise<BusTrackingSnapshot> {
  return request(serverUrl, `/buses/${encodeURIComponent(busId)}/location`, { token });
}

export async function fetchRoutes(
  serverUrl: string,
  token: string
): Promise<{ routes: RouteInfo[] }> {
  return request(serverUrl, '/routes', { token });
}

export async function fetchRoute(
  serverUrl: string,
  token: string,
  routeId: string
): Promise<{ route: RouteInfo }> {
  return request(serverUrl, `/routes/${encodeURIComponent(routeId)}`, { token });
}

export async function fetchActiveTrips(
  serverUrl: string,
  token: string
): Promise<{ trips: TripInfo[] }> {
  return request(serverUrl, '/trips/active', { token });
}

export async function startTripApi(
  serverUrl: string,
  token: string,
  busId: string,
  shift: ShiftType
): Promise<{ trip: TripInfo }> {
  return request(serverUrl, '/trips/start', {
    method: 'POST',
    token,
    body: { busId, shift },
  });
}

export async function stopTripApi(
  serverUrl: string,
  token: string,
  tripId: string
): Promise<{ trip: TripInfo }> {
  return request(serverUrl, '/trips/stop', {
    method: 'POST',
    token,
    body: { tripId },
  });
}

export async function recordLocationApi(
  serverUrl: string,
  token: string,
  tripId: string,
  payload: DriverLocationPayload
): Promise<{ ok: boolean; timestamp: string }> {
  return request(serverUrl, `/trips/${encodeURIComponent(tripId)}/location`, {
    method: 'POST',
    token,
    body: payload,
    timeoutMs: 8000,
  });
}

export async function recordLocationBatchApi(
  serverUrl: string,
  token: string,
  tripId: string,
  locations: DriverLocationPayload[]
): Promise<{ ok: boolean; processed: number; latestTimestamp?: string }> {
  return request(serverUrl, `/trips/${encodeURIComponent(tripId)}/location-batch`, {
    method: 'POST',
    token,
    body: { locations },
    timeoutMs: 15000,
  });
}
