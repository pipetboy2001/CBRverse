import { Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useThemedStyles } from './theme';

// Horizontal single-choice chips. items: [{ key, label, count? }]
export default function Chips({ items, value, onChange }) {
  const s = useThemedStyles(makeStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={s.scroll}
      contentContainerStyle={s.content}
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            style={[s.chip, active && s.chipActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[s.text, active && s.textActive]}>{item.label}</Text>
            {item.count != null && <Text style={[s.count, active && s.textActive]}>{item.count}</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    content: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.primary },
    text: { color: c.textSecondary, fontWeight: '600', fontSize: 14 },
    textActive: { color: c.onPrimary },
    count: { color: c.textMuted, fontSize: 12, fontWeight: '600' },
  });
