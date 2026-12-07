import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { getCatalog } from '../api';

export default function CatalogScreen({ navigation }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (q, p) => {
    setLoading(true);
    try {
      const data = await getCatalog(q, p);
      if (p === 1) setItems(data.items);
      else setItems((prev) => [...prev, ...data.items]);
      setHasNext(data.hasNext);
      setPage(p);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    search('', 1);
  }, [search]);

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          placeholder="Buscar comics..."
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => search(query, 1)}
          returnKeyType="search"
        />
        <Pressable style={styles.libBtn} onPress={() => navigation.navigate('Library')}>
          <Text style={styles.libBtnText}>Mi biblioteca</Text>
        </Pressable>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.slug}
        numColumns={3}
        contentContainerStyle={{ padding: 8 }}
        onEndReached={() => {
          if (hasNext && !loading) search(query, page + 1);
        }}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
          >
            <Image source={{ uri: item.cover }} style={styles.cover} resizeMode="cover" />
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
          </Pressable>
        )}
        ListFooterComponent={loading ? <ActivityIndicator style={{ margin: 16 }} /> : null}
      />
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
  card: { flex: 1 / 3, padding: 6 },
  cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, backgroundColor: '#333' },
  title: { color: '#eee', fontSize: 11, marginTop: 4 },
});
