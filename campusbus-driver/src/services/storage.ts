import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  ALLOWED_PRODUCTION_HOSTS,
  DEFAULT_SERVER_URL,
} from '@/constants/config';
import type { ActiveTripStorage, DriverUser } from '@/types/driver';

const KEYS = {
  TOKEN: 'campusbus_driver_token',
  USER: 'campusbus_driver_user',
  SERVER_URL: 'campusbus_driver_server_url',
  ACTIVE_TRIP: 'campusbus_driver_active_trip',
  STUDENT_PREFS: 'campusbus_student_prefs',
} as const;

const SECURE_STORE_TIMEOUT_MS = 3500;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function setItem(key: string, value: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
    return true;
  }
  try {
    await withTimeout(
      SecureStore.setItemAsync(key, value),
      SECURE_STORE_TIMEOUT_MS,
      `SecureStore.setItemAsync(${key})`
    );
    return true;
  } catch (err) {
    if (__DEV__) console.warn('[Storage] setItem failed:', key, err);
    return false;
  }
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
    return null;
  }
  try {
    return await withTimeout(
      SecureStore.getItemAsync(key),
      SECURE_STORE_TIMEOUT_MS,
      `SecureStore.getItemAsync(${key})`
    );
  } catch (err) {
    if (__DEV__) console.warn('[Storage] getItem failed:', key, err);
    return null;
  }
}

async function deleteItem(key: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
    return true;
  }
  try {
    await withTimeout(
      SecureStore.deleteItemAsync(key),
      SECURE_STORE_TIMEOUT_MS,
      `SecureStore.deleteItemAsync(${key})`
    );
    return true;
  } catch (err) {
    if (__DEV__) console.warn('[Storage] deleteItem failed:', key, err);
    return false;
  }
}

export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '').replace(/\/api$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;

  try {
    const parsed = new URL(trimmed);
    const isProduction = typeof __DEV__ !== 'undefined' ? !__DEV__ : true;
    if (isProduction) {
      if (parsed.protocol !== 'https:') return DEFAULT_SERVER_URL;
      const allowed = ALLOWED_PRODUCTION_HOSTS.some(
        (host) => parsed.hostname.toLowerCase() === host
      );
      if (!allowed) return DEFAULT_SERVER_URL;
    } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_SERVER_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SERVER_URL;
  }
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

export async function clearAuthSession(): Promise<boolean> {
  const results = await Promise.all([
    deleteItem(KEYS.TOKEN),
    deleteItem(KEYS.USER),
    deleteItem(KEYS.ACTIVE_TRIP),
  ]);
  const allCleared = results.every(Boolean);
  if (!allCleared && __DEV__) {
    console.warn('[Storage] One or more auth session keys failed to clear.');
  }
  return allCleared;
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
