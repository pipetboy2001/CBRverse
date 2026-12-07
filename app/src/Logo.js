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

export default function Logo({ size = 32, fontSize }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <LogoMark size={size} />
      <Text style={[styles.wordmark, { color: colors.text, fontSize: fontSize || size * 0.7 }]}>Viñeta</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordmark: { fontWeight: '800' },
});
