import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { StatusPill } from '@/components/StatusPill';
import { formatDistance } from '@/services/locationUtils';
import type { BusStop, EtaEntry } from '@/types/driver';

import { styles } from './StudentDashboard.styles';
import { fmtClockTime, type StudentPalette } from './types';

interface MyStopAlertsCardProps {
  selectedStop: BusStop | null;
  isAtMyStop: boolean;
  isOneStopAway: boolean;
  myStopEta: EtaEntry | null;
  myStopDistance: number | null;
  alertsEnabled: boolean;
  onToggleAlerts: () => void;
  palette: StudentPalette;
}

export function MyStopAlertsCard({
  selectedStop,
  isAtMyStop,
  isOneStopAway,
  myStopEta,
  myStopDistance,
  alertsEnabled,
  onToggleAlerts,
  palette,
}: MyStopAlertsCardProps) {
  return (
    <>
      {selectedStop ? (
        <View
          style={[
            styles.myStopCard,
            {
              backgroundColor: palette.card,
              borderColor:
                isAtMyStop || isOneStopAway ? palette.emerald : palette.border,
            },
          ]}>
          <View style={styles.cardTopRow}>
            <View style={styles.flexOne}>
              <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                MY PINNED STOP
              </Text>
              <Text
                style={[styles.myStopTitle, { color: palette.text }]}
                numberOfLines={1}>
                {selectedStop.name}
              </Text>
            </View>
            {isAtMyStop ? (
              <StatusPill label="BUS AT STOP" tone="success" pulse />
            ) : isOneStopAway ? (
              <StatusPill label="1 STOP AWAY" tone="warning" pulse />
            ) : (
              <StatusPill label="PINNED" tone="info" />
            )}
          </View>

          <View style={styles.myStopStats}>
            <View
              style={[
                styles.myStopStat,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>
                ETA TO MY STOP
              </Text>
              <Text style={[styles.metricValue, { color: palette.emerald }]}>
                {isAtMyStop
                  ? 'Arrived'
                  : myStopEta
                    ? `~${myStopEta.minutes}m${myStopEta.arrival ? ` (${fmtClockTime(myStopEta.arrival)})` : ''}`
                    : '--'}
              </Text>
            </View>
            <View
              style={[
                styles.myStopStat,
                { backgroundColor: palette.cardAlt, borderColor: palette.border },
              ]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>
                DISTANCE AWAY
              </Text>
              <Text style={[styles.metricValue, { color: palette.text }]}>
                {myStopDistance != null ? formatDistance(myStopDistance) : '--'}
              </Text>
            </View>
          </View>
        </View>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}>
        <View style={styles.cardTopRow}>
          <View style={styles.flexOne}>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              STOP ALERTS
            </Text>
            <Text style={[styles.alertDesc, { color: palette.text }]}>
              Get notified when your selected stop is 5 minutes away.
            </Text>
          </View>
          <Pressable
            onPress={onToggleAlerts}
            style={[
              styles.alertToggleBtn,
              {
                backgroundColor: alertsEnabled
                  ? palette.emerald
                  : palette.cardAlt,
                borderColor: alertsEnabled ? palette.emerald : palette.border,
              },
            ]}>
            <Text
              style={[
                styles.alertToggleText,
                { color: alertsEnabled ? '#FFFFFF' : palette.accent },
              ]}>
              {alertsEnabled ? 'Alerts On' : 'Enable alerts'}
            </Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}
