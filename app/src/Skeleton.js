// Placeholder pulsante para pantallas de carga, en vez de un spinner centrado.
// El tamaño lo decide quien lo usa (le pasa el mismo style que usaría para el contenido real).
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useTheme } from './theme';

export default function Skeleton({ style }) {
  const { colors: c } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[styles.base, { backgroundColor: c.surfaceHigh, opacity }, style]} />;
}

const styles = StyleSheet.create({
  base: { borderRadius: 6 },
});
