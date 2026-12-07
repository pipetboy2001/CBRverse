import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useCatalogQuery } from '../queries';

const TILE_TARGET_WIDTH = 150;
const TILE_MAX_WIDTH = 200;

export default function CatalogScreen({ navigation }) {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } =
    useCatalogQuery(submittedQuery);
  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const { width } = useWindowDimensions();
  const numColumns = Math.max(2, Math.floor(width / TILE_TARGET_WIDTH));
  const tileWidth = Math.min(TILE_MAX_WIDTH, width / numColumns);

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          placeholder="Buscar comics..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => setSubmittedQuery(query)}
          returnKeyType="search"
        />
        <Pressable style={styles.libBtn} onPress={() => navigation.navigate('Library')}>
          <Text style={styles.libBtnText}>Mi biblioteca</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#fff" />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.slug}
          key={numColumns}
          numColumns={numColumns}
          contentContainerStyle={{ padding: 8, alignItems: 'center' }}
          columnWrapperStyle={{ justifyContent: 'flex-start' }}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => (
            <Pressable
              style={[styles.card, { width: tileWidth }]}
              onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
            >
              <Image source={{ uri: item.cover }} style={styles.cover} resizeMode="cover" />
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
            </Pressable>
          )}
          ListFooterComponent={isFetchingNextPage ? <ActivityIndicator style={{ margin: 16 }} /> : null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  searchRow: { flexDirection: 'row', padding: 8, gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#222',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  libBtn: { justifyContent: 'center', paddingHorizontal: 10 },
  libBtnText: { color: '#6cf' },
  card: { padding: 6 },
  cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, backgroundColor: '#333' },
  title: { color: '#eee', fontSize: 11, marginTop: 4 },
});
