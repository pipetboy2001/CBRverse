import { View, Text, FlatList, Pressable, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { downloadQueue, useDownloadItems, useDownloadsQuery, useDeleteDownloadedSeriesMutation } from '../queries';
import { downloadPercent } from '../downloadQueue';
import { ProgressBar } from '../ContinueReading';
import CoverImage from '../CoverImage';
import Skeleton from '../Skeleton';
import { useThemedStyles, useTheme } from '../theme';

const SAVED_TITLE = { id: 'saved-title' }; // separa la cola de lo ya descargado

const formatSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

function RowSkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <>
      {Array.from({ length: 4 }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton style={styles.cover} />
          <View style={{ flex: 1 }}>
            <Skeleton style={styles.skeletonTitle} />
            <Skeleton style={styles.skeletonMeta} />
          </View>
        </View>
      ))}
    </>
  );
}

const STATUS = {
  queued: () => 'En cola',
  downloading: (item) => (item.total ? `${downloadPercent(item)}% · página ${item.done} de ${item.total}` : 'Empezando…'),
  failed: () => 'No se pudo descargar',
};

function QueueRow({ item }) {
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const failed = item.status === 'failed';
  return (
    <View style={styles.row}>
      <CoverImage uri={item.series.cover} style={styles.queueCover} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {item.chapter.title}
        </Text>
        <Text style={[styles.meta, failed && { color: c.danger }]}>{STATUS[item.status](item)}</Text>
        {item.status === 'downloading' && (
          <View style={{ marginTop: 6 }}>
            <ProgressBar value={downloadPercent(item) / 100} color={c.primary} trackColor={c.surfaceHigh} />
          </View>
        )}
      </View>
      {failed && (
        <Pressable
          hitSlop={6}
          onPress={() => downloadQueue.add(item.series, [item.chapter])}
          style={styles.trashBtn}
          accessibilityLabel={`Reintentar ${item.chapter.title}`}
        >
          <Ionicons name="refresh" size={20} color={c.primary} />
        </Pressable>
      )}
      <Pressable
        hitSlop={6}
        onPress={() => downloadQueue.cancel(item.id)}
        style={styles.trashBtn}
        accessibilityLabel={failed ? `Quitar ${item.chapter.title}` : `Cancelar ${item.chapter.title}`}
      >
        <Ionicons name="close" size={22} color={c.textMuted} />
      </Pressable>
    </View>
  );
}

function QueueHeader({ items }) {
  const styles = useThemedStyles(makeStyles);
  const failed = items.filter((i) => i.status === 'failed').length;
  return (
    <View style={styles.queueHeader}>
      <Text style={styles.section}>
        {failed === items.length ? 'Sin descargar' : 'En curso'} ({items.length})
      </Text>
      {failed > 0 && (
        <Pressable hitSlop={8} onPress={downloadQueue.retryFailed} accessibilityRole="button">
          <Text style={styles.link}>Reintentar</Text>
        </Pressable>
      )}
      <Pressable hitSlop={8} onPress={downloadQueue.cancelAll} accessibilityRole="button">
        <Text style={styles.link}>{failed === items.length ? 'Quitar todo' : 'Cancelar todo'}</Text>
      </Pressable>
    </View>
  );
}

export default function DownloadsScreen({ navigation }) {
  const { data: series = [], isLoading } = useDownloadsQuery();
  const queue = useDownloadItems();
  const deleteMutation = useDeleteDownloadedSeriesMutation();
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const totalBytes = series.reduce((sum, s) => sum + s.totalBytes, 0);

  const remove = (s) => {
    Alert.alert(
      'Borrar descargas',
      `¿Borrar ${s.chapters.length} ${s.chapters.length === 1 ? 'capítulo descargado' : 'capítulos descargados'} de "${s.title}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: () => deleteMutation.mutate(s.slug) },
      ]
    );
  };

  return (
    <FlatList
      style={styles.container}
      data={[...queue, ...(queue.length && series.length ? [SAVED_TITLE] : []), ...series]}
      keyExtractor={(x) => x.id ?? x.slug}
      contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 16 }}
      ListHeaderComponent={
        <>
          {series.length > 0 && (
            <Text style={styles.summary}>
              {series.length} {series.length === 1 ? 'serie' : 'series'} · {formatSize(totalBytes)} usados
            </Text>
          )}
          {queue.length > 0 && <QueueHeader items={queue} />}
        </>
      }
      ListEmptyComponent={
        isLoading ? (
          <RowSkeleton />
        ) : (
          <Text style={styles.empty}>Todavía no has descargado ningún capítulo.</Text>
        )
      }
      renderItem={({ item }) =>
        item === SAVED_TITLE ? (
          <Text style={[styles.section, styles.savedTitle]}>Descargados</Text>
        ) : item.chapter ? (
          <QueueRow item={item} />
        ) : (
          <Pressable
            style={styles.row}
            onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
          >
            <CoverImage uri={item.cover} style={styles.cover} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.meta}>
                {item.chapters.length} {item.chapters.length === 1 ? 'capítulo' : 'capítulos'} ·{' '}
                {formatSize(item.totalBytes)}
              </Text>
            </View>
            <Pressable hitSlop={10} onPress={() => remove(item)} style={styles.trashBtn}>
              <Ionicons name="trash-outline" size={20} color={c.danger} />
            </Pressable>
          </Pressable>
        )
      }
    />
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    summary: { color: c.textMuted, fontSize: 13, textAlign: 'center', marginBottom: 12 },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40 },
    queueHeader: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 12 },
    section: { flex: 1, color: c.textSecondary, fontSize: 13, fontWeight: '700' },
    savedTitle: { marginTop: 8, marginBottom: 12 },
    link: { color: c.primary, fontSize: 13, fontWeight: '600' },
    queueCover: { width: 36, height: 54, borderRadius: 4, backgroundColor: c.surfaceHigh },
    row: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 12 },
    cover: { width: 50, height: 75, borderRadius: 6, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 15, fontWeight: '600' },
    meta: { color: c.textMuted, fontSize: 12, marginTop: 2 },
    trashBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    skeletonTitle: { height: 15, width: '70%', borderRadius: 4 },
    skeletonMeta: { height: 12, width: '45%', borderRadius: 4, marginTop: 6 },
  });
