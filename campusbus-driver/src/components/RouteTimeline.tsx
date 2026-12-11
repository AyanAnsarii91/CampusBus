import { SymbolView } from 'expo-symbols';
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { calculateStopDelay } from '@/services/locationUtils';
import type {
  BusStop,
  DelayEntry,
  EtaEntry,
  ScheduledStop,
  StopArrival,
} from '@/types/driver';

import { NODE_CENTER_Y, ROW_HEIGHT, styles } from './RouteTimeline.styles';

function extractId(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && '_id' in val) {
    return String((val as { _id: unknown })._id);
  }
  return '';
}

function fmt12h(timeStr?: string | null): string {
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

function fmtClockTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function resolveDelayBadge(
  delayEntry: DelayEntry | undefined,
  arrival: StopArrival | undefined,
  scheduledTime: string | undefined,
  etaArrival: string | undefined
): { text: string; color: string; bg: string } | null {
  if (arrival) {
    const computed = calculateStopDelay(scheduledTime, null, arrival.arrivedAt);
    const diff = computed?.diffMinutes ?? arrival.delayMinutes ?? 0;
    if (diff > 2) {
      return {
        text: `${diff} min late`,
        color: '#B45309',
        bg: 'rgba(245, 158, 11, 0.15)',
      };
    }
    if (diff < -2) {
      return {
        text: `${Math.abs(diff)} min early`,
        color: '#0369A1',
        bg: 'rgba(14, 165, 233, 0.15)',
      };
    }
    return {
      text: 'On time',
      color: '#047857',
      bg: 'rgba(16, 185, 129, 0.15)',
    };
  }

  if (delayEntry) {
    if (delayEntry.status === 'late' || delayEntry.diffMinutes > 2) {
      return {
        text: `${delayEntry.diffMinutes} min late`,
        color: '#B45309',
        bg: 'rgba(245, 158, 11, 0.15)',
      };
    }
    if (delayEntry.status === 'early' || delayEntry.diffMinutes < -2) {
      return {
        text: `${Math.abs(delayEntry.diffMinutes)} min early`,
        color: '#0369A1',
        bg: 'rgba(14, 165, 233, 0.15)',
      };
    }
    return {
      text: 'On time',
      color: '#047857',
      bg: 'rgba(16, 185, 129, 0.15)',
    };
  }

  const computed = calculateStopDelay(scheduledTime, etaArrival, null);
  if (!computed) return null;
  if (computed.type === 'late') {
    return {
      text: computed.text,
      color: '#B45309',
      bg: 'rgba(245, 158, 11, 0.15)',
    };
  }
  if (computed.type === 'early') {
    return {
      text: computed.text,
      color: '#0369A1',
      bg: 'rgba(14, 165, 233, 0.15)',
    };
  }
  return {
    text: computed.text,
    color: '#047857',
    bg: 'rgba(16, 185, 129, 0.15)',
  };
}

interface RouteTimelineProps {
  stops: BusStop[];
  scheduledStops: ScheduledStop[];
  selectedStopId: string;
  onSelectStop: (stopId: string) => void;
  etaByStop: Record<string, EtaEntry>;
  delaysByStop: Record<string, DelayEntry>;
  stopArrivals: StopArrival[];
  currentStopId?: string | null;
  nextStopId?: string | null;
  routeProgress: number | null;
  isLive: boolean;
  palette: {
    card: string;
    cardAlt: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
    emerald: string;
  };
}

export function RouteTimeline({
  stops,
  scheduledStops,
  selectedStopId,
  onSelectStop,
  etaByStop,
  delaysByStop,
  stopArrivals,
  currentStopId,
  nextStopId,
  routeProgress,
  isLive,
  palette,
}: RouteTimelineProps) {
  const clampedProgress =
    routeProgress != null && stops.length > 0
      ? Math.max(0, Math.min(stops.length - 1, routeProgress))
      : null;

  const currentStopIdx = currentStopId
    ? stops.findIndex((s) => String(s._id) === String(currentStopId))
    : -1;
  const reportedNextIdx = nextStopId
    ? stops.findIndex((s) => String(s._id) === String(nextStopId))
    : -1;
  const nextStopIndex = !isLive
    ? -1
    : reportedNextIdx >= 0
      ? reportedNextIdx
      : currentStopIdx >= 0
        ? Math.min(stops.length - 1, currentStopIdx + 1)
        : clampedProgress != null
          ? Math.min(stops.length - 1, Math.ceil(clampedProgress))
          : -1;

  const targetBusY =
    clampedProgress != null
      ? clampedProgress * ROW_HEIGHT + NODE_CENTER_Y
      : NODE_CENTER_Y;

  const busY = useSharedValue(targetBusY);
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.6);

  useEffect(() => {
    busY.value = withTiming(targetBusY, {
      duration: 900,
      easing: Easing.out(Easing.cubic),
    });
  }, [targetBusY, busY]);

  useEffect(() => {
    if (isLive && clampedProgress != null) {
      pulseScale.value = withRepeat(
        withSequence(
          withTiming(1.6, { duration: 1000 }),
          withTiming(1, { duration: 1000 })
        ),
        -1,
        false
      );
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0, { duration: 1000 }),
          withTiming(0.55, { duration: 1000 })
        ),
        -1,
        false
      );
    } else {
      pulseScale.value = 1;
      pulseOpacity.value = 0;
    }
  }, [isLive, clampedProgress, pulseScale, pulseOpacity]);

  const busMarkerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: busY.value - 15 }],
  }));

  const completedTrackStyle = useAnimatedStyle(() => ({
    height: Math.max(0, busY.value - NODE_CENTER_Y),
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  if (stops.length === 0) {
    return (
      <Text style={{ fontSize: 13, color: palette.muted }}>
        No geocoded stops configured for this shift.
      </Text>
    );
  }

  const totalTrackHeight = Math.max(0, (stops.length - 1) * ROW_HEIGHT);

  return (
    <View style={styles.timelineContainer}>
      {/* Background vertical track */}
      {stops.length > 1 ? (
        <View
          style={[
            styles.trackBase,
            {
              top: NODE_CENTER_Y,
              height: totalTrackHeight,
              backgroundColor: palette.border,
            },
          ]}
        />
      ) : null}

      {/* Passed / Completed vertical track */}
      {isLive && clampedProgress != null && stops.length > 1 ? (
        <Animated.View
          style={[
            styles.trackCompleted,
            { top: NODE_CENTER_Y, backgroundColor: palette.emerald },
            completedTrackStyle,
          ]}
        />
      ) : null}

      {/* Stop Rows */}
      {stops.map((stop, idx) => {
        const arrival = stopArrivals.find(
          (a) =>
            String(a.stopId) === String(stop._id) ||
            (a.stopName &&
              a.stopName.trim().toLowerCase() === stop.name?.trim().toLowerCase())
        );
        const isNext = isLive && idx === nextStopIndex;
        const isPassed =
          Boolean(arrival) ||
          (isLive && nextStopIndex >= 0 && idx < nextStopIndex) ||
          (isLive &&
            clampedProgress != null &&
            idx < Math.floor(clampedProgress));
        const isCurrent = currentStopId === stop._id;
        const isMine = selectedStopId === stop._id;
        const eta = isLive ? etaByStop[stop._id] : undefined;
        const delay = delaysByStop[stop._id];

        const sched = scheduledStops.find((s) => {
          const sid = extractId(s.stopId);
          return (
            (sid && sid === String(stop._id)) ||
            s.place?.trim().toLowerCase() === stop.name?.trim().toLowerCase()
          );
        });
        const schedTime = sched?.time;
        const delayBadge =
          isLive || arrival
            ? resolveDelayBadge(delay, arrival, schedTime, eta?.arrival)
            : null;

        const statusSubtitle = arrival?.arrivedAt
          ? `Arrived at ${fmtClockTime(arrival.arrivedAt)}`
          : isPassed
            ? 'Passed'
            : isNext
              ? 'Approaching next'
              : `Stop ${idx + 1}`;

        return (
          <Pressable
            key={stop._id || `${stop.name}-${idx}`}
            onPress={() => onSelectStop(stop._id)}
            style={({ pressed }) => [
              styles.stopRow,
              {
                height: ROW_HEIGHT,
                transform: [{ scale: pressed ? 0.985 : 1 }],
              },
            ]}>
            {/* Timeline Node */}
            <View style={styles.nodeCol}>
              <View
                style={[
                  styles.nodeDot,
                  {
                    backgroundColor: isPassed
                      ? palette.emerald
                      : isNext || isCurrent
                        ? palette.accent
                        : palette.card,
                    borderColor: isPassed
                      ? palette.emerald
                      : isNext || isCurrent
                        ? palette.accent
                        : isMine
                          ? palette.emerald
                          : palette.border,
                  },
                ]}>
                {isPassed ? (
                  <Text style={styles.checkText}>✓</Text>
                ) : (
                  <View
                    style={[
                      styles.innerDot,
                      {
                        backgroundColor:
                          isNext || isCurrent
                            ? '#FFFFFF'
                            : isMine
                              ? palette.emerald
                              : palette.muted,
                      },
                    ]}
                  />
                )}
              </View>
            </View>

            {/* Stop Card */}
            <View
              style={[
                styles.stopCard,
                {
                  backgroundColor: isNext
                    ? 'rgba(37, 99, 235, 0.08)'
                    : isMine
                      ? 'rgba(16, 185, 129, 0.08)'
                      : palette.cardAlt,
                  borderColor: isNext
                    ? palette.accent
                    : isMine
                      ? palette.emerald
                      : palette.border,
                  opacity: isPassed && !isMine ? 0.78 : 1,
                },
              ]}>
              <View style={styles.stopMain}>
                <View style={styles.titleRow}>
                  <Text
                    style={[styles.stopName, { color: palette.text }]}
                    numberOfLines={1}>
                    {stop.name}
                  </Text>
                  {isMine ? (
                    <View style={styles.myStopBadge}>
                      <Text style={styles.myStopText}>MY STOP</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.metaRow}>
                  <Text
                    style={[
                      styles.metaText,
                      {
                        color: isNext ? palette.accent : palette.muted,
                        fontWeight: isNext ? '700' : '500',
                      },
                    ]}>
                    {statusSubtitle}
                  </Text>
                  {schedTime ? (
                    <Text style={[styles.metaText, { color: palette.muted }]}>
                      · Sched {fmt12h(schedTime)}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Right Column: Arrival / ETA / Scheduled + Delay Badge */}
              <View style={styles.rightCol}>
                {arrival?.arrivedAt ? (
                  <Text style={[styles.arrivedTime, { color: palette.emerald }]}>
                    {fmtClockTime(arrival.arrivedAt)}
                  </Text>
                ) : isLive && eta?.minutes != null ? (
                  <>
                    <Text
                      style={[
                        styles.etaVal,
                        { color: isNext ? palette.accent : palette.emerald },
                      ]}>
                      ~{eta.minutes} min
                    </Text>
                    {eta.arrival ? (
                      <Text style={[styles.etaClock, { color: palette.muted }]}>
                        {fmtClockTime(eta.arrival)}
                      </Text>
                    ) : null}
                  </>
                ) : schedTime ? (
                  <Text style={[styles.schedOnly, { color: palette.text }]}>
                    {fmt12h(schedTime)}
                  </Text>
                ) : (
                  <Text style={[styles.etaUnavailable, { color: palette.muted }]}>
                    --
                  </Text>
                )}

                {delayBadge ? (
                  <View
                    style={[
                      styles.delayPill,
                      { backgroundColor: delayBadge.bg },
                    ]}>
                    <Text
                      style={[styles.delayText, { color: delayBadge.color }]}>
                      {delayBadge.text}
                    </Text>
                  </View>
                ) : !isLive && schedTime && !arrival ? (
                  <View
                    style={[
                      styles.delayPill,
                      { backgroundColor: palette.card },
                    ]}>
                    <Text style={[styles.delayText, { color: palette.muted }]}>
                      Scheduled
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </Pressable>
        );
      })}

      {/* Live Animated Bus Marker on Timeline */}
      {isLive && clampedProgress != null ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.busMarkerWrap, busMarkerStyle]}>
          <Animated.View style={[styles.busPulseRing, pulseStyle]} />
          <View style={styles.busIconPill}>
            <SymbolView
              name={{
                ios: 'bus.fill',
                android: 'directions_bus',
                web: 'directions_bus',
              }}
              tintColor="#FFFFFF"
              size={16}
            />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
