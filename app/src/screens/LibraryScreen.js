import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, Image, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryQuery } from '../queries';
import { useAuth } from '../AuthContext';
import { useThemedStyles, useTheme } from '../theme';

export default function LibraryScreen({ navigation }) {
  const { token, logout } = useAuth();
  const { data: items = [], isLoading, refetch } = useLibraryQuery(token);
  const insets = useSafeAreaInsets();
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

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
          <ActivityIndicator color={c.text} style={{ marginTop: 40 }} />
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

const makeStyles = (c) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: c.background },
  logout: { alignSelf: 'flex-end', padding: 8, marginBottom: 8 },
  logoutText: { color: c.danger },
  empty: { color: c.textMuted, textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'center' },
  cover: { width: 56, height: 84, borderRadius: 6, backgroundColor: c.surfaceHigh },
  title: { color: c.text, fontSize: 15, fontWeight: '600' },
  meta: { color: c.textMuted, fontSize: 12, marginTop: 4 },
});
