import { SymbolView } from 'expo-symbols';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusPill } from '@/components/StatusPill';
import { useDriver } from '@/context/DriverContext';
import { fetchRoutes } from '@/services/api';
import { formatBusTitle } from '@/services/locationUtils';
import { styles } from '@/styles/explore.styles';
import type { BusStop, RouteInfo, ScheduledStop, ShiftType } from '@/types/driver';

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

export default function ExploreTabScreen() {
  const {
    user,
    token,
    serverUrl,
    bus,
    route,
    trip,
    shift,
    foregroundPermission,
    backgroundPermission,
    queueCount,
  } = useDriver();

  const isStudent = user?.role === 'student';
  const [scheduleShift, setScheduleShift] = useState<ShiftType>('morning');
  const [allRoutes, setAllRoutes] = useState<RouteInfo[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [selectedModalRoute, setSelectedModalRoute] =
    useState<RouteInfo | null>(null);

  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  const palette = isDark
    ? {
        bg: '#090D16',
        card: '#111827',
        cardAlt: '#0B1220',
        border: '#1F2937',
        text: '#F9FAFB',
        muted: '#9CA3AF',
        accent: isStudent ? '#2563EB' : '#10B981',
      }
    : {
        bg: '#F3F6FA',
        card: '#FFFFFF',
        cardAlt: '#F8FAFC',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        accent: isStudent ? '#2563EB' : '#059669',
      };

  const loadStudentRoutes = useCallback(async () => {
    if (!isStudent || !token) return;
    setLoadingRoutes(true);
    try {
      const res = await fetchRoutes(serverUrl, token);
      setAllRoutes(res.routes);
    } catch {
      // Ignore transient error; pull-to-refresh available
    } finally {
      setLoadingRoutes(false);
    }
  }, [isStudent, token, serverUrl]);

  useEffect(() => {
    if (!isStudent || !token) return;
    let cancelled = false;
    fetchRoutes(serverUrl, token)
      .then((res) => {
        if (!cancelled) setAllRoutes(res.routes);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isStudent, token, serverUrl]);

  const activeDriverShift = trip?.shift || shift;
  const driverStops: BusStop[] =
    (activeDriverShift === 'evening' && route?.eveningStops?.length
      ? route.eveningStops
      : route?.stops) || [];

  const driverScheduledStops: ScheduledStop[] =
    (activeDriverShift === 'evening' && route?.eveningScheduledStops?.length
      ? route.eveningScheduledStops
      : route?.scheduledStops) || [];

  const findScheduledTime = (stop: BusStop): string | null => {
    const match = driverScheduledStops.find((s) => {
      const sid = typeof s.stopId === 'string' ? s.stopId : s.stopId?._id;
      if (sid && String(sid) === String(stop._id)) return true;
      return (
        s.place?.trim().toLowerCase() === stop.name?.trim().toLowerCase()
      );
    });
    return match?.time || null;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          isStudent ? (
            <RefreshControl
              refreshing={loadingRoutes}
              onRefresh={() => void loadStudentRoutes()}
              tintColor={palette.accent}
            />
          ) : undefined
        }>
        {isStudent ? (
          <>
            <View style={styles.headerRow}>
              <View style={styles.header}>
                <Text style={[styles.eyebrow, { color: palette.muted }]}>
                  TIMETABLES
                </Text>
                <Text style={[styles.title, { color: palette.text }]}>
                  Routes & Schedules
                </Text>
              </View>
              <Pressable
                onPress={() => void loadStudentRoutes()}
                disabled={loadingRoutes}
                accessibilityLabel="Refresh routes"
                style={[
                  styles.refreshIconBtn,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                {loadingRoutes ? (
                  <ActivityIndicator size="small" color={palette.accent} />
                ) : (
                  <SymbolView
                    name={{
                      ios: 'arrow.clockwise',
                      android: 'refresh',
                      web: 'refresh',
                    }}
                    tintColor={palette.text}
                    size={16}
                  />
                )}
              </Pressable>
            </View>

            <View
              style={[
                styles.segmentBar,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              {(['morning', 'evening'] as const).map((s) => {
                const active = scheduleShift === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => setScheduleShift(s)}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: palette.accent },
                    ]}>
                    <Text
                      style={[
                        styles.segmentText,
                        { color: active ? '#FFFFFF' : palette.muted },
                      ]}>
                      {s === 'morning' ? 'Morning Pickup' : 'Evening Drop'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {loadingRoutes && allRoutes.length === 0 ? (
              <ActivityIndicator color={palette.accent} style={styles.loader} />
            ) : (
              allRoutes.map((r) => {
                const schedList =
                  (scheduleShift === 'evening' && r.eveningScheduledStops?.length
                    ? r.eveningScheduledStops
                    : r.scheduledStops) || [];
                const origin = schedList[0];
                const dest =
                  schedList.length > 1
                    ? schedList[schedList.length - 1]
                    : null;

                return (
                  <Pressable
                    key={r._id}
                    onPress={() => setSelectedModalRoute(r)}
                    style={({ pressed }) => [
                      styles.card,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                        opacity: pressed ? 0.88 : 1,
                      },
                    ]}>
                    <View style={styles.cardHeader}>
                      <View style={styles.flexOne}>
                        <Text style={[styles.routeTitle, { color: palette.text }]}>
                          {r.routeNumber
                            ? `${formatBusTitle(r.routeNumber)} · `
                            : ''}
                          {r.direction || r.name}
                        </Text>
                        {origin ? (
                          <Text
                            style={[styles.originDest, { color: palette.muted }]}
                            numberOfLines={1}>
                            {origin.place}
                            {dest ? ` → ${dest.place}` : ''}
                          </Text>
                        ) : null}
                      </View>
                      <StatusPill
                        label={scheduleShift === 'evening' ? 'Evening' : 'Morning'}
                        tone="info"
                      />
                    </View>

                    <View
                      style={[
                        styles.summaryFooter,
                        { borderTopColor: palette.border },
                      ]}>
                      <View style={styles.summaryMeta}>
                        <Text style={[styles.metaChip, { color: palette.text }]}>
                          {schedList.length} stops
                        </Text>
                        {origin?.time ? (
                          <Text
                            style={[styles.metaTime, { color: palette.muted }]}>
                            · {fmt12h(origin.time)}
                            {dest?.time ? ` – ${fmt12h(dest.time)}` : ''}
                          </Text>
                        ) : null}
                      </View>
                      <Text
                        style={[styles.viewLink, { color: palette.accent }]}>
                        View Timetable →
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </>
        ) : (
          <>
            <View style={styles.header}>
              <Text style={[styles.eyebrow, { color: palette.muted }]}>
                ROUTE & DIAGNOSTICS
              </Text>
              <Text style={[styles.title, { color: palette.text }]}>
                {route
                  ? `${route.routeNumber ? `${route.routeNumber} · ` : ''}${route.name}`
                  : 'Assigned Route'}
              </Text>
              <Text style={[styles.subtitle, { color: palette.muted }]}>
                Showing {activeDriverShift === 'evening' ? 'Evening' : 'Morning'}{' '}
                shift stops ({driverStops.length})
              </Text>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              <View style={styles.cardHeader}>
                <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                  ORDERED STOPS
                </Text>
                <StatusPill
                  label={activeDriverShift === 'evening' ? 'Evening' : 'Morning'}
                  tone="info"
                />
              </View>

              {driverStops.length === 0 ? (
                <Text style={[styles.emptyText, { color: palette.muted }]}>
                  No geocoded stops configured for this shift.
                </Text>
              ) : (
                <View style={styles.stopList}>
                  {driverStops.map((stop, idx) => {
                    const time = findScheduledTime(stop);
                    const hasCoords =
                      Number.isFinite(stop.latitude) &&
                      Number.isFinite(stop.longitude);
                    return (
                      <View
                        key={stop._id || `${stop.name}-${idx}`}
                        style={[
                          styles.stopRow,
                          {
                            backgroundColor: palette.cardAlt,
                            borderColor: palette.border,
                          },
                        ]}>
                        <View
                          style={[
                            styles.indexBadge,
                            { backgroundColor: palette.accent },
                          ]}>
                          <Text style={styles.indexText}>{idx + 1}</Text>
                        </View>
                        <View style={styles.stopInfo}>
                          <Text style={[styles.stopName, { color: palette.text }]}>
                            {stop.name}
                          </Text>
                          <Text style={[styles.stopMeta, { color: palette.muted }]}>
                            {hasCoords
                              ? `${stop.latitude!.toFixed(4)}, ${stop.longitude!.toFixed(4)}`
                              : 'Coordinates unavailable'}
                          </Text>
                        </View>
                        {time ? (
                          <Text style={[styles.stopTime, { color: palette.accent }]}>
                            {time}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}>
              <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                DEVICE & SESSION DIAGNOSTICS
              </Text>

              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>Driver</Text>
                <Text style={[styles.diagVal, { color: palette.text }]}>
                  {user?.email || '--'}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>Bus ID</Text>
                <Text style={[styles.diagVal, { color: palette.text }]}>
                  {bus?._id || 'Unassigned'}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>Trip ID</Text>
                <Text style={[styles.diagVal, { color: palette.text }]}>
                  {trip?._id || 'None active'}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>
                  Foreground GPS
                </Text>
                <Text style={[styles.diagVal, { color: palette.text }]}>
                  {foregroundPermission}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>
                  Background GPS
                </Text>
                <Text style={[styles.diagVal, { color: palette.text }]}>
                  {backgroundPermission}
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>
                  Offline Queue
                </Text>
                <Text style={[styles.diagVal, { color: palette.text }]}>
                  {queueCount} pending
                </Text>
              </View>
              <View style={styles.diagRow}>
                <Text style={[styles.diagKey, { color: palette.muted }]}>Server</Text>
                <Text
                  style={[styles.diagVal, { color: palette.text }]}
                  numberOfLines={1}>
                  {serverUrl}
                </Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* Route Full Schedule Modal */}
      <Modal
        visible={Boolean(selectedModalRoute)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedModalRoute(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedModalRoute(null)}>
          <Pressable
            style={[
              styles.modalSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
            onPress={() => {}}>
            {selectedModalRoute ? (() => {
              const modalStops =
                (scheduleShift === 'evening' &&
                selectedModalRoute.eveningScheduledStops?.length
                  ? selectedModalRoute.eveningScheduledStops
                  : selectedModalRoute.scheduledStops) || [];

              return (
                <>
                  <View
                    style={[
                      styles.modalHeader,
                      { borderBottomColor: palette.border },
                    ]}>
                    <View style={styles.flexOne}>
                      <View style={styles.modalTitleRow}>
                        <Text
                          style={[styles.modalTitle, { color: palette.text }]}
                          numberOfLines={2}>
                          {selectedModalRoute.routeNumber
                            ? `${formatBusTitle(selectedModalRoute.routeNumber)} · `
                            : ''}
                          {selectedModalRoute.direction ||
                            selectedModalRoute.name}
                        </Text>
                      </View>
                      <View style={styles.modalMetaRow}>
                        <StatusPill
                          label={
                            scheduleShift === 'evening'
                              ? 'Evening Drop'
                              : 'Morning Pickup'
                          }
                          tone="info"
                        />
                        <Text
                          style={[styles.modalCount, { color: palette.muted }]}>
                          {modalStops.length} stops
                        </Text>
                      </View>
                      {selectedModalRoute.driverName ? (
                        <Text
                          style={[styles.modalDriver, { color: palette.muted }]}>
                          Driver: {selectedModalRoute.driverName}
                          {selectedModalRoute.driverMobile
                            ? ` (${selectedModalRoute.driverMobile})`
                            : ''}
                        </Text>
                      ) : null}
                    </View>

                    <Pressable
                      onPress={() => setSelectedModalRoute(null)}
                      style={[
                        styles.closeIconBtn,
                        {
                          backgroundColor: palette.cardAlt,
                          borderColor: palette.border,
                        },
                      ]}>
                      <Text style={[styles.closeIconText, { color: palette.text }]}>
                        ✕
                      </Text>
                    </Pressable>
                  </View>

                  <ScrollView
                    style={styles.modalScroll}
                    contentContainerStyle={styles.modalScrollContent}>
                    {modalStops.length === 0 ? (
                      <Text style={[styles.emptyText, { color: palette.muted }]}>
                        No scheduled stops for this shift.
                      </Text>
                    ) : (
                      modalStops.map((s, idx) => (
                        <View
                          key={`${selectedModalRoute._id}-${s.place}-${idx}`}
                          style={[
                            styles.stopRow,
                            {
                              backgroundColor: palette.cardAlt,
                              borderColor: palette.border,
                            },
                          ]}>
                          <View
                            style={[
                              styles.indexBadge,
                              { backgroundColor: palette.accent },
                            ]}>
                            <Text style={styles.indexText}>{idx + 1}</Text>
                          </View>
                          <Text
                            style={[styles.stopName, { color: palette.text }]}
                            numberOfLines={2}>
                            {s.place}
                          </Text>
                          <Text
                            style={[styles.stopTime, { color: palette.accent }]}>
                            {fmt12h(s.time)}
                          </Text>
                        </View>
                      ))
                    )}
                  </ScrollView>

                  <View
                    style={[
                      styles.modalFooter,
                      { borderTopColor: palette.border },
                    ]}>
                    <Pressable
                      onPress={() => setSelectedModalRoute(null)}
                      style={[
                        styles.modalCloseBtn,
                        { backgroundColor: palette.accent },
                      ]}>
                      <Text style={styles.modalCloseText}>Close Timetable</Text>
                    </Pressable>
                  </View>
                </>
              );
            })() : null}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
