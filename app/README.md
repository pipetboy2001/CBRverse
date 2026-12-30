# CBRverse (app móvil)

## Generar el APK

Se compila en la nube con [EAS Build](https://docs.expo.dev/build/introduction/); no hace falta Android Studio.

### Una sola vez

```bash
npm install -g eas-cli
eas login          # cuenta dueña del proyecto: pipetboy
```

Si usas otra cuenta (por ejemplo en un fork), borra `extra.eas.projectId` de `app.json`, ejecuta `eas init` y cambia `android.package`.

### Cada vez

Desde `app/`:

```bash
npm ci
npm test
eas build --platform android --profile apk
```

La primera vez, EAS pregunta si genera el keystore: responde que sí. Queda guardado en Expo y todas las versiones deben firmarse con él (`eas credentials` permite descargar una copia).

Al terminar, la consola muestra el enlace para descargar el `.apk`. También aparece en `eas build:list` y en expo.dev. En el teléfono, abre el enlace y permite instalar apps de origen desconocido.

### Versiones

- La versión visible es `expo.version` en `app.json`; súbela antes de publicar una nueva.
- El `versionCode` lo lleva EAS y se incrementa solo.
- Al publicar, crea un release de GitHub con el tag `vX.Y.Z` (igual que `expo.version`) y adjunta el `.apk`. La app compara su versión con la del último release y avisa si hay una más nueva; sin el `.apk` adjunto no avisa.

### Play Store

Play Store pide un AAB en vez de un APK:

```bash
eas build --platform android --profile aab
```
