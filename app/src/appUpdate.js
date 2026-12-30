// Comparación de versiones para el aviso de actualización, sin React Native, para poder probarla con node.

const parse = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);

// release: respuesta de GitHub. Devuelve { version, url } si es más nuevo que `current` y trae un APK, o null.
export function findUpdate(release, current) {
  const next = parse(release.tag_name);
  const apk = release.assets.find((a) => a.name.endsWith('.apk'));
  if (!next || !apk) return null;
  const now = parse(current);
  const i = next.findIndex((n, k) => n !== now[k]);
  if (i === -1 || next[i] < now[i]) return null;
  return { version: next.join('.'), url: apk.browser_download_url };
}
