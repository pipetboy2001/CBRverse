import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from './theme';

const BLUE = '#3673f5';
const YELLOW = '#ffb703';

export function LogoMark({ size = 32 }) {
  return (
    <View style={{ width: size, height: size, transform: [{ rotate: '-6deg' }] }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.18,
          backgroundColor: BLUE,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: 0,
            height: 0,
            borderTopWidth: size * 0.34,
            borderLeftWidth: size * 0.34,
            borderTopColor: YELLOW,
            borderLeftColor: 'transparent',
          }}
        />
      </View>
    </View>
  );
}

// Header title of every tab: the brand, then the section.
export default function BrandTitle({ section }) {
  const { colors: c } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={`CBRverse, ${section}`}>
      <LogoMark size={34} />
      <View>
        <Text style={[styles.brand, { color: c.textSecondary }]}>CBRverse</Text>
        <Text style={[styles.section, { color: c.text }]}>{section}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brand: { fontSize: 12, lineHeight: 15, fontWeight: '800' },
  section: { fontSize: 20, lineHeight: 25, fontWeight: '700' },
});
