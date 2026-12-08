import { Image } from 'react-native';
import { useCoverCache } from './coverCache';

// file:// (descargas, cómics locales) no necesita bust: ya es un archivo propio, no cacheado por red.
function bust(uri, version) {
  if (!uri?.startsWith('http')) return uri;
  return `${uri}${uri.includes('?') ? '&' : '?'}cb=${version}`;
}

export default function CoverImage({ uri, style, resizeMode }) {
  const { version } = useCoverCache();
  return <Image source={{ uri: bust(uri, version) }} style={style} resizeMode={resizeMode} />;
}
