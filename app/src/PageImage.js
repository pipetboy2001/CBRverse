import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

// Android achica toda imagen de más de 2048 px por lado (se ve borrosa) salvo con resizeMethod "none",
// pero cierra la app al dibujar una de más de 100 MB. Hasta este tamaño (64 MB) se muestra completa.
const MAX_FULL_PIXELS = 16e6;

// Una página del lector con su indicador de carga y, si falla, un botón para reintentar.
// onRatio(uri, alto/ancho) avisa la proporción real apenas carga.
export default function PageImage({ uri, onRatio, style }) {
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const [resizeMethod, setResizeMethod] = useState(Platform.OS === 'android' ? null : 'auto'); // null: midiendo

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let cancelled = false;
    // En Android getSize no decodifica la imagen; lo que baja queda en caché para mostrarla.
    Image.getSize(uri).then(
      ({ width, height }) => !cancelled && setResizeMethod(width * height <= MAX_FULL_PIXELS ? 'none' : 'auto'),
      () => !cancelled && setStatus('error')
    );
    return () => {
      cancelled = true;
    };
  }, [uri, attempt]);

  const onLoad = ({ nativeEvent: { source } }) => {
    setStatus('ready');
    const report = (width, height) => width > 0 && height > 0 && onRatio(uri, height / width);
    if (source) report(source.width, source.height);
    else Image.getSize(uri, report); // en web el evento no trae las medidas
  };

  const retry = () => {
    setStatus('loading');
    setAttempt((n) => n + 1); // la key nueva vuelve a montar la imagen y la pide otra vez
  };

  return (
    <View style={style}>
      {status !== 'error' && resizeMethod && (
        <Image
          key={attempt}
          source={{ uri }}
          resizeMode="contain"
          resizeMethod={resizeMethod}
          style={styles.image}
          onLoad={onLoad}
          onError={() => setStatus('error')}
        />
      )}
      {status === 'loading' && (
        <View style={styles.overlay} pointerEvents="none">
          <ActivityIndicator color="#888" size="large" />
        </View>
      )}
      {status === 'error' && (
        <View style={styles.overlay}>
          <Text style={styles.error}>No se pudo cargar esta página.</Text>
          {/* Que este toque no cuente también como un toque en la página (ver ZoomablePage). */}
          <View onTouchStart={(e) => e.stopPropagation()}>
            <Pressable onPress={retry} style={styles.retry} accessibilityRole="button">
              <Ionicons name="refresh" size={18} color="#fff" />
              <Text style={styles.retryText}>Reintentar</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
  overlay: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', gap: 14 },
  error: { color: '#aaa', fontSize: 14 },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: '#2a2a2a',
  },
  retryText: { color: '#fff', fontWeight: '600' },
});
