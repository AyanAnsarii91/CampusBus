export const DEFAULT_SERVER_URL = 'https://campusbus-backend-wc17.onrender.com';
export const ALLOWED_PRODUCTION_HOSTS = [
  'campusbus-backend-wc17.onrender.com',
  'campusbus-1czm.onrender.com',
] as const;

export const BACKGROUND_LOCATION_TASK = 'CAMPUSBUS_BACKGROUND_LOCATION_TASK';

export const GPS_TIME_INTERVAL_MS = 4000;
export const GPS_DISTANCE_INTERVAL_M = 5;
export const STALE_FIX_THRESHOLD_MS = 45000;
export const SERVER_STALE_THRESHOLD_MS = 120000;
export const MAX_VALID_ACCURACY_M = 1000;
export const MAX_VALID_SPEED_KMH = 200;
export const MAX_QUEUE_SIZE = 500;
