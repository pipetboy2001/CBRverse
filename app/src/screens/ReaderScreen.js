import { useEffect, useRef } from 'react';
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
import { useChapterQuery, useMarkReadMutation } from '../queries';
import { useAuth } from '../AuthContext';

export default function ReaderScreen({ route, navigation }) {
  const { seriesSlug, seriesTitle, cover, chapters, index } = route.params;
  const chapter = chapters[index];
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const { data, isLoading } = useChapterQuery(seriesSlug, chapter.slug);
  const markReadMutation = useMarkReadMutation(token);
  const markedRef = useRef(null);

  useEffect(() => {
    navigation.setOptions({ title: chapter.title });
  }, [chapter.title]);

  useEffect(() => {
    if (data && markedRef.current !== chapter.slug) {
      markedRef.current = chapter.slug;
      markReadMutation.mutate({
        seriesSlug,
        seriesTitle,
        cover,
        chapterSlug: chapter.slug,
        chapterTitle: chapter.title,
      });
    }
  }, [data, chapter.slug]);

  const goTo = (newIndex) => navigation.setParams({ index: newIndex });

  if (isLoading || !data) return <ActivityIndicator style={{ flex: 1 }} color="#fff" />;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      {data.images.map((uri, i) => (
        <Image key={i} source={{ uri }} style={{ width, height: width * 1.5 }} resizeMode="contain" />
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
