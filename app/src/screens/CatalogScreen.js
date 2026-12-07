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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCatalogQuery } from '../queries';
import Logo from '../Logo';

const TILE_TARGET_WIDTH = 150;
const TILE_MAX_WIDTH = 200;

export default function CatalogScreen({ navigation }) {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching } = useCatalogQuery(submittedQuery, page);
  const items = data?.items ?? [];
  const hasNext = data?.hasNext ?? false;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const numColumns = Math.max(2, Math.floor(width / TILE_TARGET_WIDTH));
  const tileWidth = Math.min(TILE_MAX_WIDTH, width / numColumns);

  const search = () => {
    setSubmittedQuery(query);
    setPage(1);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerRow}>
        <Logo size={26} />
      </View>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color="#9E9E9E" style={styles.searchIcon} />
        <TextInput
          style={styles.input}
          placeholder="Buscar comics..."
          placeholderTextColor="#9E9E9E"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          returnKeyType="search"
        />
      </View>

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#fff" />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.slug}
          key={numColumns}
          numColumns={numColumns}
          contentContainerStyle={{ padding: 8, paddingBottom: insets.bottom + 16, alignItems: 'center' }}
          columnWrapperStyle={{ justifyContent: 'flex-start' }}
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
          ListFooterComponent={
            <View style={styles.pager}>
              <Pressable
                disabled={page <= 1}
                onPress={() => setPage((p) => p - 1)}
                style={[styles.pagerBtn, page <= 1 && styles.pagerBtnDisabled]}
              >
                <Text style={styles.pagerText}>Anterior</Text>
              </Pressable>
              <Text style={styles.pagerLabel}>
                {isFetching ? <ActivityIndicator size="small" color="#888" /> : `Pagina ${page}`}
              </Text>
              <Pressable
                disabled={!hasNext}
                onPress={() => setPage((p) => p + 1)}
                style={[styles.pagerBtn, !hasNext && styles.pagerBtnDisabled]}
              >
                <Text style={styles.pagerText}>Siguiente</Text>
              </Pressable>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  headerRow: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  searchRow: { flexDirection: 'row', alignItems: 'center', padding: 8 },
  searchIcon: { position: 'absolute', left: 20, zIndex: 1 },
  input: {
    flex: 1,
    backgroundColor: '#222',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingLeft: 36,
    paddingVertical: 10,
  },
  card: { padding: 6 },
  cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, backgroundColor: '#333' },
  title: { color: '#eee', fontSize: 11, marginTop: 4 },
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 20,
    width: '100%',
  },
  pagerBtn: { backgroundColor: '#222', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  pagerBtnDisabled: { opacity: 0.4 },
  pagerText: { color: '#fff', fontWeight: '600' },
  pagerLabel: { color: '#999', minWidth: 90, textAlign: 'center' },
});
