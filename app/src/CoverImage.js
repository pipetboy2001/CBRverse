import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useCoverCache } from './coverCache';

// file:// (descargas, cómics locales) no necesita bust: ya es un archivo propio, no cacheado por red.
function bust(uri, version) {
  if (!uri?.startsWith('http')) return uri;
  return `${uri}${uri.includes('?') ? '&' : '?'}cb=${version}`;
}

// Fondo de una cabecera: la portada difuminada y oscurecida, así que encima va texto claro en todos los temas.
export function CoverBackdrop({ uri }) {
  return (
    <>
      <CoverImage uri={uri} style={StyleSheet.absoluteFill} blurRadius={12} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0, 0, 0, 0.65)' }]} />
    </>
  );
}

export default function CoverImage({ uri, style, resizeMode, blurRadius }) {
  const { version } = useCoverCache();
  const opacity = useRef(new Animated.Value(0)).current;

  // Si el componente se reusa para otra portada (ej. al scrollear una lista), vuelve a aparecer
  // de cero en vez de quedar la vieja a opacidad completa mientras carga la nueva.
  useEffect(() => {
    opacity.setValue(0);
  }, [uri, opacity]);

  const onLoad = () => {
    Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
  };

  return (
    <Animated.Image
      source={{ uri: bust(uri, version) }}
      style={[style, { opacity }]}
      resizeMode={resizeMode}
      blurRadius={blurRadius}
      onLoad={onLoad}
    />
  );
}
