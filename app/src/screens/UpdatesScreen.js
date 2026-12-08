import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryUpdatesQuery } from '../queries';
import { useAuth } from '../AuthContext';
import CoverImage from '../CoverImage';
import { useThemedStyles, useTheme } from '../theme';

export default function UpdatesScreen({ navigation }) {
  const { token } = useAuth();
  const { data, isLoading, isFetching, refetch } = useLibraryUpdatesQuery(token);
  const updates = data?.updates ?? [];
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
      ListEmptyComponent={
        isLoading ? (
          <ActivityIndicator color={c.text} style={{ marginTop: 40 }} />
        ) : (
          <Text style={styles.empty}>{emptyText}</Text>
        )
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
  });
