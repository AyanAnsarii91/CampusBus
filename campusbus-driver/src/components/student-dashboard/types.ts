import type {
  BusStop,
  DelayEntry,
  EtaEntry,
  ShiftType,
  StopArrival,
} from '@/types/driver';

export interface LastTripInfo {
  _id?: string;
  status?: string;
  shift?: ShiftType;
  endedAt?: string;
  stopArrivals?: StopArrival[];
}

export interface LiveState {
  latitude: number | null;
  longitude: number | null;
  speed: number | null;
  heading: number | null;
  timestamp: string | null;
  status: string;
  shift: ShiftType | null;
  activeTripId: string | null;
  lastTrip: LastTripInfo | null;
  tripEnded: boolean;
  etaByStop: Record<string, EtaEntry>;
  delaysByStop: Record<string, DelayEntry>;
  stopArrivals: StopArrival[];
  currentStop: BusStop | null;
  nextStop: BusStop | null;
  isStopped: boolean;
  isLive: boolean;
  stale: boolean;
}

export interface StudentPalette {
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  emerald: string;
}

export function getStudentPalette(isDark: boolean): StudentPalette {
  return isDark
    ? {
        bg: '#090D16',
        card: '#111827',
        cardAlt: '#0B1220',
        border: '#1F2937',
        text: '#F9FAFB',
        muted: '#9CA3AF',
        accent: '#2563EB',
        emerald: '#10B981',
      }
    : {
        bg: '#F3F6FA',
        card: '#FFFFFF',
        cardAlt: '#F8FAFC',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        accent: '#2563EB',
        emerald: '#059669',
      };
}

export function extractId(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && '_id' in val) {
    return String((val as { _id: unknown })._id);
  }
  return '';
}

export function fmt12h(timeStr?: string | null): string {
  if (!timeStr) return '';
  const match = String(timeStr)
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?:\s*([aApP][mM]))?$/);
  if (!match) return timeStr;
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = match[3];
  if (ampm) return `${h}:${m} ${ampm.toUpperCase()}`;
  const suffix = h >= 12 ? 'PM' : 'AM';
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${suffix}`;
}

export function fmtClockTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}
