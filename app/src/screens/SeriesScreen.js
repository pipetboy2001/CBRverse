import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  useSeriesQuery,
  useTagsQuery,
  useCreateTagMutation,
  useToggleTagSeriesMutation,
  useMarkReadMutation,
  useMarkUnreadMutation,
} from '../queries';
import { useAuth } from '../AuthContext';

function AddToListModal({ visible, onClose, series }) {
  const { token } = useAuth();
  const { data: tags = [] } = useTagsQuery(token, series?.slug);
  const createTag = useCreateTagMutation(token);
  const toggle = useToggleTagSeriesMutation(token);
  const [newTagName, setNewTagName] = useState('');

  const seriesPayload = { seriesSlug: series?.slug, seriesTitle: series?.title, cover: series?.cover };

  const createAndAdd = () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    createTag.mutate(trimmed, {
      onSuccess: (tag) => {
        setNewTagName('');
        toggle.mutate({ tagId: tag.id, add: true, series: seriesPayload });
      },
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <View style={styles.modalSheet}>
        <Text style={styles.modalTitle}>Agregar a lista</Text>
        <FlatList
          data={tags}
          keyExtractor={(t) => String(t.id)}
          style={{ maxHeight: 260 }}
          renderItem={({ item }) => (
            <Pressable
              style={styles.tagRow}
              onPress={() => toggle.mutate({ tagId: item.id, add: !item.hasSeries, series: seriesPayload })}
            >
              <Text style={styles.tagCheckbox}>{item.hasSeries ? '[x]' : '[ ]'}</Text>
              <Text style={styles.tagName}>{item.name}</Text>
            </Pressable>
          )}
          ListEmptyComponent={<Text style={styles.modalEmpty}>Todavia no tenes listas.</Text>}
        />
        <View style={styles.newTagRow}>
          <TextInput
            style={styles.newTagInput}
            placeholder="Nueva lista..."
            placeholderTextColor="#777"
            value={newTagName}
            onChangeText={setNewTagName}
            onSubmitEditing={createAndAdd}
            returnKeyType="done"
          />
          <Pressable style={styles.newTagBtn} onPress={createAndAdd}>
            <Text style={styles.newTagBtnText}>Crear</Text>
          </Pressable>
        </View>
        <Pressable style={styles.modalClose} onPress={onClose}>
          <Text style={styles.modalCloseText}>Listo</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

function SeriesHeader({ series, readSet, onPressCta, onOpenModal }) {
  const [expanded, setExpanded] = useState(false);
  const meta = [
    series.authors && { label: 'Autor(es)', value: series.authors },
    series.artists && { label: 'Artista(s)', value: series.artists },
    series.genres && { label: 'Genero(s)', value: series.genres },
    series.status && { label: 'Estado', value: series.status },
  ].filter(Boolean);

  const nextIndex = series.chapters.findIndex((c) => !readSet.has(c.slug));
  const allRead = nextIndex === -1;
  const ctaLabel = allRead
    ? 'Releer desde el inicio'
    : nextIndex === 0
      ? 'Empezar a leer'
      : `Continuar (#${nextIndex + 1} de ${series.chapters.length})`;
  const ctaIndex = allRead ? 0 : nextIndex;

  return (
    <View>
      <View style={styles.topRow}>
        <Image source={{ uri: series.cover }} style={styles.cover} />
        <View style={styles.metaCol}>
          <Text style={styles.title}>{series.title}</Text>
          {meta.map((m) => (
            <Text key={m.label} style={styles.metaLine} numberOfLines={2}>
              <Text style={styles.metaLabel}>{m.label}: </Text>
              {m.value}
            </Text>
          ))}
        </View>
      </View>

      {series.description && (
        <Pressable onPress={() => setExpanded((v) => !v)}>
          <Text style={styles.synopsis} numberOfLines={expanded ? undefined : 3}>
            {series.description}
          </Text>
          <Text style={styles.synopsisToggle}>{expanded ? 'Ver menos' : 'Ver mas'}</Text>
        </Pressable>
      )}

      <View style={styles.actionsRow}>
        <Pressable style={styles.ctaBtn} onPress={() => onPressCta(ctaIndex)}>
          <Ionicons name="play" size={16} color="#fff" />
          <Text style={styles.ctaText}>{ctaLabel}</Text>
        </Pressable>
        <Pressable style={styles.addToListBtn} onPress={onOpenModal}>
          <Ionicons name="bookmark-outline" size={16} color="#6cf" />
        </Pressable>
      </View>
    </View>
  );
}

export default function SeriesScreen({ route, navigation }) {
  const { slug, title } = route.params;
  const { token } = useAuth();
  const { data: series, isLoading } = useSeriesQuery(slug, token);
  const markRead = useMarkReadMutation(token);
  const markUnread = useMarkUnreadMutation(token);
  const [modalVisible, setModalVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const headerShownRef = useRef(false);

  useEffect(() => {
    navigation.setOptions({ title: '' });
  }, []);

  if (isLoading || !series) return <ActivityIndicator style={{ flex: 1 }} color="#fff" />;

  const readSet = new Set(series.readSlugs);

  const openChapter = (index) =>
    navigation.navigate('Reader', {
      seriesSlug: series.slug,
      seriesTitle: series.title,
      cover: series.cover,
      chapters: series.chapters,
      index,
    });

  const onScroll = (e) => {
    const shouldShow = e.nativeEvent.contentOffset.y > 180;
    if (shouldShow !== headerShownRef.current) {
      headerShownRef.current = shouldShow;
      navigation.setOptions({ title: shouldShow ? series.title : '' });
    }
  };

  const toggleRead = (chapter) => {
    if (readSet.has(chapter.slug)) {
      markUnread.mutate({ seriesSlug: series.slug, chapterSlug: chapter.slug });
    } else {
      markRead.mutate({
        seriesSlug: series.slug,
        seriesTitle: series.title,
        cover: series.cover,
        chapterSlug: chapter.slug,
        chapterTitle: chapter.title,
      });
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={series.chapters}
        keyExtractor={(c) => c.slug}
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        ListHeaderComponent={
          <SeriesHeader
            series={series}
            readSet={readSet}
            onPressCta={openChapter}
            onOpenModal={() => setModalVisible(true)}
          />
        }
        renderItem={({ item, index }) => {
          const isRead = readSet.has(item.slug);
          return (
            <Pressable style={styles.chapterRow} onPress={() => openChapter(index)}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.chapterTitle, isRead && styles.read]}>{item.title}</Text>
                <Text style={styles.chapterDate}>{item.date}</Text>
              </View>
              <Pressable hitSlop={10} onPress={() => toggleRead(item)} style={styles.checkBtn}>
                <Ionicons
                  name={isRead ? 'checkmark-circle' : 'checkmark-circle-outline'}
                  size={22}
                  color={isRead ? '#3673f5' : '#555'}
                />
              </Pressable>
            </Pressable>
          );
        }}
      />
      <AddToListModal visible={modalVisible} onClose={() => setModalVisible(false)} series={series} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  topRow: { flexDirection: 'row', padding: 16, gap: 14 },
  cover: { width: 110, height: 165, borderRadius: 8, backgroundColor: '#333' },
  metaCol: { flex: 1, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 6 },
  metaLine: { color: '#bbb', fontSize: 12, marginTop: 2 },
  metaLabel: { color: '#888' },
  synopsis: { color: '#ccc', fontSize: 13, lineHeight: 18, paddingHorizontal: 16 },
  synopsisToggle: { color: '#6cf', fontSize: 12, paddingHorizontal: 16, marginTop: 4, marginBottom: 4 },
  actionsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  ctaBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#3673f5',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: '#fff', fontWeight: '700' },
  addToListBtn: {
    width: 44,
    backgroundColor: '#222',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  chapterTitle: { color: '#eee', fontSize: 15 },
  read: { color: '#666' },
  chapterDate: { color: '#777', fontSize: 12, marginTop: 2 },
  checkBtn: { paddingLeft: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: {
    backgroundColor: '#1a1a1a',
    padding: 20,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 12 },
  modalEmpty: { color: '#777', paddingVertical: 12 },
  tagRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 10 },
  tagCheckbox: { color: '#6cf', fontSize: 15, width: 28 },
  tagName: { color: '#eee', fontSize: 15 },
  newTagRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  newTagInput: {
    flex: 1,
    backgroundColor: '#222',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  newTagBtn: { backgroundColor: '#3673f5', borderRadius: 8, justifyContent: 'center', paddingHorizontal: 14 },
  newTagBtnText: { color: '#fff', fontWeight: '600' },
  modalClose: { marginTop: 16, alignItems: 'center', padding: 10 },
  modalCloseText: { color: '#6cf', fontWeight: '600' },
});
