import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Chips from '../Chips';
import Dialog from '../Dialog';
import { useAuth } from '../AuthContext';
import {
  DEFAULT_LIST,
  sortLists,
  useTagsQuery,
  useTagDetailQuery,
  useCreateTagMutation,
  useRenameTagMutation,
  useDeleteTagMutation,
  useToggleTagSeriesMutation,
} from '../queries';
import { useThemedStyles, useTheme } from '../theme';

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

export default function TagsScreen({ navigation }) {
  const { token } = useAuth();
  const { data, isSuccess } = useTagsQuery(token);
  const tags = sortLists(data ?? []);
  const createTag = useCreateTagMutation(token);
  const deleteTag = useDeleteTagMutation(token);
  const toggle = useToggleTagSeriesMutation(token);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState(null); // { tag? } while creating or renaming
  const ensured = useRef(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          style={s.newBtn}
          onPress={() => setDialog({})}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Nueva lista"
        >
          <Ionicons name="add" size={18} color={c.primary} />
          <Text style={s.newBtnText}>Nueva</Text>
        </Pressable>
      ),
    });
  }, [navigation, s, c]);

  // "Mi lista" always exists; creating it is idempotent on the backend.
  useEffect(() => {
    if (isSuccess && !ensured.current && !tags.some((t) => t.name === DEFAULT_LIST)) {
      ensured.current = true;
      createTag.mutate(DEFAULT_LIST);
    }
  }, [isSuccess, tags]);

  const selected = tags.find((t) => t.id === selectedId) ?? tags[0];
  const { data: detail, isLoading } = useTagDetailQuery(token, selected?.id);
  const tileWidth = Math.floor((width - 24 - GAP * (COLUMNS - 1)) / COLUMNS);

  const confirmDelete = (tag) =>
    Alert.alert(`Eliminar "${tag.name}"`, 'Los cómics no se borran, solo la lista.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => deleteTag.mutate(tag.id, { onSuccess: () => setEditing(false) }) },
    ]);

  const series = detail?.series ?? [];
  const isDefault = selected?.name === DEFAULT_LIST;
  const canEdit = series.length > 0 || (!!selected && !isDefault);
  const select = (id) => {
    setSelectedId(id);
    setEditing(false);
  };

  return (
    <View style={s.container}>
      <Chips
        items={tags.map((t) => ({ key: t.id, label: t.name, count: t.seriesCount }))}
        value={selected?.id}
        onChange={select}
      />
      {canEdit && (
        <View style={s.toolbar}>
          {editing && !isDefault && (
            <>
              <ToolButton icon="pencil" label="Renombrar" onPress={() => setDialog({ tag: selected })} />
              <ToolButton icon="trash-outline" label="Eliminar lista" danger onPress={() => confirmDelete(selected)} />
            </>
          )}
          <View style={{ flex: 1 }} />
          <ToolButton label={editing ? 'Listo' : 'Editar'} onPress={() => setEditing(!editing)} />
        </View>
      )}

      {!selected || isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.text} />
      ) : (
        <FlatList
          key={selected.id}
          data={series}
          extraData={editing}
          keyExtractor={(item) => item.slug}
          numColumns={COLUMNS}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ padding: 12, gap: GAP, paddingTop: 4, paddingBottom: insets.bottom + 16 }}
          ListEmptyComponent={
            <Text style={s.empty}>
              {isDefault
                ? 'Toca el marcador en un cómic para guardarlo aquí.\nMantenlo presionado para elegir otras listas.'
                : 'Esta lista está vacía. En un cómic, mantén presionado el marcador para agregarlo aquí.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={{ width: tileWidth }}
              onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
              onLongPress={() => setEditing(true)}
              disabled={editing}
            >
              <Image source={{ uri: item.cover }} style={s.cover} />
              <Text style={s.title} numberOfLines={2}>
                {item.title}
              </Text>
              {editing && (
                <Pressable
                  style={s.remove}
                  onPress={() => toggle.mutate({ tagId: selected.id, add: false, series: { seriesSlug: item.slug } })}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar ${item.title} de ${selected.name}`}
                >
                  <View style={s.removeBadge}>
                    <Ionicons name="close" size={18} color="#fff" />
                  </View>
                </Pressable>
              )}
            </Pressable>
          )}
        />
      )}
      {dialog && (
        <ListDialog tag={dialog.tag} onClose={() => setDialog(null)} onSaved={(tag) => select(tag.id)} />
      )}
    </View>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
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
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40, lineHeight: 20, paddingHorizontal: 24 },
    cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 8, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 12, fontWeight: '600', marginTop: 6 },
  });
