import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import Dialog from './Dialog';
import { importComics, pickComics } from './localComics';
import { useThemedStyles, useTheme } from './theme';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// start() asks for files or a folder and imports them; render `progress` somewhere on the screen.
export default function useImportComics() {
  const queryClient = useQueryClient();
  const [state, setState] = useState(null);
  const cancelled = useRef(false);
  const [asking, setAsking] = useState(null); // { name, wrong, resolve }
  const [password, setPassword] = useState('');

  const askPassword = (name, wrong) =>
    new Promise((resolve) => {
      setPassword('');
      setAsking({ name, wrong, resolve });
    });
  const answer = (value) => {
    asking.resolve(value);
    setAsking(null);
  };

  const run = async (source) => {
    try {
      const picked = await pickComics(source);
      if (!picked) return;
      if (!picked.length) return Alert.alert('Carpeta sin cómics', 'No encontramos archivos CBZ, CBR o PDF en esa carpeta ni en sus subcarpetas.');
      cancelled.current = false;
      setState({ current: 1, total: picked.length, title: '' });
      const { added, repeated, failed } = await importComics(picked, setState, () => cancelled.current, askPassword);
      const notes = [
        repeated > 0 && `${plural(repeated, 'ya estaba importado', 'ya estaban importados')}.`,
        ...failed.slice(0, 4),
        failed.length > 4 && `Y ${failed.length - 4} más con problemas.`,
      ].filter(Boolean);
      // When everything went well the new covers speak for themselves.
      if (notes.length) Alert.alert(added ? `${plural(added, 'cómic importado', 'cómics importados')}` : 'No se importó nada nuevo', notes.join('\n\n'));
    } catch {
      Alert.alert('No se pudo importar', 'Intenta de nuevo o elige otra ubicación.');
    } finally {
      setState(null);
      queryClient.invalidateQueries({ queryKey: ['local'] });
      queryClient.invalidateQueries({ queryKey: ['series'], predicate: (q) => q.queryKey[1]?.startsWith('local:') });
    }
  };

  const start = () =>
    Alert.alert('Importar cómics', 'Elige archivos CBZ, CBR o PDF, o una carpeta. Cada subcarpeta se agrega como una serie.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Carpeta', onPress: () => run('folder') },
      { text: 'Archivos', onPress: () => run('files') },
    ]);

  const progress = asking ? (
    <Dialog
      visible
      title="Archivo con contraseña"
      message={asking.name}
      fields={[
        {
          key: 'password',
          label: 'Contraseña',
          secureTextEntry: true,
          autoCapitalize: 'none',
          autoCorrect: false,
          value: password,
          onChangeText: setPassword,
        },
      ]}
      error={asking.wrong ? 'La contraseña no es correcta.' : null}
      confirmLabel="Abrir"
      disabled={!password}
      onConfirm={() => answer(password)}
      onClose={() => answer(null)}
    />
  ) : (
    state && <ImportProgress {...state} onCancel={() => (cancelled.current = true)} />
  );

  return { start, progress };
}

function ImportProgress({ current, total, title, onCancel }) {
  const { colors: c } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onCancel}>
      <View style={s.backdrop}>
        <View style={s.box}>
          <ActivityIndicator size="large" color={c.primary} />
          <Text style={s.title}>
            Importando {current} de {total}
          </Text>
          <Text style={s.name} numberOfLines={2}>
            {title}
          </Text>
          <Pressable style={s.cancel} onPress={onCancel} accessibilityRole="button">
            <Text style={s.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c) =>
  StyleSheet.create({
    backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.6)' },
    box: { width: '100%', maxWidth: 320, alignItems: 'center', padding: 24, borderRadius: 20, backgroundColor: c.surface },
    title: { color: c.text, fontSize: 17, fontWeight: '700', marginTop: 16 },
    name: { color: c.textSecondary, fontSize: 14, marginTop: 4, textAlign: 'center' },
    cancel: { height: 44, justifyContent: 'center', paddingHorizontal: 18, marginTop: 12 },
    cancelText: { color: c.primary, fontSize: 15, fontWeight: '700' },
  });
