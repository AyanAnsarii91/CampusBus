import { StyleSheet } from 'react-native';

export const ROW_HEIGHT = 82;
export const NODE_CENTER_Y = 41;
export const TRACK_LEFT = 19;

export const styles = StyleSheet.create({
  timelineContainer: {
    position: 'relative',
  },
  trackBase: {
    position: 'absolute',
    left: TRACK_LEFT,
    width: 3,
    borderRadius: 2,
  },
  trackCompleted: {
    position: 'absolute',
    left: TRACK_LEFT,
    width: 3,
    borderRadius: 2,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nodeCol: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  nodeDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  checkText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  stopCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  stopMain: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stopName: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  myStopBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  myStopText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#10B981',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  metaText: {
    fontSize: 11,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 0,
  },
  arrivedTime: {
    fontSize: 12,
    fontWeight: '800',
  },
  etaVal: {
    fontSize: 13,
    fontWeight: '800',
  },
  etaClock: {
    fontSize: 10,
    fontWeight: '600',
  },
  schedOnly: {
    fontSize: 12,
    fontWeight: '700',
  },
  etaUnavailable: {
    fontSize: 12,
    fontWeight: '600',
  },
  delayPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  delayText: {
    fontSize: 10,
    fontWeight: '800',
  },
  busMarkerWrap: {
    position: 'absolute',
    left: 5,
    top: 0,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  busPulseRing: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#10B981',
  },
  busIconPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#0F172A',
    borderWidth: 2,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 4,
    elevation: 5,
  },
});
