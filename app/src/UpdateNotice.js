import { useState } from 'react';
import { Linking } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import appConfig from '../app.json';
import { findUpdate } from './appUpdate';
import Dialog from './Dialog';
import { useLatestReleaseQuery } from './queries';

const CURRENT = appConfig.expo.version;

// Aviso de versión nueva. Va dentro de las pestañas: con el lector abierto espera a que se salga, para no
// cortar la lectura. "Ahora no" lo calla hasta que la app se vuelva a abrir o salga otra versión.
export default function UpdateNotice() {
  const { data: release } = useLatestReleaseQuery();
  const focused = useIsFocused();
  const [dismissed, setDismissed] = useState(null);
  const update = release ? findUpdate(release, CURRENT) : null;
  if (!update) return null;

  const close = () => setDismissed(update.version);
  return (
    <Dialog
      visible={focused && dismissed !== update.version}
      title="¡Oye, actualízame!"
      message={`Ya salió la versión ${update.version} y tienes la ${CURRENT}. Descarga el APK e instálalo encima: no pierdes tus datos.`}
      confirmLabel="Actualizar"
      cancelLabel="Ahora no"
      onConfirm={() => {
        close();
        Linking.openURL(update.url);
      }}
      onClose={close}
    />
  );
}
