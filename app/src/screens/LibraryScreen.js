import { useEffect, useState } from 'react';
import { View, Text, Image, FlatList, Pressable, StyleSheet } from 'react-native';
import { getLibrary } from '../api';

export default function LibraryScreen({ navigation }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      getLibrary().then(setItems).catch((e) => console.warn(e));
    });
    return unsub;
  }, [navigation]);

  return (
    <FlatList
      style={styles.container}
      data={items}
      keyExtractor={(i) => i.slug}
      contentContainerStyle={{ padding: 12 }}
      ListEmptyComponent={
        <Text style={styles.empty}>Todavia no has leido nada. Busca un comic y empieza a leer.</Text>
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.row}
          onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
        >
          <Image source={{ uri: item.cover }} style={styles.cover} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.meta}>{item.readCount} capitulo(s) leido(s)</Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  empty: { color: '#777', textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'center' },
  cover: { width: 56, height: 84, borderRadius: 6, backgroundColor: '#333' },
  title: { color: '#eee', fontSize: 15, fontWeight: '600' },
  meta: { color: '#888', fontSize: 12, marginTop: 4 },
});
