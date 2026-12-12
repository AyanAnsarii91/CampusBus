import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';

import { MAX_QUEUE_SIZE } from '@/constants/config';
import type { DriverLocationPayload } from '@/types/driver';

const QUEUE_STORAGE_KEY = 'campusbus_driver_location_queue';
const QUEUE_FILE_NAME = 'campusbus_location_queue.json';
const MAX_QUEUE_AGE_MS = 24 * 60 * 60 * 1000;

export interface QueuedLocationRow {
  id: number;
  payload: DriverLocationPayload;
}

let nextId = 1;
let memoryQueue: QueuedLocationRow[] = [];
let hydrated = false;
let opChain: Promise<void> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const result = opChain.then(fn, fn);
  opChain = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

function getNativeQueueFile(): FileSystem.File {
  return new FileSystem.File(FileSystem.Paths.document, QUEUE_FILE_NAME);
}

async function hydrateFromStorage(): Promise<void> {
  if (hydrated) return;
  hydrated = true;

  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      }
    } else {
      const file = getNativeQueueFile();
      if (file.exists) {
        raw = await file.text();
      }
    }

    if (raw) {
      const parsed = JSON.parse(raw) as QueuedLocationRow[];
      if (Array.isArray(parsed)) {
        const cutoff = Date.now() - MAX_QUEUE_AGE_MS;
        memoryQueue = parsed.filter((item) => {
          const ts = new Date(item?.payload?.timestamp || 0).getTime();
          return Number.isFinite(ts) && ts >= cutoff;
        });
        const maxExistingId = memoryQueue.reduce(
          (max, item) => (item.id > max ? item.id : max),
          0
        );
        nextId = maxExistingId + 1;
      }
    }
  } catch {
    memoryQueue = [];
  }
}

async function persistQueue(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(memoryQueue));
      }
      return;
    }

    const file = getNativeQueueFile();
    if (memoryQueue.length === 0) {
      if (file.exists) {
        file.delete();
      }
    } else {
      file.write(JSON.stringify(memoryQueue));
    }
  } catch {
    // Non-fatal: in-memory queue remains intact for the active session
  }
}

export async function enqueueLocation(
  payload: DriverLocationPayload
): Promise<void> {
  return withLock(async () => {
    await hydrateFromStorage();
    const isDuplicate = memoryQueue.some(
      (r) =>
        r.payload.tripId === payload.tripId &&
        r.payload.timestamp === payload.timestamp
    );
    if (isDuplicate) return;

    memoryQueue.push({ id: nextId++, payload });
    if (memoryQueue.length > MAX_QUEUE_SIZE) {
      memoryQueue.splice(0, memoryQueue.length - MAX_QUEUE_SIZE);
    }
    await persistQueue();
  });
}

export async function getQueuedLocations(
  tripId?: string
): Promise<QueuedLocationRow[]> {
  return withLock(async () => {
    await hydrateFromStorage();
    return tripId
      ? memoryQueue.filter((r) => r.payload.tripId === tripId)
      : [...memoryQueue];
  });
}

export async function removeQueuedLocations(ids: number[]): Promise<void> {
  if (!ids.length) return;
  return withLock(async () => {
    await hydrateFromStorage();
    const idSet = new Set(ids);
    memoryQueue = memoryQueue.filter((r) => !idSet.has(r.id));
    await persistQueue();
  });
}

export async function clearQueuedLocations(tripId?: string): Promise<void> {
  return withLock(async () => {
    await hydrateFromStorage();
    memoryQueue = tripId
      ? memoryQueue.filter((r) => r.payload.tripId !== tripId)
      : [];
    await persistQueue();
  });
}

export async function getQueueCount(tripId?: string): Promise<number> {
  return withLock(async () => {
    await hydrateFromStorage();
    if (!tripId) return memoryQueue.length;
    return memoryQueue.filter((r) => r.payload.tripId === tripId).length;
  });
}
