import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { DEFAULT_SERVER_URL } from '@/constants/config';
import type { ActiveTripStorage, DriverUser } from '@/types/driver';

const KEYS = {
  TOKEN: 'campusbus_driver_token',
  USER: 'campusbus_driver_user',
  SERVER_URL: 'campusbus_driver_server_url',
  ACTIVE_TRIP: 'campusbus_driver_active_trip',
  STUDENT_PREFS: 'campusbus_student_prefs',
} as const;

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  return trimmed.replace(/\/api$/, '');
}

export async function saveAuthSession(
  token: string,
  user: DriverUser
): Promise<void> {
  await Promise.all([
    setItem(KEYS.TOKEN, token),
    setItem(KEYS.USER, JSON.stringify(user)),
  ]);
}

export async function getAuthToken(): Promise<string | null> {
  const raw = await getItem(KEYS.TOKEN);
  if (!raw) return null;
  return raw.startsWith('Bearer ') ? raw.slice(7).trim() : raw.trim();
}

export async function getStoredUser(): Promise<DriverUser | null> {
  const raw = await getItem(KEYS.USER);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DriverUser;
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  await Promise.all([
    deleteItem(KEYS.TOKEN),
    deleteItem(KEYS.USER),
    deleteItem(KEYS.ACTIVE_TRIP),
  ]);
}

export async function getServerUrl(): Promise<string> {
  const stored = await getItem(KEYS.SERVER_URL);
  if (stored) return normalizeServerUrl(stored);
  const envUrl =
    process.env.EXPO_PUBLIC_API_URL || process.env.EXPO_PUBLIC_SOCKET_URL;
  if (envUrl) return normalizeServerUrl(envUrl);
  return DEFAULT_SERVER_URL;
}

export async function saveServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url);
  await setItem(KEYS.SERVER_URL, normalized);
  return normalized;
}

export async function saveActiveTripContext(
  ctx: ActiveTripStorage
): Promise<void> {
  await setItem(KEYS.ACTIVE_TRIP, JSON.stringify(ctx));
}

export async function getActiveTripContext(): Promise<ActiveTripStorage | null> {
  const raw = await getItem(KEYS.ACTIVE_TRIP);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ActiveTripStorage;
  } catch {
    return null;
  }
}

export async function clearActiveTripContext(): Promise<void> {
  await deleteItem(KEYS.ACTIVE_TRIP);
}

export interface StudentPrefs {
  busId?: string;
  stopId?: string;
  alertsEnabled?: boolean;
}

export async function getStudentPrefs(): Promise<StudentPrefs> {
  const raw = await getItem(KEYS.STUDENT_PREFS);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as StudentPrefs;
  } catch {
    return {};
  }
}

export async function saveStudentPrefs(prefs: StudentPrefs): Promise<void> {
  await setItem(KEYS.STUDENT_PREFS, JSON.stringify(prefs));
}
