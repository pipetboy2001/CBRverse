import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  FlatList,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../AuthContext';
import {
  DEFAULT_LIST,
  sortLists,
  useTagsQuery,
  useTagDetailQuery,
  useCreateTagMutation,
  useDeleteTagMutation,
  useToggleTagSeriesMutation,
} from '../queries';
import { useThemedStyles, useTheme } from '../theme';

const COLUMNS = 3;
const GAP = 12;

function NewListDialog({ visible, onClose, onCreated }) {
  const { token } = useAuth();
  const createTag = useCreateTagMutation(token);
  const [name, setName] = useState('');
  const inputRef = useRef(null);
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const trimmed = name.trim();
  const disabled = !trimmed || createTag.isPending;

  const close = () => {
    setName('');
    createTag.reset();
    onClose();
  };
  const submit = () => {
    if (disabled) return;
    createTag.mutate(trimmed, {
      onSuccess: (tag) => {
        onCreated(tag);
        close();
      },
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
      onShow={() => inputRef.current?.focus()} // autoFocus doesn't open the keyboard inside an Android Modal
    >
      <KeyboardAvoidingView behavior="padding" style={s.dialogWrap}>
        <Pressable style={s.backdrop} onPress={close} accessibilityLabel="Cerrar" />
        <View style={s.dialog}>
          <Text style={s.dialogTitle}>Nueva lista</Text>
          <TextInput
            ref={inputRef}
            style={s.dialogInput}
            placeholder="Ej. Ver luego, Batman"
            placeholderTextColor={c.textMuted}
            accessibilityLabel="Nombre de la lista"
            value={name}
            onChangeText={setName}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="done"
          />
          {createTag.isError && <Text style={s.dialogError}>No se pudo crear la lista. Intenta de nuevo.</Text>}
          <View style={s.dialogActions}>
            <Pressable style={s.dialogBtn} onPress={close} accessibilityRole="button">
              <Text style={s.dialogCancel}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[s.dialogBtn, s.dialogCreate, disabled && { opacity: 0.4 }]}
              onPress={submit}
              disabled={disabled}
              accessibilityRole="button"
            >
              <Text style={s.dialogCreateText}>Crear</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
  const [creating, setCreating] = useState(false);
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
          onPress={() => setCreating(true)}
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
    Alert.alert(`Eliminar "${tag.name}"`, 'Los comics no se borran, solo la lista.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => deleteTag.mutate(tag.id) },
    ]);

  const confirmRemove = (item) =>
    Alert.alert(`Quitar de "${selected.name}"`, item.title, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar',
        style: 'destructive',
        onPress: () => toggle.mutate({ tagId: selected.id, add: false, series: { seriesSlug: item.slug } }),
      },
    ]);

  return (
    <View style={s.container}>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
          {tags.map((t) => {
            const active = t.id === selected?.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setSelectedId(t.id)}
                onLongPress={t.name === DEFAULT_LIST ? undefined : () => confirmDelete(t)}
                style={[s.tab, active && s.tabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityHint={t.name === DEFAULT_LIST ? undefined : 'Manten presionado para eliminar la lista'}
              >
                <Text style={[s.tabText, active && s.tabTextActive]}>{t.name}</Text>
                <Text style={[s.tabCount, active && s.tabTextActive]}>{t.seriesCount}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {!selected || isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={c.text} />
      ) : (
        <FlatList
          key={selected.id}
          data={detail?.series ?? []}
          keyExtractor={(item) => item.slug}
          numColumns={COLUMNS}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ padding: 12, gap: GAP, paddingBottom: insets.bottom + 16 }}
          ListEmptyComponent={
            <Text style={s.empty}>
              {selected.name === DEFAULT_LIST
                ? 'Toca el marcador en un comic para guardarlo aqui.\nMantenlo presionado para elegir otras listas.'
                : 'Esta lista esta vacia. En un comic, manten presionado el marcador para agregarlo aqui.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={{ width: tileWidth }}
              onPress={() => navigation.navigate('Series', { slug: item.slug, title: item.title })}
              onLongPress={() => confirmRemove(item)}
            >
              <Image source={{ uri: item.cover }} style={s.cover} />
              <Text style={s.title} numberOfLines={2}>
                {item.title}
              </Text>
            </Pressable>
          )}
        />
      )}
      <NewListDialog
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(tag) => setSelectedId(tag.id)}
      />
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
    tabs: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor: c.surface,
    },
    tabActive: { backgroundColor: c.primary },
    tabText: { color: c.textSecondary, fontWeight: '600', fontSize: 14 },
    tabTextActive: { color: c.onPrimary },
    tabCount: { color: c.textMuted, fontSize: 12, fontWeight: '600' },
    dialogWrap: { flex: 1, justifyContent: 'center', padding: 24 },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
    dialog: {
      width: '100%',
      maxWidth: 400,
      alignSelf: 'center',
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 20,
    },
    dialogTitle: { color: c.text, fontSize: 18, fontWeight: '700', marginBottom: 16 },
    dialogInput: {
      height: 48,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: c.surfaceHigh,
      color: c.text,
      fontSize: 16,
    },
    dialogError: { color: c.danger, fontSize: 13, marginTop: 8 },
    dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 20 },
    dialogBtn: { height: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 10 },
    dialogCancel: { color: c.textSecondary, fontWeight: '600', fontSize: 15 },
    dialogCreate: { backgroundColor: c.primary },
    dialogCreateText: { color: c.onPrimary, fontWeight: '700', fontSize: 15 },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 40, lineHeight: 20, paddingHorizontal: 24 },
    cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: 8, backgroundColor: c.surfaceHigh },
    title: { color: c.text, fontSize: 12, fontWeight: '600', marginTop: 6 },
  });
