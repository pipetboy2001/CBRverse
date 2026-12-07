import { useEffect, useState } from 'react';
import { View, Text, Image, FlatList, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { getSeries } from '../api';

export default function SeriesScreen({ route, navigation }) {
  const { slug, title } = route.params;
  const [series, setSeries] = useState(null);

  useEffect(() => {
    navigation.setOptions({ title });
    getSeries(slug).then(setSeries).catch((e) => console.warn(e));
  }, [slug]);

  if (!series) return <ActivityIndicator style={{ flex: 1 }} color="#fff" />;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={{ uri: series.cover }} style={styles.cover} />
        <Text style={styles.title}>{series.title}</Text>
      </View>
      <FlatList
        data={series.chapters}
        keyExtractor={(c) => c.slug}
        renderItem={({ item, index }) => (
          <Pressable
            style={styles.chapterRow}
            onPress={() =>
              navigation.navigate('Reader', {
                seriesSlug: series.slug,
                seriesTitle: series.title,
                cover: series.cover,
                chapters: series.chapters,
                index,
              })
            }
          >
            <Text style={styles.chapterTitle}>{item.title}</Text>
            <Text style={styles.chapterDate}>{item.date}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  header: { alignItems: 'center', padding: 16 },
  cover: { width: 140, height: 210, borderRadius: 8, backgroundColor: '#333' },
  title: { color: '#fff', fontSize: 18, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  chapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  chapterTitle: { color: '#eee', fontSize: 15 },
  chapterDate: { color: '#777', fontSize: 12 },
});
