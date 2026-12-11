export type ShiftType = 'morning' | 'evening';

export interface DriverUser {
  id: string;
  _id?: string;
  name: string;
  email: string;
  phone?: string;
  dob?: string | null;
  role: 'student' | 'driver' | 'admin';
  studentId?: string;
  assignedStop?: string | null;
  assignedBusId?: string | null;
  profilePhoto?: string | null;
  photoUrl?: string | null;
}

export interface BusStop {
  _id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  sequence?: number;
}

export interface ScheduledStop {
  place: string;
  time: string;
  stopId?: BusStop | string | null;
}

export interface RouteInfo {
  _id: string;
  name: string;
  routeNumber?: string;
  direction?: string;
  effectiveFrom?: string;
  busRegistration?: string;
  driverName?: string;
  driverMobile?: string;
  stops?: BusStop[];
  eveningStops?: BusStop[];
  scheduledStops?: ScheduledStop[];
  eveningScheduledStops?: ScheduledStop[];
}

export interface BusLocation {
  latitude: number;
  longitude: number;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  timestamp: string;
}

export interface BusInfo {
  _id: string;
  busNumber: string;
  registrationNumber: string;
  routeId?: RouteInfo | string | null;
  driverId?: { _id: string; name?: string; email?: string } | string | null;
  status: 'offline' | 'active' | 'stopped' | 'delayed' | 'stale';
  currentLocation?: BusLocation;
  lastUpdated?: string;
}

export interface StopArrival {
  stopId: string;
  stopName: string;
  arrivedAt: string;
  delayMinutes?: number;
}

export interface EtaEntry {
  minutes: number;
  arrival?: string;
  distanceMeters?: number;
}

export interface DelayEntry {
  diffMinutes: number;
  status: 'late' | 'early' | 'on_time';
}

export interface TripInfo {
  _id: string;
  busId: string | { _id: string; busNumber?: string };
  driverId: string | { _id: string; name?: string };
  routeId: string | { _id: string; name?: string };
  shift: ShiftType;
  status: 'active' | 'ended';
  startedAt: string;
  endedAt?: string;
  stopArrivals?: StopArrival[];
}

export interface BusTrackingSnapshot {
  location: BusLocation | null;
  status: 'offline' | 'active' | 'stopped' | 'delayed' | 'stale';
  lastUpdated: string | null;
  activeTrip: Partial<TripInfo> | null;
  lastTrip: Partial<TripInfo> | null;
  etaByStop: Record<string, EtaEntry>;
  delaysByStop: Record<string, DelayEntry>;
  stopArrivals?: StopArrival[];
  currentStop?: BusStop | null;
  nearestStop?: BusStop | null;
  nextStop?: BusStop | null;
  nextStopIndex?: number | null;
  routeProgress?: number | null;
  stopLocationAvailable?: boolean;
  isLive: boolean;
  stale: boolean;
}

export interface DriverLocationPayload {
  busId: string;
  tripId: string;
  latitude: number;
  longitude: number;
  speed: number | null;
  heading: number | null;
  timestamp: string;
  accuracy: number | null;
}

export interface ActiveTripStorage {
  tripId: string;
  busId: string;
  busTitle?: string;
  shift: ShiftType;
  startedAt: string;
  token: string;
  serverUrl: string;
}

export type SocketConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';
