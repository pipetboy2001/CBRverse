import { useState } from 'react';
import { View, Text, TextInput, FlatList, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../AuthContext';
import { useTagsQuery, useCreateTagMutation, useDeleteTagMutation } from '../queries';

export default function TagsScreen({ navigation }) {
  const { token } = useAuth();
  const { data: tags = [] } = useTagsQuery(token);
  const createTag = useCreateTagMutation(token);
  const deleteTag = useDeleteTagMutation(token);
  const [name, setName] = useState('');
  const insets = useSafeAreaInsets();

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    createTag.mutate(trimmed, { onSuccess: () => setName('') });
  };

  return (
    <View style={styles.container}>
      <View style={styles.newRow}>
        <TextInput
          style={styles.input}
          placeholder="Nueva lista (ej. Ver luego, Batman)"
          placeholderTextColor="#777"
          value={name}
          onChangeText={setName}
          onSubmitEditing={submit}
          returnKeyType="done"
        />
        <Pressable style={styles.addBtn} onPress={submit}>
          <Text style={styles.addBtnText}>+</Text>
        </Pressable>
      </View>

      <FlatList
        data={tags}
        keyExtractor={(t) => String(t.id)}
        contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 16 }}
        ListEmptyComponent={<Text style={styles.empty}>Crea tu primera lista arriba.</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => navigation.navigate('TagDetail', { tagId: item.id, name: item.name })}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{item.seriesCount} comic(s)</Text>
            </View>
            <Pressable onPress={() => deleteTag.mutate(item.id)} hitSlop={10}>
              <Text style={styles.delete}>Eliminar</Text>
            </Pressable>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  newRow: { flexDirection: 'row', padding: 12, gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#222',
    color: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#3673f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  empty: { color: '#777', textAlign: 'center', marginTop: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  name: { color: '#eee', fontSize: 16, fontWeight: '600' },
  meta: { color: '#888', fontSize: 12, marginTop: 2 },
  delete: { color: '#f66', fontSize: 13 },
});
