import { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { getChapter, markRead } from '../api';

export default function ReaderScreen({ route, navigation }) {
  const { seriesSlug, seriesTitle, cover, chapters, index } = route.params;
  const chapter = chapters[index];
  const [images, setImages] = useState(null);
  const { width } = useWindowDimensions();

  useEffect(() => {
    navigation.setOptions({ title: chapter.title });
    let cancelled = false;
    setImages(null);
    getChapter(seriesSlug, chapter.slug).then((data) => {
      if (cancelled) return;
      setImages(data.images);
      markRead({
        seriesSlug,
        seriesTitle,
        cover,
        chapterSlug: chapter.slug,
        chapterTitle: chapter.title,
      }).catch((e) => console.warn(e));
    });
    return () => {
      cancelled = true;
    };
  }, [chapter.slug]);

  const goTo = (newIndex) => {
    navigation.setParams({ index: newIndex });
  };

  if (!images) return <ActivityIndicator style={{ flex: 1 }} color="#fff" />;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      {images.map((uri, i) => (
        <Image
          key={i}
          source={{ uri }}
          style={{ width, height: width * 1.5 }}
          resizeMode="contain"
        />
      ))}
      <View style={styles.navRow}>
        <Pressable
          disabled={index <= 0}
          onPress={() => goTo(index - 1)}
          style={[styles.navBtn, index <= 0 && styles.navBtnDisabled]}
        >
          <Text style={styles.navText}>Anterior</Text>
        </Pressable>
        <Pressable
          disabled={index >= chapters.length - 1}
          onPress={() => goTo(index + 1)}
          style={[styles.navBtn, index >= chapters.length - 1 && styles.navBtnDisabled]}
        >
          <Text style={styles.navText}>Siguiente</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, gap: 12 },
  navBtn: { flex: 1, backgroundColor: '#333', padding: 14, borderRadius: 8, alignItems: 'center' },
  navBtnDisabled: { opacity: 0.4 },
  navText: { color: '#fff', fontWeight: '600' },
});
