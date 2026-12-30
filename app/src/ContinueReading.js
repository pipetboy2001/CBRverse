import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import CoverImage from './CoverImage';
import { issueLabel } from './issueLabels';
import { useContinueReading } from './useSavedSeries';
import { useTheme, useThemedStyles } from './theme';

export function NewBadge({ count, style }) {
  const s = useThemedStyles(makeStyles);
  if (!count) return null;
  return (
    <View style={[s.badge, style]}>
      <Text style={s.badgeText}>
        {count} {count === 1 ? 'nuevo' : 'nuevos'}
      </Text>
    </View>
  );
}

// Fila de Biblioteca: tocar sigue leyendo donde quedó; mantener presionado abre la serie.
export default function ContinueReading({ navigation }) {
  const items = useContinueReading();
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  if (!items.length) return null;

  const openSeries = (item) => navigation.navigate('Series', { slug: item.slug, title: item.title });
  const resume = (item) =>
    item.series
      ? navigation.navigate('Reader', {
          seriesSlug: item.slug,
          seriesTitle: item.series.title,
          cover: item.series.cover,
          chapters: item.series.chapters,
          index: item.index,
        })
      : openSeries(item);

  return (
    <View>
      <Text style={s.heading}>Seguir leyendo</Text>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(i) => i.slug}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.row}
        renderItem={({ item }) => {
          const next = item.series && issueLabel(item.series.chapters[item.index].title);
          return (
            <Pressable
              style={s.card}
              onPress={() => resume(item)}
              onLongPress={() => openSeries(item)}
              accessibilityRole="button"
              accessibilityLabel={next ? `Seguir ${item.title}, ${next}` : item.title}
              accessibilityHint="Mantén presionado para ver la serie"
            >
              <CoverImage uri={item.cover} style={s.cover} />
              <View style={s.info}>
                <Text style={s.title} numberOfLines={2}>
                  {item.title}
                </Text>
                {next ? (
                  <View style={s.next}>
                    <Ionicons name="play" size={12} color={c.primary} />
                    <Text style={s.nextText} numberOfLines={1}>
                      {next}
                    </Text>
                  </View>
                ) : (
                  <ActivityIndicator size="small" color={c.textMuted} style={s.loading} />
                )}
                <NewBadge count={item.newCount} />
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    heading: { color: c.text, fontSize: 15, fontWeight: '700', marginHorizontal: 12, marginTop: 12, marginBottom: 8 },
    row: { paddingHorizontal: 12, gap: 10 },
    card: { flexDirection: 'row', gap: 10, width: 210, padding: 8, borderRadius: 12, backgroundColor: c.surface },
    cover: { width: 52, height: 78, borderRadius: 6, backgroundColor: c.surfaceHigh },
    info: { flex: 1, justifyContent: 'center', gap: 4 },
    title: { color: c.text, fontSize: 13, fontWeight: '600' },
    next: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    nextText: { flex: 1, color: c.primary, fontSize: 13, fontWeight: '700' },
    loading: { alignSelf: 'flex-start' },
    badge: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: c.primary },
    badgeText: { color: c.onPrimary, fontSize: 11, fontWeight: '700' },
  });
