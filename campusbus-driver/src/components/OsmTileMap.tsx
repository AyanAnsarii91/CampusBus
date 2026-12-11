import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { BusStop } from '@/types/driver';

import { styles } from './OsmTileMap.styles';

const TILE_SIZE = 256;
const TILE_HEADERS =
  Platform.OS === 'web'
    ? undefined
    : {
        'User-Agent': 'CampusBusMobile/1.0 (https://campusbus-1czm.onrender.com)',
      };

function latLonToWorldPx(lat: number, lon: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((lon + 180) / 360) * scale;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
    scale;
  return { x, y };
}

interface OsmTileMapProps {
  latitude: number | null;
  longitude: number | null;
  speed?: number | null;
  heading?: number | null;
  isLive: boolean;
  stale: boolean;
  stops: BusStop[];
  selectedStopId?: string;
  nextStopName?: string | null;
  nextStopEtaMinutes?: number | null;
  currentStopName?: string | null;
}

export function OsmTileMap({
  latitude,
  longitude,
  speed,
  heading,
  isLive,
  stale,
  stops,
  selectedStopId,
  nextStopName,
  nextStopEtaMinutes,
  currentStopName,
}: OsmTileMapProps) {
  const [zoom, setZoom] = useState(14);
  const [size, setSize] = useState({ width: 340, height: 340 });
  const [failedTiles, setFailedTiles] = useState<Record<string, boolean>>({});

  const validStops = useMemo(
    () =>
      stops.filter(
        (s) =>
          Number.isFinite(s.latitude) &&
          Number.isFinite(s.longitude) &&
          s.latitude! >= -90 &&
          s.latitude! <= 90 &&
          s.longitude! >= -180 &&
          s.longitude! <= 180
      ),
    [stops]
  );

  const hasLiveBus =
    isLive &&
    !stale &&
    latitude != null &&
    longitude != null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const center = useMemo(() => {
    if (hasLiveBus) {
      return { lat: latitude!, lon: longitude! };
    }
    if (validStops.length > 0) {
      const mid = validStops[Math.floor(validStops.length / 2)];
      return { lat: mid.latitude!, lon: mid.longitude! };
    }
    return { lat: 22.7196, lon: 75.8577 };
  }, [hasLiveBus, latitude, longitude, validStops]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setSize({ width, height });
    }
  };

  const centerWorld = latLonToWorldPx(center.lat, center.lon, zoom);
  const centerTileX = Math.floor(centerWorld.x / TILE_SIZE);
  const centerTileY = Math.floor(centerWorld.y / TILE_SIZE);
  const maxTile = 2 ** zoom;

  const toScreen = (lat: number, lon: number) => {
    const world = latLonToWorldPx(lat, lon, zoom);
    return {
      x: size.width / 2 + (world.x - centerWorld.x),
      y: size.height / 2 + (world.y - centerWorld.y),
    };
  };

  const tiles: { key: string; url: string; left: number; top: number }[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const tx = (((centerTileX + dx) % maxTile) + maxTile) % maxTile;
      const ty = centerTileY + dy;
      if (ty < 0 || ty >= maxTile) continue;
      const tileWorldX = (centerTileX + dx) * TILE_SIZE;
      const tileWorldY = ty * TILE_SIZE;
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${tx}`,
        left: size.width / 2 + (tileWorldX - centerWorld.x),
        top: size.height / 2 + (tileWorldY - centerWorld.y),
      });
    }
  }

  const stopPoints = validStops.map((s) => ({
    stop: s,
    ...toScreen(s.latitude!, s.longitude!),
  }));

  const busPoint = hasLiveBus ? toScreen(latitude!, longitude!) : null;
  const targetBusX = busPoint ? busPoint.x : size.width / 2;
  const targetBusY = busPoint ? busPoint.y : size.height / 2;
  const targetHeading = heading != null && Number.isFinite(heading) ? heading : 0;

  const busX = useSharedValue(targetBusX);
  const busY = useSharedValue(targetBusY);
  const headingDeg = useSharedValue(targetHeading);
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.5);

  useEffect(() => {
    busX.value = withTiming(targetBusX, {
      duration: 850,
      easing: Easing.out(Easing.cubic),
    });
    busY.value = withTiming(targetBusY, {
      duration: 850,
      easing: Easing.out(Easing.cubic),
    });
  }, [targetBusX, targetBusY, busX, busY]);

  useEffect(() => {
    headingDeg.value = withTiming(targetHeading, {
      duration: 600,
      easing: Easing.out(Easing.quad),
    });
  }, [targetHeading, headingDeg]);

  useEffect(() => {
    if (hasLiveBus) {
      pulseScale.value = withRepeat(
        withSequence(
          withTiming(1.65, { duration: 1000 }),
          withTiming(1, { duration: 1000 })
        ),
        -1,
        false
      );
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0, { duration: 1000 }),
          withTiming(0.5, { duration: 1000 })
        ),
        -1,
        false
      );
    } else {
      pulseScale.value = 1;
      pulseOpacity.value = 0;
    }
  }, [hasLiveBus, pulseScale, pulseOpacity]);

  const busContainerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: busX.value - 22 },
      { translateY: busY.value - 22 },
    ],
  }));

  const headingArrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${headingDeg.value}deg` }],
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const openExternalMap = () => {
    const url = `https://www.openstreetmap.org/?mlat=${center.lat}&mlon=${center.lon}#map=${zoom}/${center.lat}/${center.lon}`;
    void Linking.openURL(url);
  };

  return (
    <View style={styles.container} onLayout={handleLayout}>
      {/* Raster Tile Grid with per-tile fallback */}
      {tiles.map((t) =>
        failedTiles[t.key] ? (
          <View
            key={t.key}
            style={[
              styles.tileFallback,
              { left: t.left, top: t.top, width: TILE_SIZE, height: TILE_SIZE },
            ]}
          />
        ) : (
          <Image
            key={t.key}
            source={
              TILE_HEADERS ? { uri: t.url, headers: TILE_HEADERS } : { uri: t.url }
            }
            style={[
              styles.tile,
              { left: t.left, top: t.top, width: TILE_SIZE, height: TILE_SIZE },
            ]}
            contentFit="cover"
            cachePolicy="memory-disk"
            onError={() =>
              setFailedTiles((prev) =>
                prev[t.key] ? prev : { ...prev, [t.key]: true }
              )
            }
          />
        )
      )}

      {/* Route Polyline Segments */}
      {stopPoints.slice(0, -1).map((pt, idx) => {
        const next = stopPoints[idx + 1];
        const dx = next.x - pt.x;
        const dy = next.y - pt.y;
        const length = Math.hypot(dx, dy);
        if (length < 2) return null;
        const angleRad = Math.atan2(dy, dx);
        const midX = (pt.x + next.x) / 2;
        const midY = (pt.y + next.y) / 2;
        return (
          <View
            key={`seg-${idx}`}
            pointerEvents="none"
            style={[
              styles.lineSegment,
              {
                width: length,
                left: midX - length / 2,
                top: midY - 2,
                transform: [{ rotate: `${angleRad}rad` }],
              },
            ]}
          />
        );
      })}

      {/* Stop Pins */}
      {stopPoints.map(({ stop, x, y }, idx) => {
        const isSelected = Boolean(selectedStopId && stop._id === selectedStopId);
        return (
          <View
            key={stop._id || `stop-${idx}`}
            pointerEvents="none"
            style={[styles.stopWrapper, { left: x - 14, top: y - 14 }]}>
            {isSelected ? <View style={styles.selectedRing} /> : null}
            <View
              style={[
                styles.stopDot,
                isSelected && { backgroundColor: '#16A34A' },
              ]}
            />
          </View>
        );
      })}

      {/* Smooth Gliding Live Bus Marker + Heading Rotation */}
      {hasLiveBus ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.busMarkerWrap, busContainerStyle]}>
          <Animated.View style={[styles.busPulse, pulseStyle]} />
          {heading != null && Number.isFinite(heading) ? (
            <Animated.View style={[styles.headingRing, headingArrowStyle]}>
              <View style={styles.headingCone} />
            </Animated.View>
          ) : null}
          <View style={styles.busMarker}>
            <SymbolView
              name={{
                ios: 'bus.fill',
                android: 'directions_bus',
                web: 'directions_bus',
              }}
              tintColor="#FFFFFF"
              size={18}
            />
          </View>
        </Animated.View>
      ) : null}

      {/* Top Left Live Pill */}
      <View style={styles.topOverlay}>
        <View style={styles.mapBadge}>
          <Text style={styles.mapBadgeText}>
            {hasLiveBus
              ? speed != null
                ? `LIVE · ${Math.round(speed)} km/h`
                : 'LIVE BUS'
              : 'ROUTE PREVIEW'}
          </Text>
        </View>
      </View>

      {/* Zoom & External Map Controls */}
      <View style={styles.controls}>
        <Pressable
          onPress={() => setZoom((z) => Math.min(17, z + 1))}
          style={styles.ctrlBtn}>
          <Text style={styles.ctrlText}>+</Text>
        </Pressable>
        <Pressable
          onPress={() => setZoom((z) => Math.max(11, z - 1))}
          style={styles.ctrlBtn}>
          <Text style={styles.ctrlText}>−</Text>
        </Pressable>
        <Pressable onPress={openExternalMap} style={styles.openBtn}>
          <Text style={styles.openBtnText}>Open Map</Text>
        </Pressable>
      </View>

      {/* Floating Next-Stop Card */}
      {(currentStopName || nextStopName) && (
        <View style={styles.floatingNextCard}>
          <Text style={styles.floatingEyebrow}>
            {currentStopName ? 'AT / NEAR STOP' : 'NEXT STOP'}
          </Text>
          <View style={styles.floatingRow}>
            <Text style={styles.floatingStopName} numberOfLines={1}>
              {currentStopName || nextStopName}
            </Text>
            {!currentStopName && nextStopEtaMinutes != null ? (
              <Text style={styles.floatingEta}>~{nextStopEtaMinutes} min</Text>
            ) : null}
          </View>
        </View>
      )}

      <View style={styles.attribution}>
        <Text style={styles.attrText}>
          {Object.keys(failedTiles).length >= tiles.length && tiles.length > 0
            ? 'Map tiles unavailable · Route overlay active'
            : '© Esri · © OpenStreetMap'}
        </Text>
      </View>
    </View>
  );
}
