import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import CoverImage, { CoverBackdrop } from '../CoverImage';
import { ReadingBar, pageLabel } from '../ContinueReading';
import OptionMenu, { measureMenuTop } from '../OptionMenu';
import Skeleton from '../Skeleton';
import {
  DEFAULT_LIST,
  resumeIndex,
  sortLists,
  useSeriesQuery,
  useTagsQuery,
  useCreateTagMutation,
  useToggleTagSeriesMutation,
  useMarkReadMutation,
  useMarkUnreadMutation,
  downloadQueue,
  useDownloadItem,
  useDownloadItems,
  useDownloadedSlugs,
} from '../queries';
import { useAuth, storage } from '../AuthContext';
import { isLocal } from '../localComics';
import { issueLabel, releaseLabel } from '../issueLabels';
import { pageProgressQuery, useStartFollowing } from '../useSavedSeries';
import { deleteDownloadedChapter } from '../downloads';
import { downloadOptions, downloadPercent } from '../downloadQueue';
import { loadLastChapterSlug } from '../readingProgress';
import { tapFeedback, successFeedback } from '../haptics';
import { useThemedStyles, useTheme } from '../theme';

function AddToListModal({ visible, onClose, series }) {
  const { token } = useAuth();
  const { data } = useTagsQuery(token, series?.slug);
  const tags = sortLists(data ?? []);
  const createTag = useCreateTagMutation(token);
  const toggle = useToggleTagSeriesMutation(token);
  const startFollowing = useStartFollowing();
  const [newTagName, setNewTagName] = useState('');
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const seriesPayload = { seriesSlug: series?.slug, seriesTitle: series?.title, cover: series?.cover };
  const setInList = (tagId, add) => {
    if (add && !tags.some((t) => t.hasSeries)) startFollowing(series);
    toggle.mutate({ tagId, add, series: seriesPayload });
  };

  const createAndAdd = () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    createTag.mutate(trimmed, {
      onSuccess: (tag) => {
        setNewTagName('');
        setInList(tag.id, true);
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
              onPress={() => setInList(item.id, !item.hasSeries)}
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
  const startFollowing = useStartFollowing();
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const defaultTag = tags?.find((t) => t.name === DEFAULT_LIST);
  const inDefault = !!defaultTag?.hasSeries;
  const inOthers = !!tags?.some((t) => t.hasSeries && t.name !== DEFAULT_LIST);
  const saved = inDefault || inOthers;
  const busy = createTag.isPending || toggle.isPending;

  const toggleIn = (tag) => {
    tapFeedback();
    if (!saved) startFollowing(series);
    toggle.mutate({
      tagId: tag.id,
      add: !inDefault,
      series: { seriesSlug: series.slug, seriesTitle: series.title, cover: series.cover },
    });
  };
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

function SeriesHeader({
  series,
  lastChapterSlug,
  onPressCta,
  onOpenModal,
}) {
  const [expanded, setExpanded] = useState(false);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const meta = [
    series.authors && { label: 'Guion', value: spaced(series.authors) },
    series.artists && { label: 'Dibujo', value: spaced(series.artists) },
    series.genres && { label: 'Editorial', value: spaced(series.genres) }, // the site files publishers under "genre"
  ].filter(Boolean);

  const nextIndex = resumeIndex(series, lastChapterSlug);
  const allRead = nextIndex === -1;
  const next = series.chapters[nextIndex];
  const { data: progress } = useQuery(pageProgressQuery(series.slug, next?.slug));
  const readCount = series.chapters.filter((ch) => series.readSlugs.includes(ch.slug)).length;
  const hasStarted = series.readSlugs.length > 0 || next?.slug === lastChapterSlug;
  const ctaLabel = allRead
    ? 'Releer desde el inicio'
    : !hasStarted
      ? 'Empezar a leer'
      : `Continuar ${issueLabel(next.title)}`;
  const ctaIndex = allRead ? 0 : nextIndex;

  return (
    <View>
      {series.readsUnknown && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={14} color={c.textMuted} />
          <Text style={styles.offlineBannerText}>
            {series.offline ? 'Sin conexión: mostrando datos guardados' : 'No se pudo cargar qué números ya leíste'}
          </Text>
        </View>
      )}
      <View style={styles.hero}>
        <CoverBackdrop uri={series.cover} />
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
            {readCount > 0 && (
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Leídos: </Text>
                {readCount} de {series.chapters.length}
              </Text>
            )}
            {series.status && (
              <View style={styles.status}>
                <Text style={styles.statusText}>{STATUS[series.status.toLowerCase()] ?? series.status}</Text>
              </View>
            )}
          </View>
        </View>

        {progress && (
          <View style={styles.heroProgress}>
            <Text style={styles.heroProgressText}>{pageLabel(progress)}</Text>
            <ReadingBar progress={progress} color="#fff" trackColor="rgba(255, 255, 255, 0.3)" />
          </View>
        )}

        <View style={styles.actionsRow}>
          <Pressable style={styles.ctaBtn} onPress={() => onPressCta(ctaIndex)}>
            <Ionicons name="play" size={16} color={c.onPrimary} />
            <Text style={styles.ctaText} numberOfLines={1}>
              {ctaLabel}
            </Text>
          </Pressable>
          {/* lists live in the account; a comic on this device would be broken elsewhere */}
          {!isLocal(series.slug) && <BookmarkButton series={series} onOpenModal={onOpenModal} />}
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

      <SeriesDownloads slug={series.slug} />
    </View>
  );
}

// Lo que se está descargando de esta serie, con su botón para cancelar o reintentar.
function SeriesDownloads({ slug }) {
  const styles = useThemedStyles(makeStyles);
  const items = useDownloadItems().filter((i) => i.series.slug === slug);
  if (!items.length) return null;
  const current = items.find((i) => i.status === 'downloading');
  const queued = items.filter((i) => i.status === 'queued').length;
  const failed = items.length - queued - (current ? 1 : 0);
  const busy = current || queued > 0;
  const text = [
    current && `Descargando ${issueLabel(current.chapter.title)}: ${downloadPercent(current)}%`,
    queued > 0 && `${queued} en cola`,
    failed > 0 && `${failed} sin descargar`,
  ];
  return (
    <View style={styles.downloads}>
      <Text style={styles.downloadsText} numberOfLines={2}>
        {text.filter(Boolean).join(' · ')}
      </Text>
      <Pressable
        hitSlop={10}
        onPress={() => (busy ? downloadQueue.cancelSeries(slug) : downloadQueue.retryFailed())}
        accessibilityRole="button"
      >
        <Text style={styles.downloadsAction}>{busy ? 'Cancelar' : 'Reintentar'}</Text>
      </Pressable>
    </View>
  );
}

function DownloadMenuButton({ onOpen }) {
  const ref = useRef(null);
  const { colors: c } = useTheme();
  return (
    <Pressable
      ref={ref}
      onPress={() => measureMenuTop(ref, onOpen)}
      hitSlop={10}
      style={{ padding: 6 }}
      accessibilityRole="button"
      accessibilityLabel="Descargar varios"
    >
      <Ionicons name="download-outline" size={24} color={c.text} />
    </Pressable>
  );
}

// Descarga el capítulo para leerlo sin conexión (no aplica a cómics locales, ya están en el dispositivo).
function DownloadButton({ series, chapter, downloaded }) {
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const queryClient = useQueryClient();
  const item = useDownloadItem(series.slug, chapter.slug);

  if (isLocal(series.slug)) return null;

  const download = () => {
    tapFeedback();
    downloadQueue.add(series, [chapter]);
  };

  const remove = () => {
    Alert.alert('Borrar descarga', `¿Borrar "${chapter.title}" descargado?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: () => {
          deleteDownloadedChapter(series.slug, chapter.slug);
          queryClient.invalidateQueries({ queryKey: ['downloads'] });
        },
      },
    ]);
  };

  const cancel = () =>
    Alert.alert('Cancelar descarga', `¿Dejar de descargar "${chapter.title}"?`, [
      { text: 'Seguir', style: 'cancel' },
      { text: 'Cancelar descarga', style: 'destructive', onPress: () => downloadQueue.cancel(item.id) },
    ]);

  if (item?.status === 'downloading') {
    return (
      <Pressable
        hitSlop={10}
        onPress={cancel}
        style={[styles.checkBtn, styles.downloadProgress]}
        accessibilityLabel={`Descargando, ${downloadPercent(item)}%. Cancelar`}
      >
        <Text style={styles.downloadProgressText}>{downloadPercent(item)}%</Text>
      </Pressable>
    );
  }
  if (item) {
    const failed = item.status === 'failed';
    return (
      <Pressable
        hitSlop={10}
        onPress={failed ? download : () => downloadQueue.cancel(item.id)}
        style={styles.checkBtn}
        accessibilityLabel={failed ? 'No se pudo descargar, reintentar' : 'En cola, cancelar'}
      >
        <Ionicons
          name={failed ? 'alert-circle-outline' : 'time-outline'}
          size={22}
          color={failed ? c.danger : c.primary}
        />
      </Pressable>
    );
  }

  return (
    <Pressable
      hitSlop={10}
      onPress={downloaded ? remove : download}
      style={styles.checkBtn}
      accessibilityLabel={downloaded ? 'Descargado, borrar' : 'Descargar'}
    >
      <Ionicons
        name={downloaded ? 'checkmark-done-circle' : 'download-outline'}
        size={22}
        color={downloaded ? c.primary : c.textMuted}
      />
    </Pressable>
  );
}

function ChapterRow({ series, chapter, isRead, downloaded, onOpen, onToggleRead }) {
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { data: progress } = useQuery(pageProgressQuery(series.slug, chapter.slug));
  // Los cómics locales traen en date la cantidad de páginas, que se muestra tal cual.
  const date = chapter.date && (releaseLabel(chapter.date) || chapter.date);
  return (
    <Pressable style={styles.chapterRow} onPress={onOpen}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.chapterTitle, isRead && styles.read]}>{chapter.title}</Text>
        {(!!date || progress) && (
          <Text style={styles.chapterDate}>
            {date}
            {!!date && progress && ' · '}
            {progress && <Text style={styles.chapterPage}>{pageLabel(progress)}</Text>}
          </Text>
        )}
        {progress && (
          <View style={styles.chapterProgress}>
            <ReadingBar progress={progress} color={c.primary} trackColor={c.surfaceHigh} />
          </View>
        )}
      </View>
      <DownloadButton series={series} chapter={chapter} downloaded={downloaded} />
      <Pressable hitSlop={10} onPress={onToggleRead} style={styles.checkBtn}>
        <Ionicons
          name={isRead ? 'checkmark-circle' : 'checkmark-circle-outline'}
          size={22}
          color={isRead ? c.primary : c.textMuted}
        />
      </Pressable>
    </Pressable>
  );
}

function SeriesSkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Skeleton style={styles.cover} />
        <View style={styles.metaCol}>
          <Skeleton style={styles.skeletonLine1} />
          <Skeleton style={styles.skeletonLine2} />
          <Skeleton style={styles.skeletonLine3} />
        </View>
      </View>
      <Skeleton style={styles.skeletonCta} />
      {Array.from({ length: 5 }).map((_, i) => (
        <View key={i} style={styles.chapterRow}>
          <Skeleton style={styles.skeletonChapter} />
        </View>
      ))}
    </View>
  );
}

export default function SeriesScreen({ route, navigation }) {
  const { slug, title } = route.params;
  const { token } = useAuth();
  const { data: series, isLoading, isFetching, isError, refetch } = useSeriesQuery(slug, token);
  const markRead = useMarkReadMutation(token);
  const markUnread = useMarkUnreadMutation(token);
  const [modalVisible, setModalVisible] = useState(false);
  const [lastChapterSlug, setLastChapterSlug] = useState(null);
  const [downloadMenuTop, setDownloadMenuTop] = useState(null);
  const downloadedSlugs = useDownloadedSlugs(slug);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const headerShownRef = useRef(false);
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);

  useEffect(() => {
    navigation.setOptions({ title: '' });
  }, []);

  const canDownload = !!series && !isLocal(slug) && series.chapters.some((ch) => !downloadedSlugs.has(ch.slug));
  useEffect(() => {
    navigation.setOptions({
      headerRight: canDownload ? () => <DownloadMenuButton onOpen={setDownloadMenuTop} /> : undefined,
    });
  }, [canDownload]);

  // Re-read on focus: comes back updated after reading a chapter (or part of one).
  useFocusEffect(
    useCallback(() => {
      loadLastChapterSlug(storage, slug).then(setLastChapterSlug);
      queryClient.invalidateQueries({ queryKey: ['pageProgress', slug] });
    }, [slug])
  );

  if (isLoading) return <SeriesSkeleton />;

  if (isError || !series) {
    return (
      <View style={[styles.container, styles.errorBox]}>
        <Ionicons name="cloud-offline-outline" size={32} color={c.textMuted} />
        <Text style={styles.empty}>No se pudo cargar la serie. Revisa tu conexión.</Text>
        <Pressable style={styles.retryBtn} onPress={refetch}>
          <Text style={styles.retryBtnText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  const readSet = new Set(series.readSlugs);

  const menuOptions = () => {
    const queued = downloadQueue.getItems().filter((i) => i.status !== 'failed' && i.series.slug === slug);
    return downloadOptions({
      chapters: series.chapters,
      readSlugs: series.readSlugs,
      from: resumeIndex(series, lastChapterSlug),
      skip: new Set([...downloadedSlugs, ...queued.map((i) => i.chapter.slug)]),
    });
  };
  const downloadMenu = downloadMenuTop === null ? [] : menuOptions();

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
      tapFeedback();
      markUnread.mutate({ seriesSlug: series.slug, chapterSlug: chapter.slug });
    } else {
      successFeedback();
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
        refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={c.text} />}
        ListHeaderComponent={
          <SeriesHeader
            series={series}
            lastChapterSlug={lastChapterSlug}
            onPressCta={openChapter}
            onOpenModal={() => setModalVisible(true)}
          />
        }
        renderItem={({ item, index }) => (
          <ChapterRow
            series={series}
            chapter={item}
            isRead={readSet.has(item.slug)}
            downloaded={downloadedSlugs.has(item.slug)}
            onOpen={() => openChapter(index)}
            onToggleRead={() => toggleRead(item)}
          />
        )}
      />
      <OptionMenu
        top={downloadMenuTop}
        onClose={() => setDownloadMenuTop(null)}
        options={downloadMenu.length ? downloadMenu : [{ key: 'none', label: 'Todo está en la cola' }]}
        onSelect={(key) => {
          const chosen = downloadMenu.find((o) => o.key === key);
          if (!chosen) return;
          tapFeedback();
          downloadQueue.add(series, chosen.chapters);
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
  errorBox: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  empty: { color: c.textMuted, textAlign: 'center' },
  retryBtn: { backgroundColor: c.primary, borderRadius: 8, paddingVertical: 12, paddingHorizontal: 24 },
  retryBtnText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
  downloads: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: c.surface,
  },
  downloadsText: { flex: 1, color: c.textSecondary, fontSize: 13 },
  downloadsAction: { color: c.primary, fontWeight: '700', fontSize: 13 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  offlineBannerText: { color: c.textMuted, fontSize: 12 },
  // El fondo es la portada oscurecida: acá el texto es claro en todos los temas.
  hero: { overflow: 'hidden', backgroundColor: '#222', marginBottom: 14 },
  topRow: { flexDirection: 'row', padding: 16, gap: 16 },
  cover: { width: 150, height: 225, borderRadius: 10, backgroundColor: c.surfaceHigh },
  metaCol: { flex: 1, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 21, fontWeight: '800', marginBottom: 6 },
  metaLine: { color: '#e4e4e8', fontSize: 13, marginTop: 3 },
  metaLabel: { color: '#b4b4bc' },
  heroProgress: { paddingHorizontal: 16, gap: 6 },
  heroProgressText: { color: '#e4e4e8', fontSize: 13 },
  status: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  skeletonLine1: { height: 20, width: '75%', borderRadius: 4 },
  skeletonLine2: { height: 14, width: '55%', borderRadius: 4, marginTop: 10 },
  skeletonLine3: { height: 14, width: '45%', borderRadius: 4, marginTop: 6 },
  skeletonCta: { height: 44, marginHorizontal: 16, marginBottom: 8, borderRadius: 8 },
  skeletonChapter: { height: 15, width: '60%', borderRadius: 4 },
  synopsis: { color: c.textSecondary, fontSize: 13, lineHeight: 18, paddingHorizontal: 16 },
  synopsisToggle: { color: c.primary, fontSize: 12, paddingHorizontal: 16, marginTop: 4, marginBottom: 14 },
  actionsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  ctaBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: c.onPrimary, fontWeight: '700', flexShrink: 1 },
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
  chapterPage: { color: c.primary, fontWeight: '600' },
  chapterProgress: { marginTop: 8 },
  checkBtn: { paddingLeft: 12 },
  downloadProgress: { alignItems: 'center', justifyContent: 'center', minWidth: 40 },
  downloadProgressText: { color: c.primary, fontSize: 11, fontWeight: '700' },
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
