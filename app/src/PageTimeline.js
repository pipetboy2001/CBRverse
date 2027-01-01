import { useRef, useState } from 'react';
import { View, Text, PanResponder, StyleSheet } from 'react-native';
import { useTheme } from './theme';

const MAX_TICKS = 50; // más no entran en el ancho de un teléfono

// Scrubber: one tick per page (or per group of pages in long chapters); tap or drag along it to jump.
// `page` and onChange use 0-based indexes. `rtl` (manga) puts the first page on the right.
export default function PageTimeline({ page, total, rtl, onChange }) {
  const [drag, setDrag] = useState(null);
  const { colors } = useTheme();
  const g = useRef({ width: 1, origin: 0, last: null }).current;
  Object.assign(g, { total, rtl, onChange }); // responder is created once; read live props through the ref

  const pick = (x) => {
    const along = g.rtl ? g.width - x : x;
    const p = Math.min(Math.max(Math.floor((along / g.width) * g.total), 0), g.total - 1);
    if (p !== g.last) {
      g.last = p;
      setDrag(p);
      g.onChange(p);
    }
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e, gs) => {
        g.origin = gs.x0 - e.nativeEvent.locationX;
        g.last = null;
        pick(e.nativeEvent.locationX);
      },
      onPanResponderMove: (_, gs) => pick(gs.moveX - g.origin),
      onPanResponderRelease: () => setDrag(null),
      onPanResponderTerminate: () => setDrag(null),
    })
  ).current;

  const shown = drag ?? page;
  const ticks = Math.min(total, MAX_TICKS);
  const shownTick = Math.floor((shown * ticks) / total);
  const step = (d) => onChange(Math.min(Math.max(page + d, 0), total - 1));

  return (
    <View
      style={[styles.box, rtl && styles.reversed]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Página"
      accessibilityValue={{ min: 1, max: total, now: page + 1 }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Text style={styles.num}>{shown + 1}</Text>
      <View
        style={[styles.track, rtl && styles.reversed]}
        onLayout={(e) => (g.width = e.nativeEvent.layout.width)}
        {...responder.panHandlers}
      >
        {Array.from({ length: ticks }, (_, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={[styles.tick, i < shownTick && { backgroundColor: colors.primary }, i === shownTick && styles.tickCurrent]}
          />
        ))}
      </View>
      <Text style={styles.total}>{total}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: '#1f1f1f',
    gap: 10,
  },
  reversed: { flexDirection: 'row-reverse' },
  num: { color: '#fff', fontWeight: '700', fontSize: 15, minWidth: 24, textAlign: 'center' },
  total: { color: '#777', fontSize: 12, minWidth: 20, textAlign: 'center' },
  track: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center' },
  tick: { flex: 1, height: 12, marginHorizontal: 0.75, borderRadius: 1, backgroundColor: '#444' },
  tickCurrent: { height: 26, backgroundColor: '#fff' },
});
