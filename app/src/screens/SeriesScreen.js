import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import CoverImage from '../CoverImage';
import {
  DEFAULT_LIST,
  nextUnread,
  sortLists,
  useSeriesQuery,
  useTagsQuery,
  useCreateTagMutation,
  useToggleTagSeriesMutation,
  useMarkReadMutation,
  useMarkUnreadMutation,
  useDownloadChapterMutation,
} from '../queries';
import { useAuth, storage } from '../AuthContext';
import { isLocal } from '../localComics';
import { isChapterDownloaded, deleteDownloadedChapter } from '../downloads';
import { loadLastChapterSlug } from '../readingProgress';
import { useThemedStyles, useTheme } from '../theme';

function AddToListModal({ visible, onClose, series }) {
  const { token } = useAuth();
  const { data } = useTagsQuery(token, series?.slug);
  const tags = sortLists(data ?? []);
  const createTag = useCreateTagMutation(token);
  const toggle = useToggleTagSeriesMutation(token);
  const [newTagName, setNewTagName] = useState('');
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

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
        <Text style={styles.modalTitle}>Guardar en listas</Text>
        <FlatList
          data={tags}
          keyExtractor={(t) => String(t.id)}
          style={{ maxHeight: 260 }}
          renderItem={({ item }) => (
            <Pressable
              style={styles.tagRow}
              onPress={() => toggle.mutate({ tagId: item.id, add: !item.hasSeries, series: seriesPayload })}
            >
              <Ionicons name={item.hasSeries ? 'checkbox' : 'square-outline'} size={22} color={c.primary} />
              <Text style={styles.tagName}>{item.name}</Text>
            </Pressable>
          )}
          ListEmptyComponent={<Text style={styles.modalEmpty}>Todavía no tienes listas.</Text>}
        />
        <View style={styles.newTagRow}>
          <TextInput
            style={styles.newTagInput}
            placeholder="Nueva lista..."
            placeholderTextColor={c.textMuted}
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

// Tap: toggle the default list, or pick lists when the series is also in others. Long press: always pick.
function BookmarkButton({ series, onOpenModal }) {
  const { token } = useAuth();
  const { data: tags, isSuccess } = useTagsQuery(token, series.slug);
  const createTag = useCreateTagMutation(token);
  const toggle = useToggleTagSeriesMutation(token);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const defaultTag = tags?.find((t) => t.name === DEFAULT_LIST);
  const inDefault = !!defaultTag?.hasSeries;
  const inOthers = !!tags?.some((t) => t.hasSeries && t.name !== DEFAULT_LIST);
  const saved = inDefault || inOthers;
  const busy = createTag.isPending || toggle.isPending;

  const toggleIn = (tag) =>
    toggle.mutate({
      tagId: tag.id,
      add: !inDefault,
      series: { seriesSlug: series.slug, seriesTitle: series.title, cover: series.cover },
    });
  const toggleDefault = () =>
    defaultTag ? toggleIn(defaultTag) : createTag.mutate(DEFAULT_LIST, { onSuccess: toggleIn });

  return (
    <Pressable
      style={[styles.addToListBtn, saved && { backgroundColor: c.primary }]}
      onPress={inOthers ? onOpenModal : toggleDefault}
      onLongPress={onOpenModal}
      disabled={!isSuccess || busy}
      accessibilityLabel={
        inOthers ? 'Guardado en tus listas, cambiar' : saved ? `Quitar de ${DEFAULT_LIST}` : `Guardar en ${DEFAULT_LIST}`
      }
      accessibilityHint="Mantén presionado para elegir otras listas"
    >
      {busy ? (
        <ActivityIndicator size="small" color={saved ? c.onPrimary : c.primary} />
      ) : (
        <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={saved ? c.onPrimary : c.primary} />
      )}
    </Pressable>
  );
}

// Status values used by the source site.
const STATUS = {
  ongoing: 'En emisión',
  completed: 'Finalizada',
  canceled: 'Cancelada',
  'on hold': 'En pausa',
  upcoming: 'Próximamente',
};
const spaced = (names) => names.replace(/\s*,\s*/g, ', ');

function SeriesHeader({ series, lastChapterSlug, onPressCta, onOpenModal }) {
  const [expanded, setExpanded] = useState(false);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const meta = [
    series.authors && { label: 'Guion', value: spaced(series.authors) },
    series.artists && { label: 'Dibujo', value: spaced(series.artists) },
    series.genres && { label: 'Editorial', value: spaced(series.genres) }, // the site files publishers under "genre"
  ].filter(Boolean);

  // El último capítulo abierto (aunque no esté terminado) pisa el cálculo por
  // leídos: si no, "Continuar" te manda al primer capítulo sin terminar de la
  // serie en vez de a donde realmente te quedaste.
  const readSet = new Set(series.readSlugs);
  const lastIndex = lastChapterSlug ? series.chapters.findIndex((ch) => ch.slug === lastChapterSlug) : -1;
  const resumingLast = lastIndex !== -1 && !readSet.has(series.chapters[lastIndex].slug);
  const nextIndex = resumingLast ? lastIndex : nextUnread(series);
  const allRead = nextIndex === -1;
  const hasStarted = resumingLast || series.readSlugs.length > 0;
  const ctaLabel = allRead
    ? 'Releer desde el inicio'
    : !hasStarted
      ? 'Empezar a leer'
      : `Continuar (#${nextIndex + 1} de ${series.chapters.length})`;
  const ctaIndex = allRead ? 0 : nextIndex;

  return (
    <View>
      {series.offline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={14} color={c.textMuted} />
          <Text style={styles.offlineBannerText}>Sin conexión: mostrando datos guardados</Text>
        </View>
      )}
      <View style={styles.topRow}>
        <CoverImage uri={series.cover} style={styles.cover} />
        <View style={styles.metaCol}>
          <Text style={styles.title}>{series.title}</Text>
          {meta.map((m) => (
            <Text key={m.label} style={styles.metaLine} numberOfLines={2}>
              <Text style={styles.metaLabel}>{m.label}: </Text>
              {m.value}
            </Text>
          ))}
          {series.status && (
            <View style={styles.status}>
              <Text style={styles.statusText}>{STATUS[series.status.toLowerCase()] ?? series.status}</Text>
            </View>
          )}
        </View>
      </View>

      {series.description && (
        <Pressable onPress={() => setExpanded((v) => !v)}>
          <Text style={styles.synopsis} numberOfLines={expanded ? undefined : 3}>
            {series.description}
          </Text>
          <Text style={styles.synopsisToggle}>{expanded ? 'Ver menos' : 'Ver más'}</Text>
        </Pressable>
      )}

      <View style={styles.actionsRow}>
        <Pressable style={styles.ctaBtn} onPress={() => onPressCta(ctaIndex)}>
          <Ionicons name="play" size={16} color={c.onPrimary} />
          <Text style={styles.ctaText}>{ctaLabel}</Text>
        </Pressable>
        {/* lists live in the account; a comic on this device would be broken elsewhere */}
        {!isLocal(series.slug) && <BookmarkButton series={series} onOpenModal={onOpenModal} />}
      </View>
    </View>
  );
}

// Descarga el capítulo para leerlo sin conexión (no aplica a cómics locales, ya están en el dispositivo).
function DownloadButton({ series, chapter }) {
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const queryClient = useQueryClient();
  const [downloaded, setDownloaded] = useState(() => isChapterDownloaded(series.slug, chapter.slug));
  const downloadMutation = useDownloadChapterMutation();

  if (isLocal(series.slug)) return null;

  const download = () => {
    downloadMutation.mutate(
      { series, chapter },
      {
        onSuccess: () => setDownloaded(true),
        onError: () => Alert.alert('No se pudo descargar', 'Revisa tu conexión e intenta de nuevo.'),
      }
    );
  };

  const remove = () => {
    Alert.alert('Borrar descarga', `¿Borrar "${chapter.title}" descargado?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          deleteDownloadedChapter(series.slug, chapter.slug);
          setDownloaded(false);
          queryClient.invalidateQueries({ queryKey: ['downloads'] });
        },
      },
    ]);
  };

  if (downloadMutation.isPending) {
    return (
      <View style={styles.checkBtn}>
        <ActivityIndicator size="small" color={c.primary} />
      </View>
    );
  }

  return (
    <Pressable hitSlop={10} onPress={downloaded ? remove : download} style={styles.checkBtn}>
      <Ionicons
        name={downloaded ? 'checkmark-done-circle' : 'download-outline'}
        size={22}
        color={downloaded ? c.primary : c.textMuted}
      />
    </Pressable>
  );
}

export default function SeriesScreen({ route, navigation }) {
  const { slug, title } = route.params;
  const { token } = useAuth();
  const { data: series, isLoading } = useSeriesQuery(slug, token);
  const markRead = useMarkReadMutation(token);
  const markUnread = useMarkUnreadMutation(token);
  const [modalVisible, setModalVisible] = useState(false);
  const [lastChapterSlug, setLastChapterSlug] = useState(null);
  const insets = useSafeAreaInsets();
  const headerShownRef = useRef(false);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

  useEffect(() => {
    navigation.setOptions({ title: '' });
  }, []);

  // Re-read on focus: comes back updated after reading a chapter (or part of one).
  useFocusEffect(
    useCallback(() => {
      loadLastChapterSlug(storage, slug).then(setLastChapterSlug);
    }, [slug])
  );

  if (isLoading || !series) return <ActivityIndicator style={{ flex: 1 }} color={c.text} />;

  const readSet = new Set(series.readSlugs);

  // El Reader guarda cuál es el último capítulo abierto (terminado o no); acá solo se lee.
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
            lastChapterSlug={lastChapterSlug}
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
              <DownloadButton series={series} chapter={item} />
              <Pressable hitSlop={10} onPress={() => toggleRead(item)} style={styles.checkBtn}>
                <Ionicons
                  name={isRead ? 'checkmark-circle' : 'checkmark-circle-outline'}
                  size={22}
                  color={isRead ? c.primary : c.textMuted}
                />
              </Pressable>
            </Pressable>
          );
        }}
      />
      {!isLocal(slug) && (
        <AddToListModal visible={modalVisible} onClose={() => setModalVisible(false)} series={series} />
      )}
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
  container: { flex: 1, backgroundColor: c.background },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  offlineBannerText: { color: c.textMuted, fontSize: 12 },
  topRow: { flexDirection: 'row', padding: 16, gap: 14 },
  cover: { width: 110, height: 165, borderRadius: 8, backgroundColor: c.surfaceHigh },
  metaCol: { flex: 1, justifyContent: 'center' },
  title: { color: c.text, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  metaLine: { color: c.textSecondary, fontSize: 12, marginTop: 2 },
  metaLabel: { color: c.textMuted },
  status: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.primary,
  },
  statusText: { color: c.primary, fontSize: 12, fontWeight: '700' },
  synopsis: { color: c.textSecondary, fontSize: 13, lineHeight: 18, paddingHorizontal: 16 },
  synopsisToggle: { color: c.primary, fontSize: 12, paddingHorizontal: 16, marginTop: 4, marginBottom: 4 },
  actionsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  ctaBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: c.onPrimary, fontWeight: '700' },
  addToListBtn: {
    width: 44,
    backgroundColor: c.surface,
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
    borderBottomColor: c.border,
  },
  chapterTitle: { color: c.text, fontSize: 15 },
  read: { color: c.textMuted },
  chapterDate: { color: c.textMuted, fontSize: 12, marginTop: 2 },
  checkBtn: { paddingLeft: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  modalSheet: {
    backgroundColor: c.surface,
    padding: 20,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalTitle: { color: c.text, fontSize: 18, fontWeight: '700', marginBottom: 12 },
  modalEmpty: { color: c.textMuted, paddingVertical: 12 },
  tagRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 10 },
  tagName: { color: c.text, fontSize: 15 },
  newTagRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  newTagInput: {
    flex: 1,
    backgroundColor: c.surfaceHigh,
    color: c.text,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  newTagBtn: { backgroundColor: c.primary, borderRadius: 8, justifyContent: 'center', paddingHorizontal: 14 },
  newTagBtnText: { color: c.onPrimary, fontWeight: '600' },
  modalClose: { marginTop: 16, alignItems: 'center', padding: 10 },
  modalCloseText: { color: c.primary, fontWeight: '600' },
});
