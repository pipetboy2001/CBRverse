import { useEffect, useState } from 'react';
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
import { useSeriesQuery, useTagsQuery, useCreateTagMutation, useToggleTagSeriesMutation } from '../queries';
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

export default function SeriesScreen({ route, navigation }) {
  const { slug, title } = route.params;
  const { token } = useAuth();
  const { data: series, isLoading } = useSeriesQuery(slug, token);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title });
  }, [title]);

  if (isLoading || !series) return <ActivityIndicator style={{ flex: 1 }} color="#fff" />;

  const readSet = new Set(series.readSlugs);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={{ uri: series.cover }} style={styles.cover} />
        <Text style={styles.title}>{series.title}</Text>
        <Pressable style={styles.addToListBtn} onPress={() => setModalVisible(true)}>
          <Text style={styles.addToListText}>+ Agregar a lista</Text>
        </Pressable>
      </View>
      <FlatList
        data={series.chapters}
        keyExtractor={(c) => c.slug}
        renderItem={({ item, index }) => {
          const isRead = readSet.has(item.slug);
          return (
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
              <Text style={[styles.chapterTitle, isRead && styles.read]}>{item.title}</Text>
              <Text style={styles.chapterDate}>{item.date}</Text>
            </Pressable>
          );
        }}
      />
      <AddToListModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        series={series}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  header: { alignItems: 'center', padding: 16 },
  cover: { width: 140, height: 210, borderRadius: 8, backgroundColor: '#333' },
  title: { color: '#fff', fontSize: 18, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  addToListBtn: {
    marginTop: 10,
    backgroundColor: '#222',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  addToListText: { color: '#6cf', fontSize: 13 },
  chapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  chapterTitle: { color: '#eee', fontSize: 15 },
  read: { color: '#666' },
  chapterDate: { color: '#777', fontSize: 12 },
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
