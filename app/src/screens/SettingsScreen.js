import { SettingsPage, RowGroup } from '../settingsUi';
import { useAuth } from '../AuthContext';
import { useAccountQuery } from '../queries';
import { READER_MODES, READER_ORIENTATIONS, useReaderPrefs } from '../readerPrefs';
import { SCHEMES, THEME_MODES, useTheme } from '../theme';

export default function SettingsScreen({ navigation }) {
  const { token } = useAuth();
  const { data: account } = useAccountQuery(token);
  const { mode, orientation } = useReaderPrefs();
  const theme = useTheme();
  const scheme = SCHEMES.find((x) => x.key === theme.schemeKey);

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
          row('Lectura', `${READER_MODES[mode].label} · ${READER_ORIENTATIONS[orientation].label}`, 'book-outline', 'ReadingSettings'),
          row('Apariencia', `${THEME_MODES[theme.mode].label} · ${scheme.name}`, 'color-palette-outline', 'Appearance'),
        ]}
      />
    </SettingsPage>
  );
}
