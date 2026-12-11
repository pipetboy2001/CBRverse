import { View, Text, FlatList, Pressable, StyleSheet, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryUpdatesQuery } from '../queries';
import { useAuth } from '../AuthContext';
import CoverImage from '../CoverImage';
import Skeleton from '../Skeleton';
import { SOURCES } from '../sources';
import { useThemedStyles, useTheme } from '../theme';

function RowSkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <>
      {Array.from({ length: 4 }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton style={styles.cover} />
          <View style={{ flex: 1 }}>
            <Skeleton style={styles.skeletonTitle} />
            <Skeleton style={styles.skeletonMeta} />
          </View>
        </View>
      ))}
    </>
  );
}

function NewComicsSection({ items, navigation, styles }) {
  if (!items.length) return null;
  return (
    <View style={styles.newComics}>
      <Text style={styles.sectionTitle}>Nuevos en el catálogo</Text>
      <FlatList
        data={items}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(i) => i.slug}
        contentContainerStyle={{ gap: 12 }}
        renderItem={({ item }) => (
          <Pressable
            style={styles.newComicCard}
            onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
          >
            <CoverImage uri={item.cover} style={styles.newComicCover} />
            <Text style={styles.newComicTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.newComicSource}>{SOURCES[item.source]?.label}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

export default function UpdatesScreen({ navigation }) {
  const { token } = useAuth();
  const { data, isLoading, isFetching, refetch } = useLibraryUpdatesQuery(token);
  const updates = data?.updates ?? [];
  const newComics = data?.newComics ?? [];
  const libraryCount = data?.libraryCount ?? 0;
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();

  const emptyText = libraryCount === 0
    ? 'Guardá series en tus listas (el marcador en la pantalla de la serie) para ver sus novedades acá.'
    : 'Sin novedades por ahora. Deslizá hacia abajo para revisar de nuevo.';

  return (
    <FlatList
      style={styles.container}
      data={updates}
      keyExtractor={(u) => u.slug}
      contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 16 }}
      refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={c.text} />}
      ListHeaderComponent={
        isLoading ? null : <NewComicsSection items={newComics} navigation={navigation} styles={styles} />
      }
      ListEmptyComponent={
        isLoading ? <RowSkeleton /> : <Text style={styles.empty}>{emptyText}</Text>
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.row}
          onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
        >
          <CoverImage uri={item.cover} style={styles.cover} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.meta}>
              {item.newCount} {item.newCount === 1 ? 'capítulo nuevo' : 'capítulos nuevos'}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40, lineHeight: 20, paddingHorizontal: 24 },
    row: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 12 },
    cover: { width: 56, height: 84, borderRadius: 6, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 15, fontWeight: '600' },
    meta: { color: c.primary, fontSize: 12, marginTop: 2, fontWeight: '600' },
    skeletonTitle: { height: 15, width: '70%', borderRadius: 4 },
    skeletonMeta: { height: 12, width: '45%', borderRadius: 4, marginTop: 6 },
    newComics: { marginBottom: 16 },
    sectionTitle: { color: c.text, fontSize: 15, fontWeight: '700', marginBottom: 10 },
    newComicCard: { width: 96 },
    newComicCover: { width: 96, height: 144, borderRadius: 6, backgroundColor: c.surfaceHigh },
    newComicTitle: { color: c.text, fontSize: 12, marginTop: 4 },
    newComicSource: { color: c.textMuted, fontSize: 11, marginTop: 1 },
  });
