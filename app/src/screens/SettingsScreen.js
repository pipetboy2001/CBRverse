import { Linking, View } from 'react-native';
import { PRIVACY_URL, TERMS_URL } from '../api';
import { SettingsPage, RowGroup } from '../settingsUi';
import { useAuth } from '../AuthContext';
import { useAccountQuery } from '../queries';
import { READER_MODES, READER_ORIENTATIONS, useReaderPrefs } from '../readerPrefs';
import { SCHEMES, THEME_MODES, useTheme } from '../theme';
import { SOURCES, useSources } from '../sources';

export default function SettingsScreen({ navigation }) {
  const { token } = useAuth();
  const { data: account } = useAccountQuery(token);
  const { mode, orientation } = useReaderPrefs();
  const theme = useTheme();
  const scheme = SCHEMES.find((x) => x.key === theme.schemeKey);
  const { enabled: enabledSources } = useSources();
  const sourcesDetail = enabledSources.length
    ? enabledSources.map((k) => SOURCES[k].label).join(' y ')
    : 'Elegí tus fuentes';

  const row = (label, detail, icon, screen) => ({
    label,
    detail,
    icon,
    chevron: true,
    onPress: () => navigation.navigate(screen),
  });
  return (
    <SettingsPage>
      <RowGroup
        rows={[
          row('Cuenta', account?.email ?? 'Correo, contraseña y sesión', 'person-circle-outline', 'Account'),
          row('Fuentes', sourcesDetail, 'layers-outline', 'Sources'),
          row('Lectura', `${READER_MODES[mode].label} · ${READER_ORIENTATIONS[orientation].label}`, 'book-outline', 'ReadingSettings'),
          row('Apariencia', `${THEME_MODES[theme.mode].label} · ${scheme.name}`, 'color-palette-outline', 'Appearance'),
        ]}
      />
      <View style={{ height: 16 }} />
      <RowGroup
        rows={[
          { label: 'Política de privacidad', icon: 'shield-checkmark-outline', chevron: true, onPress: () => Linking.openURL(PRIVACY_URL) },
          { label: 'Términos de uso', icon: 'document-text-outline', chevron: true, onPress: () => Linking.openURL(TERMS_URL) },
        ]}
      />
    </SettingsPage>
  );
}
