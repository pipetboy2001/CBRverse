import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { nextUnread, seriesQuery, useLibraryQuery, useLocalComicsQuery, useRemoveFromHistoryMutation } from '../queries';
import { useAuth } from '../AuthContext';
import CoverImage from '../CoverImage';
import Skeleton from '../Skeleton';
import { useThemedStyles, useTheme } from '../theme';

function HistoryRow({ item, navigation }) {
  const { token } = useAuth();
  const { colors: c } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [opening, setOpening] = useState(false);
  const removeMutation = useRemoveFromHistoryMutation(token);
  // The history only counts read issues; the series itself says how many there are and which one is next.
  // Reading an issue invalidates its series, so a long staleTime just avoids refetching every row on each visit.
  const { data: series, refetch } = useQuery({ ...seriesQuery(item.slug, token), staleTime: 30 * 60 * 1000 });
  const next = series ? nextUnread(series) : null;
  const done = next === -1;
  const count = Number(item.readCount);

  const openSeries = () => navigation.navigate('Series', { slug: item.slug, title: item.title });
  const open = (s) => {
    const index = nextUnread(s);
    if (index === -1) return openSeries();
    navigation.navigate('Reader', {
      seriesSlug: s.slug,
      seriesTitle: s.title,
      cover: s.cover,
      chapters: s.chapters,
      index,
    });
  };
  const resume = async () => {
    if (series) return open(series);
    setOpening(true);
    const { data } = await refetch();
    setOpening(false);
    if (!navigation.isFocused()) return; // the user moved on while it loaded
    if (data) open(data);
    else Alert.alert('No se pudo abrir', 'Revisa tu conexión e intenta de nuevo.');
  };

  // Solo borra del historial (leídos y "abierta"); el cómic y lo descargado quedan igual.
  const remove = () => {
    Alert.alert('Borrar del historial', `"${item.title}" ya no va a aparecer acá.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => removeMutation.mutate(item.slug) },
    ]);
  };

  return (
    <Pressable style={styles.row} onPress={openSeries}>
      <CoverImage uri={item.cover} style={styles.cover} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.meta}>
          {series
            ? `${series.chapters.filter((ch) => series.readSlugs.includes(ch.slug)).length} de ${series.chapters.length} leídos`
            : `${count} ${count === 1 ? 'número leído' : 'números leídos'}`}
        </Text>
      </View>
      <Pressable
        style={styles.resume}
        onPress={resume}
        disabled={opening}
        accessibilityRole="button"
        accessibilityLabel={
          done ? `${item.title}, al día` : `Continuar ${item.title}${series ? ` en el número ${next + 1}` : ''}`
        }
      >
        {opening ? (
          <ActivityIndicator size="small" color={c.primary} />
        ) : (
          <>
            <Ionicons name={done ? 'checkmark' : 'play'} size={14} color={done ? c.textMuted : c.primary} />
            <Text style={[styles.resumeText, done && { color: c.textMuted }]}>
              {done ? 'Al día' : series ? `#${next + 1}` : 'Seguir'}
            </Text>
          </>
        )}
      </Pressable>
      <Pressable hitSlop={10} onPress={remove} style={styles.trashBtn} accessibilityLabel={`Borrar ${item.title} del historial`}>
        <Ionicons name="trash-outline" size={18} color={c.textMuted} />
      </Pressable>
    </Pressable>
  );
}

function HistorySkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton style={styles.cover} />
          <View style={{ flex: 1 }}>
            <Skeleton style={styles.skeletonTitle} />
            <Skeleton style={styles.skeletonMeta} />
          </View>
          <Skeleton style={styles.resume} />
        </View>
      ))}
    </>
  );
}

export default function LibraryScreen({ navigation }) {
  const { token } = useAuth();
  const { data: online = [], isLoading, refetch } = useLibraryQuery(token);
  const { data: local = [] } = useLocalComicsQuery();
  const items = [...online, ...local.filter((s) => s.lastReadAt)].sort(
    (a, b) => new Date(b.lastReadAt) - new Date(a.lastReadAt)
  );
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  return (
    <FlatList
      style={styles.container}
      data={items}
      keyExtractor={(i) => i.slug}
      contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 16 }}
      ListEmptyComponent={
        isLoading ? (
          <HistorySkeleton />
        ) : (
          <Text style={styles.empty}>Todavía no has leído nada. Busca un cómic y empieza a leer.</Text>
        )
      }
      renderItem={({ item }) => <HistoryRow item={item} navigation={navigation} />}
    />
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40 },
    row: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'center' },
    cover: { width: 56, height: 84, borderRadius: 6, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 15, fontWeight: '600' },
    meta: { color: c.textMuted, fontSize: 12, marginTop: 4 },
    resume: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minWidth: 88,
      height: 44,
      paddingHorizontal: 12,
      borderRadius: 22,
      backgroundColor: c.surface,
    },
    resumeText: { color: c.primary, fontSize: 14, fontWeight: '700' },
    trashBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    skeletonTitle: { height: 15, width: '70%', borderRadius: 4 },
    skeletonMeta: { height: 12, width: '45%', borderRadius: 4, marginTop: 8 },
  });
