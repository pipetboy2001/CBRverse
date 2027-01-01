// Building blocks shared by the settings screens.
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme, useThemedStyles } from './theme';

export function SettingsPage({ children }) {
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
      keyboardShouldPersistTaps="handled" // else it swallows the first tap in the account dialogs
    >
      {children}
    </ScrollView>
  );
}

export function SectionLabel({ children }) {
  const s = useThemedStyles(makeStyles);
  return <Text style={s.section}>{children}</Text>;
}

export function Hint({ children }) {
  const s = useThemedStyles(makeStyles);
  return <Text style={s.hint}>{children}</Text>;
}

// rows: [{ label, detail?, icon, onPress?, chevron?, checked?, danger? }]
// checked (true/false) draws a checkbox instead of the chevron; onPress missing/undefined disables the row.
export function RowGroup({ rows }) {
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.group}>
      {rows.map((r, i) => (
        <Pressable
          key={r.label}
          style={[s.row, i > 0 && s.divider]}
          onPress={r.onPress}
          disabled={!r.onPress}
          accessibilityRole={r.onPress ? 'button' : undefined}
        >
          <Ionicons name={r.icon} size={22} color={r.danger ? c.danger : c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={[s.label, r.danger && { color: c.danger }]}>{r.label}</Text>
            {r.detail && (
              <Text style={s.detail} numberOfLines={1}>
                {r.detail}
              </Text>
            )}
          </View>
          {r.checked !== undefined ? (
            <Ionicons
              name={r.checked ? 'checkbox' : 'square-outline'}
              size={22}
              color={r.checked ? c.primary : c.textMuted}
            />
          ) : (
            r.chevron && <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
          )}
        </Pressable>
      ))}
    </View>
  );
}

// Segmented control over an { key: { label, icon? } } map.
export function Segment({ options, value, onChange }) {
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
            {o.icon && <Ionicons name={o.icon} size={18} color={active ? s.activeText.color : s.inactiveText.color} />}
            <Text style={active ? s.activeText : s.inactiveText}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    section: {
      color: c.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginTop: 8,
      marginBottom: 10,
    },
    hint: { color: c.textMuted, fontSize: 12, lineHeight: 17, marginTop: 4 },
    group: { backgroundColor: c.surface, borderRadius: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16, paddingVertical: 10 },
    divider: { borderTopWidth: 1, borderTopColor: c.border },
    label: { color: c.text, fontSize: 15, fontWeight: '600' },
    detail: { color: c.textMuted, fontSize: 13, marginTop: 2 },
    segment: { flexDirection: 'row', backgroundColor: c.surface, borderRadius: 12, padding: 4, gap: 4, marginBottom: 16 },
    segmentBtn: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 9 },
    segmentBtnActive: { backgroundColor: c.primary },
    activeText: { color: c.onPrimary, fontWeight: '700', fontSize: 13 },
    inactiveText: { color: c.textSecondary, fontWeight: '600', fontSize: 13 },
  });
