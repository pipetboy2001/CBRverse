import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import CoverImage, { CoverBackdrop } from './CoverImage';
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

// value: de 0 a 1.
export function ProgressBar({ value, color, trackColor }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={[s.track, { backgroundColor: trackColor }]}>
      <View style={[s.fill, { width: `${value * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

// Avance de lectura de un número. Lo guardado por versiones anteriores no tiene total, y no lleva barra.
export function ReadingBar({ progress, ...colors }) {
  return progress?.total ? <ProgressBar value={(progress.page + 1) / progress.total} {...colors} /> : null;
}

export const pageLabel = ({ page, total }) => `Página ${page + 1}${total ? ` de ${total}` : ''}`;
const issueOf = (item) => item.series && issueLabel(item.series.chapters[item.index].title);

const pressProps = (item, resume, openSeries) => {
  const issue = issueOf(item);
  return {
    onPress: () => resume(item),
    onLongPress: () => openSeries(item),
    accessibilityRole: 'button',
    accessibilityLabel: issue
      ? [`Seguir ${item.title}`, issue, item.progress && pageLabel(item.progress)].filter(Boolean).join(', ')
      : item.title,
    accessibilityHint: 'Mantén presionado para ver la serie',
  };
};

// Lo último que se leyó, en grande.
function Hero({ item, ...press }) {
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const issue = issueOf(item);
  return (
    <Pressable style={s.hero} {...press}>
      <CoverBackdrop uri={item.cover} />
      <CoverImage uri={item.cover} style={s.heroCover} />
      <View style={s.heroInfo}>
        <NewBadge count={item.newCount} />
        <Text style={s.heroTitle} numberOfLines={3}>
          {item.title}
        </Text>
        {issue ? (
          <>
            <Text style={s.heroText} numberOfLines={1}>
              {issue}
            </Text>
            {item.progress && <Text style={s.heroText}>{pageLabel(item.progress)}</Text>}
            <ReadingBar progress={item.progress} color="#fff" trackColor="rgba(255, 255, 255, 0.3)" />
            <View style={s.heroBtn}>
              <Ionicons name="play" size={14} color={c.onPrimary} />
              <Text style={s.heroBtnText}>{item.progress ? 'Continuar' : 'Leer'}</Text>
            </View>
          </>
        ) : (
          <ActivityIndicator size="small" color="#fff" style={s.loading} />
        )}
      </View>
    </Pressable>
  );
}

// Parte de arriba de Biblioteca: tocar sigue leyendo donde quedó; mantener presionado abre la serie.
export default function ContinueReading({ navigation }) {
  const items = useContinueReading();
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  if (!items.length) return null;
  const [current, ...rest] = items;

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
      <Hero key={current.slug} item={current} {...pressProps(current, resume, openSeries)} />
      <FlatList
        horizontal
        data={rest}
        keyExtractor={(i) => i.slug}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={rest.length > 0 && s.row}
        renderItem={({ item }) => {
          const next = issueOf(item);
          return (
            <Pressable style={s.card} {...pressProps(item, resume, openSeries)}>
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
                <ReadingBar progress={item.progress} color={c.primary} trackColor={c.surfaceHigh} />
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
    hero: { flexDirection: 'row', gap: 14, marginHorizontal: 12, padding: 14, borderRadius: 16, overflow: 'hidden', backgroundColor: '#222' },
    heroCover: { width: 116, height: 174, borderRadius: 8, backgroundColor: '#333' },
    heroInfo: { flex: 1, justifyContent: 'center', gap: 6 },
    heroTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
    heroText: { color: '#e4e4e8', fontSize: 14 },
    heroBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      marginTop: 6,
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: 20,
      backgroundColor: c.primary,
    },
    heroBtnText: { color: c.onPrimary, fontSize: 14, fontWeight: '700' },
    track: { height: 4, borderRadius: 2, overflow: 'hidden' },
    fill: { height: '100%' },
    row: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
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
