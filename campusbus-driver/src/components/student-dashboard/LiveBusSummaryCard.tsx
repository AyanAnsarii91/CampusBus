import React from 'react';
import { Text, View } from 'react-native';

import { StatusPill, type PillTone } from '@/components/StatusPill';
import { formatBusTitle, formatRelativeAge } from '@/services/locationUtils';
import type {
  BusInfo,
  BusStop,
  EtaEntry,
  RouteInfo,
  ScheduledStop,
  ShiftType,
} from '@/types/driver';

import { styles } from './StudentDashboard.styles';
import { fmt12h, fmtClockTime, type LiveState, type StudentPalette } from './types';

interface LiveBusSummaryCardProps {
  bus: BusInfo;
  route: RouteInfo | null;
  live: LiveState | null;
  activeShift: ShiftType;
  selectedStopId: string;
  busPill: { label: string; tone: PillTone };
  hasBackendConfirmedTripEnd: boolean;
  isLiveActive: boolean;
  nextStopEta: EtaEntry | null;
  currentStopLabel: string;
  targetSchedTime: string | null;
  delaySummary: { label: string; tone: PillTone } | null;
  finalStop: BusStop | null;
  scheduledStops: ScheduledStop[];
  nowMs: number;
  palette: StudentPalette;
}

export function LiveBusSummaryCard({
  bus,
  route,
  live,
  activeShift,
  selectedStopId,
  busPill,
  hasBackendConfirmedTripEnd,
  isLiveActive,
  nextStopEta,
  currentStopLabel,
  targetSchedTime,
  delaySummary,
  finalStop,
  scheduledStops,
  nowMs,
  palette,
}: LiveBusSummaryCardProps) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}>
      <View style={styles.cardTopRow}>
        <View style={styles.flexOne}>
          <Text style={[styles.busTitle, { color: palette.text }]}>
            {formatBusTitle(bus.busNumber)}
          </Text>
          <Text
            style={[styles.routeSubtitle, { color: palette.muted }]}
            numberOfLines={1}>
            {route
              ? `${route.routeNumber ? `${route.routeNumber} · ` : ''}${route.name}`
              : 'No route assigned'}
          </Text>
        </View>
        <StatusPill
          label={busPill.label}
          tone={busPill.tone}
          pulse={busPill.tone === 'success'}
        />
      </View>

      <View style={styles.metricsRow}>
        <View
          style={[
            styles.metricBox,
            { backgroundColor: palette.cardAlt, borderColor: palette.border },
          ]}>
          <Text style={[styles.metricLabel, { color: palette.muted }]}>
            SPEED
          </Text>
          <Text style={[styles.metricValue, { color: palette.text }]}>
            {live?.isLive && live.speed != null
              ? `${Math.round(live.speed)} km/h`
              : '--'}
          </Text>
        </View>

        <View
          style={[
            styles.metricBox,
            { backgroundColor: palette.cardAlt, borderColor: palette.border },
          ]}>
          <Text style={[styles.metricLabel, { color: palette.muted }]}>
            {selectedStopId ? 'MY STOP ETA' : 'NEXT STOP ETA'}
          </Text>
          <Text style={[styles.metricValue, { color: palette.emerald }]}>
            {hasBackendConfirmedTripEnd
              ? 'Ended'
              : nextStopEta
                ? `~${nextStopEta.minutes}m`
                : '--'}
          </Text>
        </View>

        <View
          style={[
            styles.metricBox,
            { backgroundColor: palette.cardAlt, borderColor: palette.border },
          ]}>
          <Text style={[styles.metricLabel, { color: palette.muted }]}>
            UPDATED
          </Text>
          <Text style={[styles.metricValue, { color: palette.text }]}>
            {live?.timestamp
              ? formatRelativeAge(live.timestamp, nowMs)
              : '--'}
          </Text>
        </View>
      </View>

      <View style={[styles.detailList, { borderTopColor: palette.border }]}>
        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: palette.muted }]}>
            Active Shift
          </Text>
          <Text style={[styles.detailVal, { color: palette.text }]}>
            {activeShift === 'evening'
              ? 'Evening Drop (3:30 PM)'
              : 'Morning Pickup'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: palette.muted }]}>
            Current Stop
          </Text>
          <Text
            style={[styles.detailVal, { color: palette.text }]}
            numberOfLines={1}>
            {currentStopLabel}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: palette.muted }]}>
            Next Stop
          </Text>
          <Text
            style={[styles.detailVal, { color: palette.text }]}
            numberOfLines={1}>
            {isLiveActive ? live?.nextStop?.name || '--' : '--'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: palette.muted }]}>
            Sched. Arrival
          </Text>
          <Text style={[styles.detailVal, { color: palette.text }]}>
            {isLiveActive && targetSchedTime ? targetSchedTime : '--'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: palette.muted }]}>
            Predicted / ETA
          </Text>
          <Text style={[styles.detailVal, { color: palette.emerald }]}>
            {hasBackendConfirmedTripEnd
              ? live?.lastTrip?.endedAt
                ? `Ended: ${fmtClockTime(live.lastTrip.endedAt)}`
                : 'Trip Completed'
              : isLiveActive && nextStopEta
                ? `~${nextStopEta.minutes} min${nextStopEta.arrival ? ` (${fmtClockTime(nextStopEta.arrival)})` : ''}`
                : '--'}
          </Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: palette.muted }]}>
            Delay Status
          </Text>
          {delaySummary ? (
            <StatusPill label={delaySummary.label} tone={delaySummary.tone} />
          ) : (
            <Text style={[styles.detailVal, { color: palette.muted }]}>
              --
            </Text>
          )}
        </View>
      </View>

      {hasBackendConfirmedTripEnd ? (
        <Text style={[styles.stopBanner, { color: palette.emerald }]}>
          Trip Completed
          {live?.lastTrip?.endedAt
            ? ` · Ended at ${fmtClockTime(live.lastTrip.endedAt)}`
            : ''}
          {finalStop?.name ? ` · Final stop: ${finalStop.name}` : ''}
        </Text>
      ) : live?.status === 'offline' && scheduledStops[0] ? (
        <Text style={[styles.stopBanner, { color: palette.muted }]}>
          Next departure from {scheduledStops[0].place}:{' '}
          {fmt12h(scheduledStops[0].time)}
        </Text>
      ) : null}
    </View>
  );
}
