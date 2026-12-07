import { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useChapterQuery, useMarkReadMutation } from '../queries';
import { useAuth } from '../AuthContext';

export default function ReaderScreen({ route, navigation }) {
  const { seriesSlug, seriesTitle, cover, chapters, index } = route.params;
  const chapter = chapters[index];
  const { token } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { data, isLoading } = useChapterQuery(seriesSlug, chapter.slug);
  const markReadMutation = useMarkReadMutation(token);
  const markedRef = useRef(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (data && markedRef.current !== chapter.slug) {
      markedRef.current = chapter.slug;
      setCurrentPage(1);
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

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length) setCurrentPage(viewableItems[0].index + 1);
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;

  if (isLoading || !data) return <ActivityIndicator style={{ flex: 1 }} color="#fff" />;

  return (
    <View style={styles.container}>
      <StatusBar hidden={!controlsVisible} />
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setControlsVisible((v) => !v)}>
        <FlatList
          data={data.images}
          keyExtractor={(_, i) => String(i)}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          renderItem={({ item }) => (
            <Image source={{ uri: item }} style={{ width, height: width * 1.5 }} resizeMode="contain" />
          )}
          ListFooterComponent={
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
          }
        />
      </Pressable>

      {controlsVisible && (
        <>
          <View style={[styles.topBar, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
            <Pressable onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={10}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </Pressable>
            <Text style={styles.topTitle} numberOfLines={1}>
              {chapter.title}
            </Text>
          </View>
          <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
            <Text style={styles.pageIndicator}>
              Pagina {currentPage} de {data.images.length}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, gap: 12 },
  navBtn: { flex: 1, backgroundColor: '#333', padding: 14, borderRadius: 8, alignItems: 'center' },
  navBtnDisabled: { opacity: 0.4 },
  navText: { color: '#fff', fontWeight: '600' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  backBtn: { padding: 6, marginRight: 8 },
  topTitle: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingTop: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  pageIndicator: { color: '#fff', fontSize: 13 },
});
