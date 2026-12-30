import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, Alert, RefreshControl, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import Chips from '../Chips';
import Dialog from '../Dialog';
import ContinueReading, { NewBadge } from '../ContinueReading';
import CoverImage from '../CoverImage';
import Skeleton from '../Skeleton';
import { useAuth } from '../AuthContext';
import { LOCAL_SUPPORTED } from '../localComics';
import useImportComics from '../useImportComics';
import { useNewCount } from '../useSavedSeries';
import {
  DEFAULT_LIST,
  sortLists,
  useTagsQuery,
  useTagDetailQuery,
  useCreateTagMutation,
  useRenameTagMutation,
  useDeleteTagMutation,
  useToggleTagSeriesMutation,
  useLocalComicsQuery,
  useDeleteLocalMutation,
} from '../queries';
import { useThemedStyles, useTheme } from '../theme';

const LOCAL = 'local'; // the chip for comics on this device, next to the account's lists
const COLUMNS = 3;
const GAP = 12;

// Creates a list, or renames `tag` when given. Mounted only while open.
function ListDialog({ tag, onClose, onSaved }) {
  const { token } = useAuth();
  const create = useCreateTagMutation(token);
  const rename = useRenameTagMutation(token);
  const mutation = tag ? rename : create;
  const [name, setName] = useState(tag?.name ?? '');
  const trimmed = name.trim();

  const submit = () =>
    mutation.mutate(tag ? { tagId: tag.id, name: trimmed } : trimmed, {
      onSuccess: (saved) => {
        onSaved(saved);
        onClose();
      },
    });
  const error =
    mutation.error?.message === 'name taken'
      ? 'Ya tienes una lista con ese nombre.'
      : mutation.isError && 'No se pudo guardar la lista. Intenta de nuevo.';

  return (
    <Dialog
      visible
      title={tag ? 'Renombrar lista' : 'Nueva lista'}
      fields={[
        {
          key: 'name',
          label: 'Nombre de la lista',
          placeholder: 'Ej. Ver luego, Batman',
          value: name,
          onChangeText: setName,
        },
      ]}
      error={error}
      confirmLabel={tag ? 'Guardar' : 'Crear'}
      disabled={!trimmed || trimmed === tag?.name || mutation.isPending}
      onConfirm={submit}
      onClose={onClose}
    />
  );
}

function ToolButton({ icon, label, danger, onPress }) {
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const color = danger ? c.danger : c.primary;
  return (
    <Pressable style={s.toolBtn} onPress={onPress} accessibilityRole="button">
      {icon && <Ionicons name={icon} size={16} color={color} />}
      <Text style={[s.toolText, { color }]}>{label}</Text>
    </Pressable>
  );
}

// Aparte para que cada portada consulte sus números nuevos recién cuando se muestra.
function SavedNewBadge({ slug }) {
  const s = useThemedStyles(makeStyles);
  return <NewBadge count={useNewCount(slug)} style={s.newIssues} />;
}

export default function TagsScreen({ navigation }) {
  const { token } = useAuth();
  const { data, isSuccess, isError, refetch } = useTagsQuery(token);
  const tags = sortLists(data ?? []);
  const createTag = useCreateTagMutation(token);
  const deleteTag = useDeleteTagMutation(token);
  const toggle = useToggleTagSeriesMutation(token);
  const { data: localComics = [], isLoading: localLoading } = useLocalComicsQuery();
  const deleteLocal = useDeleteLocalMutation();
  const { start: startImport, progress } = useImportComics();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState(null); // { tag? } while creating or renaming
  const ensured = useRef(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);

  const local = selectedId === LOCAL;
  const startImportRef = useRef(startImport);
  startImportRef.current = startImport;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          style={s.newBtn}
          onPress={() => (local ? startImportRef.current() : setDialog({}))}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={local ? 'Importar cómics' : 'Nueva lista'}
        >
          <Ionicons name="add" size={18} color={c.primary} />
          <Text style={s.newBtnText}>{local ? 'Importar' : 'Nueva'}</Text>
        </Pressable>
      ),
    });
  }, [navigation, s, c, local]);

  // "Mi lista" always exists; creating it is idempotent on the backend.
  useEffect(() => {
    if (isSuccess && !ensured.current && !tags.some((t) => t.name === DEFAULT_LIST)) {
      ensured.current = true;
      createTag.mutate(DEFAULT_LIST);
    }
  }, [isSuccess, tags]);

  const selected = local ? null : (tags.find((t) => t.id === selectedId) ?? tags[0]);
  const { data: detail, isLoading } = useTagDetailQuery(token, selected?.id);
  const tileWidth = Math.floor((width - 24 - GAP * (COLUMNS - 1)) / COLUMNS);

  const confirmDelete = (tag) =>
    Alert.alert(`Eliminar "${tag.name}"`, 'Los cómics no se borran, solo la lista.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => deleteTag.mutate(tag.id, { onSuccess: () => setEditing(false) }) },
    ]);

  const series = (local ? localComics : detail?.series) ?? [];
  const confirmDeleteLocal = (item) =>
    Alert.alert(`Eliminar "${item.title}"`, 'Se borrará de CBRverse junto con su progreso. Tus archivos originales no se tocan.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => deleteLocal.mutate(item.slug) },
    ]);
  const isDefault = selected?.name === DEFAULT_LIST;
  const canEdit = series.length > 0 || (!!selected && !isDefault);
  useEffect(() => {
    if (!canEdit) setEditing(false); // the last item was removed
  }, [canEdit]);
  const select = (id) => {
    setSelectedId(id);
    setEditing(false);
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all(
      ['tags', 'tag', 'library', 'series'].map((k) => queryClient.refetchQueries({ queryKey: [k], type: 'active' }))
    );
    setRefreshing(false);
  };

  // Va dentro de la lista para que al bajar todo el alto quede para las portadas.
  const header = (
    <View style={s.header}>
      <ContinueReading navigation={navigation} />
      <Chips
        items={[
          ...tags.map((t) => ({ key: t.id, label: t.name, count: t.seriesCount })),
          ...(LOCAL_SUPPORTED ? [{ key: LOCAL, label: 'Locales', count: localComics.length }] : []),
        ]}
        value={local ? LOCAL : selected?.id}
        onChange={select}
      />
      {canEdit && (
        <View style={s.toolbar}>
          {editing && selected && !isDefault && (
            <>
              <ToolButton icon="pencil" label="Renombrar" onPress={() => setDialog({ tag: selected })} />
              <ToolButton icon="trash-outline" label="Eliminar lista" danger onPress={() => confirmDelete(selected)} />
            </>
          )}
          <View style={{ flex: 1 }} />
          <ToolButton label={editing ? 'Listo' : 'Editar'} onPress={() => setEditing(!editing)} />
        </View>
      )}
    </View>
  );

  return (
    <View style={s.container}>
      <FlatList
        data={series}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.text} />}
        extraData={editing}
        keyExtractor={(item) => item.slug}
        numColumns={COLUMNS}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ paddingHorizontal: 12, gap: GAP, paddingBottom: insets.bottom + 16 }}
        ListEmptyComponent={
          !local && !selected && isError ? (
            <View style={s.emptyBox}>
              <Text style={s.emptyText}>No se pudieron cargar tus listas.</Text>
              <ToolButton label="Reintentar" onPress={refetch} />
            </View>
          ) : (local ? localLoading : !selected || isLoading) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
              {Array.from({ length: COLUMNS * 3 }).map((_, i) => (
                <View key={i} style={{ width: tileWidth }}>
                  <Skeleton style={s.cover} />
                  <Skeleton style={[s.title, { height: 12, width: '70%' }]} />
                </View>
              ))}
            </View>
          ) : local ? (
            <View style={s.emptyBox}>
              <Ionicons name="folder-open-outline" size={48} color={c.textMuted} />
              <Text style={s.emptyText}>Agrega tus propios cómics en CBZ, CBR o PDF</Text>
              <Pressable style={s.importBtn} onPress={startImport} accessibilityRole="button">
                <Text style={s.importText}>Importar cómics</Text>
              </Pressable>
            </View>
          ) : (
          <Text style={s.empty}>
            {isDefault
              ? 'Toca el marcador en un cómic para guardarlo aquí.\nMantenlo presionado para elegir otras listas.'
              : 'Esta lista está vacía. En un cómic, mantén presionado el marcador para agregarlo aquí.'}
          </Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={{ width: tileWidth }}
            onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
            onLongPress={() => setEditing(true)}
            disabled={editing}
          >
            <CoverImage uri={item.cover} style={s.cover} />
            {!local && !editing && <SavedNewBadge slug={item.slug} />}
            <Text style={s.title} numberOfLines={2}>
              {item.title}
            </Text>
            {editing && (
              <Pressable
                style={s.remove}
                onPress={() =>
                  local
                    ? confirmDeleteLocal(item)
                    : toggle.mutate({ tagId: selected.id, add: false, series: { seriesSlug: item.slug } })
                }
                accessibilityRole="button"
                accessibilityLabel={local ? `Eliminar ${item.title}` : `Quitar ${item.title} de ${selected.name}`}
              >
                <View style={s.removeBadge}>
                  <Ionicons name="close" size={18} color="#fff" />
                </View>
              </Pressable>
            )}
          </Pressable>
        )}
      />
      {progress}
      {dialog && (
        <ListDialog tag={dialog.tag} onClose={() => setDialog(null)} onSaved={(tag) => select(tag.id)} />
      )}
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    header: { marginHorizontal: -12 }, // la fila y las listas llegan al borde de la pantalla
    newIssues: { position: 'absolute', top: 6, left: 6 },
    newBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 36,
      paddingLeft: 10,
      paddingRight: 14,
      marginRight: 12,
      borderRadius: 18,
      backgroundColor: c.surface,
    },
    newBtnText: { color: c.primary, fontWeight: '700', fontSize: 14 },
    toolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
    toolBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 10 },
    toolText: { fontWeight: '700', fontSize: 14 },
    remove: { position: 'absolute', top: 0, right: 0, padding: 6, paddingLeft: 10, paddingBottom: 10 },
    removeBadge: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: 'rgba(0,0,0,0.75)',
      borderWidth: 1.5,
      borderColor: '#fff',
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyBox: { alignItems: 'center', gap: 14, marginTop: 64, paddingHorizontal: 32 },
    emptyText: { color: c.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
    importBtn: { height: 48, justifyContent: 'center', paddingHorizontal: 24, borderRadius: 12, backgroundColor: c.primary },
    importText: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40, lineHeight: 20, paddingHorizontal: 24 },
    cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 8, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 12, fontWeight: '600', marginTop: 6 },
  });
