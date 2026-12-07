import { useCallback, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SCHEMES, DYNAMIC_SUPPORTED, paletteFor, useTheme, useThemedStyles } from '../theme';
import { storage } from '../AuthContext';
import { READER_MODE_KEY, READER_MODES, READER_ORIENTATION_KEY, READER_ORIENTATIONS } from '../readerPrefs';

const THEME_MODES = {
  system: { label: 'Sistema', icon: 'phone-portrait-outline' },
  light: { label: 'Claro', icon: 'sunny-outline' },
  dark: { label: 'Oscuro', icon: 'moon-outline' },
};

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

// Segmented control over an { key: { label, icon } } map.
function Segment({ options, value, onChange }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.segment}>
      {Object.entries(options).map(([key, o]) => {
        const active = value === key;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            style={[s.segmentBtn, active && s.segmentBtnActive]}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
          >
            <Ionicons name={o.icon} size={18} color={active ? s.activeText.color : s.inactiveText.color} />
            <Text style={active ? s.activeText : s.inactiveText}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function SettingsScreen() {
  const { mode, setMode, schemeKey, setScheme, dark } = useTheme();
  const [readerMode, setReaderMode] = useState('vertical');
  const [orientation, setOrientation] = useState('portrait');
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const columns = width >= 600 ? 5 : 3;
  const gap = 12;
  // floor: a fractional total can overflow the row and wrap the last tile
  const tileWidth = Math.floor((Math.min(width, 900) - 32 - gap * (columns - 1)) / columns);

  // Re-read on focus: the reader also changes these.
  useFocusEffect(
    useCallback(() => {
      storage.getItemAsync(READER_MODE_KEY).then((m) => READER_MODES[m] && setReaderMode(m));
      storage.getItemAsync(READER_ORIENTATION_KEY).then((o) => READER_ORIENTATIONS[o] && setOrientation(o));
    }, [])
  );
  const save = (key, setter) => (v) => {
    setter(v);
    storage.setItemAsync(key, v);
  };

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
      <Text style={s.heading}>Lectura</Text>
      <Text style={s.section}>Modo de lectura</Text>
      <Segment options={READER_MODES} value={readerMode} onChange={save(READER_MODE_KEY, setReaderMode)} />
      <Text style={s.section}>Orientacion</Text>
      <Segment options={READER_ORIENTATIONS} value={orientation} onChange={save(READER_ORIENTATION_KEY, setOrientation)} />
      <Text style={s.hint}>{READER_MODES[readerMode].hint} Puedes cambiarlo tambien desde el lector.</Text>

      <Text style={[s.heading, s.headingSpaced]}>Apariencia</Text>
      <Text style={s.section}>Modo</Text>
      <Segment options={THEME_MODES} value={mode} onChange={setMode} />

      <Text style={s.section}>Tema</Text>
      <View style={[s.grid, { gap }]}>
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
      {schemes.some((x) => x.key === 'dynamic') && (
        <Text style={[s.hint, { marginTop: 16 }]}>Dinamico usa los colores de tu fondo de pantalla.</Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    heading: { color: c.text, fontSize: 20, fontWeight: '800', marginBottom: 12 },
    headingSpaced: { marginTop: 32 },
    section: {
      color: c.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginTop: 8,
      marginBottom: 10,
    },
    segment: { flexDirection: 'row', backgroundColor: c.surface, borderRadius: 12, padding: 4, gap: 4, marginBottom: 16 },
    segmentBtn: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      paddingVertical: 10,
      borderRadius: 9,
    },
    segmentBtnActive: { backgroundColor: c.primary },
    activeText: { color: c.onPrimary, fontWeight: '700', fontSize: 13 },
    inactiveText: { color: c.textSecondary, fontWeight: '600', fontSize: 13 },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    hint: { color: c.textMuted, fontSize: 12, marginTop: 4 },
  });

// Preview tiles draw each scheme's own palette, so their layout styles are palette-free.
const styles = StyleSheet.create({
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
