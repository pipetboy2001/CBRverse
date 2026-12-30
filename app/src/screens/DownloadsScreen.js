import { View, Text, FlatList, Pressable, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDownloadsQuery, useDeleteDownloadedSeriesMutation } from '../queries';
import CoverImage from '../CoverImage';
import Skeleton from '../Skeleton';
import { useThemedStyles, useTheme } from '../theme';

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

export default function DownloadsScreen({ navigation }) {
  const { data: series = [], isLoading } = useDownloadsQuery();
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
      data={series}
      keyExtractor={(s) => s.slug}
      contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 16 }}
      ListHeaderComponent={
        series.length > 0 ? (
          <Text style={styles.summary}>
            {series.length} {series.length === 1 ? 'serie' : 'series'} · {formatSize(totalBytes)} usados
          </Text>
        ) : null
      }
      ListEmptyComponent={
        isLoading ? (
          <RowSkeleton />
        ) : (
          <Text style={styles.empty}>Todavía no has descargado ningún capítulo.</Text>
        )
      }
      renderItem={({ item }) => (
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
              {item.chapters.length} {item.chapters.length === 1 ? 'capítulo' : 'capítulos'} · {formatSize(item.totalBytes)}
            </Text>
          </View>
          <Pressable hitSlop={10} onPress={() => remove(item)} style={styles.trashBtn}>
            <Ionicons name="trash-outline" size={20} color={c.danger} />
          </Pressable>
        </Pressable>
      )}
    />
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    summary: { color: c.textMuted, fontSize: 13, textAlign: 'center', marginBottom: 12 },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40 },
    row: { flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 12 },
    cover: { width: 50, height: 75, borderRadius: 6, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 15, fontWeight: '600' },
    meta: { color: c.textMuted, fontSize: 12, marginTop: 2 },
    trashBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    skeletonTitle: { height: 15, width: '70%', borderRadius: 4 },
    skeletonMeta: { height: 12, width: '45%', borderRadius: 4, marginTop: 6 },
  });
