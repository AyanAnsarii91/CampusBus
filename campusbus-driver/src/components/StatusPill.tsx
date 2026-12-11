import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export type PillTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const TONE_COLORS: Record<
  PillTone,
  { bg: string; border: string; dot: string; text: string }
> = {
  success: {
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.45)',
    dot: '#10B981',
    text: '#10B981',
  },
  warning: {
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.45)',
    dot: '#F59E0B',
    text: '#D97706',
  },
  danger: {
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.45)',
    dot: '#EF4444',
    text: '#EF4444',
  },
  info: {
    bg: 'rgba(59, 130, 246, 0.14)',
    border: 'rgba(59, 130, 246, 0.45)',
    dot: '#3B82F6',
    text: '#3B82F6',
  },
  neutral: {
    bg: 'rgba(100, 116, 139, 0.14)',
    border: 'rgba(100, 116, 139, 0.35)',
    dot: '#64748B',
    text: '#64748B',
  },
};

export function StatusPill({
  label,
  tone = 'neutral',
  pulse = false,
}: {
  label: string;
  tone?: PillTone;
  pulse?: boolean;
}) {
  const palette = TONE_COLORS[tone];
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (pulse) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.35, { duration: 750 }),
          withTiming(1, { duration: 750 })
        ),
        -1,
        false
      );
      opacity.value = withRepeat(
        withSequence(
          withTiming(0.55, { duration: 750 }),
          withTiming(1, { duration: 750 })
        ),
        -1,
        false
      );
    } else {
      scale.value = withTiming(1, { duration: 200 });
      opacity.value = withTiming(1, { duration: 200 });
    }
  }, [pulse, scale, opacity]);

  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}>
      <Animated.View
        style={[styles.dot, { backgroundColor: palette.dot }, dotStyle]}
      />
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
