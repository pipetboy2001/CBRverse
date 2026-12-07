import { useEffect } from 'react';
import { View, Text, Image, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../AuthContext';
import { useTagDetailQuery, useToggleTagSeriesMutation } from '../queries';
import { useThemedStyles, useTheme } from '../theme';

export default function TagDetailScreen({ route, navigation }) {
  const { tagId, name } = route.params;
  const { token } = useAuth();
  const { data: tag, isLoading } = useTagDetailQuery(token, tagId);
  const toggle = useToggleTagSeriesMutation(token);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

  useEffect(() => {
    navigation.setOptions({ title: name });
  }, [name]);

  if (isLoading || !tag) return <ActivityIndicator style={{ flex: 1 }} color={c.text} />;

  return (
    <FlatList
      style={styles.container}
      data={tag.series}
      keyExtractor={(s) => s.slug}
      contentContainerStyle={{ padding: 12 }}
      ListEmptyComponent={
        <Text style={styles.empty}>Todavia no agregaste nada a esta lista. Abri un comic y usa "Agregar a lista".</Text>
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.row}
          onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
        >
          <Image source={{ uri: item.cover }} style={styles.cover} />
          <Text style={styles.title}>{item.title}</Text>
          <Pressable
            onPress={() => toggle.mutate({ tagId, add: false, series: { seriesSlug: item.slug } })}
            hitSlop={10}
          >
            <Text style={styles.remove}>Quitar</Text>
          </Pressable>
        </Pressable>
      )}
    />
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: c.background },
  empty: { color: c.textMuted, textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'center' },
  cover: { width: 56, height: 84, borderRadius: 6, backgroundColor: c.surfaceHigh },
  title: { color: c.text, fontSize: 15, fontWeight: '600', flex: 1 },
  remove: { color: c.danger, fontSize: 13 },
});
