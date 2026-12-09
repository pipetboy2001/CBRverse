import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SCHEMES, THEME_MODES, DYNAMIC_SUPPORTED, paletteFor, useTheme } from '../theme';
import { SettingsPage, SectionLabel, Segment, Hint } from '../settingsUi';

const schemes = SCHEMES.filter((s) => s.key !== 'dynamic' || DYNAMIC_SUPPORTED);

// A tiny mock of the app in the scheme's colors.
function SchemePreview({ scheme, dark, selected, onPress, width }) {
  const p = paletteFor(scheme, dark);
  const { colors: c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{ width }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={scheme.name}
    >
      <View
        style={[
          styles.preview,
          { backgroundColor: p.background, borderColor: selected ? c.primary : c.border },
          selected && styles.previewSelected,
        ]}
      >
        <View style={[styles.mockBar, { backgroundColor: p.surface }]} />
        <View style={[styles.mockLine, { backgroundColor: p.text, width: '70%' }]} />
        <View style={[styles.mockLine, { backgroundColor: p.textMuted, width: '50%' }]} />
        <View style={styles.mockRow}>
          <View style={[styles.mockCover, { backgroundColor: p.surfaceHigh }]} />
          <View style={[styles.mockCover, { backgroundColor: p.surfaceHigh }]} />
        </View>
        <View style={[styles.mockButton, { backgroundColor: p.primary }]} />
        {selected && (
          <View style={[styles.check, { backgroundColor: c.primary }]}>
            <Ionicons name="checkmark" size={14} color={c.onPrimary} />
          </View>
        )}
      </View>
      <Text style={[styles.schemeName, { color: selected ? c.text : c.textSecondary }]} numberOfLines={2}>
        {scheme.name}
      </Text>
    </Pressable>
  );
}

export default function AppearanceScreen() {
  const { mode, setMode, schemeKey, setScheme, dark } = useTheme();
  const { width } = useWindowDimensions();
  const columns = width >= 600 ? 5 : 3;
  const gap = 12;
  // floor: a fractional total can overflow the row and wrap the last tile
  const tileWidth = Math.floor((Math.min(width, 900) - 32 - gap * (columns - 1)) / columns);

  return (
    <SettingsPage>
      <SectionLabel>Modo</SectionLabel>
      <Segment options={THEME_MODES} value={mode} onChange={setMode} />
      <SectionLabel>Tema</SectionLabel>
      <View style={[styles.grid, { gap }]}>
        {schemes.map((scheme) => (
          <SchemePreview
            key={scheme.key}
            scheme={scheme}
            dark={dark}
            width={tileWidth}
            selected={schemeKey === scheme.key}
            onPress={() => setScheme(scheme.key)}
          />
        ))}
      </View>
      {DYNAMIC_SUPPORTED && <Hint>Dinámico usa los colores de tu fondo de pantalla.</Hint>}
    </SettingsPage>
  );
}

// Preview tiles draw each scheme's own palette, so their layout styles are palette-free.
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  preview: {
    aspectRatio: 0.62,
    borderRadius: 12,
    borderWidth: 1,
    padding: 8,
    gap: 6,
    overflow: 'hidden',
  },
  previewSelected: { borderWidth: 2.5 },
  mockBar: { height: 14, borderRadius: 4 },
  mockLine: { height: 5, borderRadius: 3 },
  mockRow: { flexDirection: 'row', gap: 5, flex: 1 },
  mockCover: { flex: 1, borderRadius: 4 },
  mockButton: { height: 14, borderRadius: 7 },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  schemeName: { fontSize: 12, fontWeight: '600', marginTop: 6, textAlign: 'center' },
});
