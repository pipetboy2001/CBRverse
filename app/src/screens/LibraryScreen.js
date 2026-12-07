import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, Image, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryQuery } from '../queries';
import { useAuth } from '../AuthContext';

export default function LibraryScreen({ navigation }) {
  const { token, logout } = useAuth();
  const { data: items = [], isLoading, refetch } = useLibraryQuery(token);
  const insets = useSafeAreaInsets();

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  return (
    <FlatList
      style={styles.container}
      data={items}
      keyExtractor={(i) => i.slug}
      contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 16 }}
      ListHeaderComponent={
        <Pressable onPress={logout} style={styles.logout}>
          <Text style={styles.logoutText}>Cerrar sesion</Text>
        </Pressable>
      }
      ListEmptyComponent={
        isLoading ? (
          <ActivityIndicator color="#fff" style={{ marginTop: 40 }} />
        ) : (
          <Text style={styles.empty}>Todavia no has leido nada. Busca un comic y empieza a leer.</Text>
        )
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
  logout: { alignSelf: 'flex-end', padding: 8, marginBottom: 8 },
  logoutText: { color: '#f66' },
  empty: { color: '#777', textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'center' },
  cover: { width: 56, height: 84, borderRadius: 6, backgroundColor: '#333' },
  title: { color: '#eee', fontSize: 15, fontWeight: '600' },
  meta: { color: '#888', fontSize: 12, marginTop: 4 },
});
