import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';

import { MAX_QUEUE_SIZE } from '@/constants/config';
import type { DriverLocationPayload } from '@/types/driver';

const QUEUE_STORAGE_KEY = 'campusbus_driver_location_queue';
const QUEUE_FILE_NAME = 'campusbus_location_queue.json';

export interface QueuedLocationRow {
  id: number;
  payload: DriverLocationPayload;
}

let nextId = 1;
let memoryQueue: QueuedLocationRow[] = [];
let hydrated = false;

function getNativeQueueFile(): FileSystem.File {
  return new FileSystem.File(FileSystem.Paths.document, QUEUE_FILE_NAME);
}

async function hydrateFromStorage(): Promise<void> {
  if (hydrated && Platform.OS === 'web') return;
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
        memoryQueue = parsed;
        const maxExistingId = parsed.reduce(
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
  await hydrateFromStorage();
  memoryQueue.push({ id: nextId++, payload });
  if (memoryQueue.length > MAX_QUEUE_SIZE) {
    memoryQueue.splice(0, memoryQueue.length - MAX_QUEUE_SIZE);
  }
  await persistQueue();
}

export async function getQueuedLocations(
  tripId?: string
): Promise<QueuedLocationRow[]> {
  await hydrateFromStorage();
  return tripId
    ? memoryQueue.filter((r) => r.payload.tripId === tripId)
    : [...memoryQueue];
}

export async function removeQueuedLocations(ids: number[]): Promise<void> {
  if (!ids.length) return;
  await hydrateFromStorage();
  const idSet = new Set(ids);
  memoryQueue = memoryQueue.filter((r) => !idSet.has(r.id));
  await persistQueue();
}

export async function clearQueuedLocations(tripId?: string): Promise<void> {
  await hydrateFromStorage();
  memoryQueue = tripId
    ? memoryQueue.filter((r) => r.payload.tripId !== tripId)
    : [];
  await persistQueue();
}

export async function getQueueCount(tripId?: string): Promise<number> {
  await hydrateFromStorage();
  if (!tripId) return memoryQueue.length;
  return memoryQueue.filter((r) => r.payload.tripId === tripId).length;
}
