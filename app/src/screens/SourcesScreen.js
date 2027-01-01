import { SettingsPage, SectionLabel, Hint, RowGroup } from '../settingsUi';
import { SOURCES } from '../catalogSources';
import { useSources } from '../sources';
import { tapFeedback } from '../haptics';

export default function SourcesScreen() {
  const { enabled, toggle } = useSources();

  return (
    <SettingsPage>
      <SectionLabel>Fuentes de cómics</SectionLabel>
      <RowGroup
        rows={Object.entries(SOURCES).map(([key, s]) => {
          const checked = enabled.includes(key);
          return {
            label: s.label,
            icon: s.icon,
            checked,
            onPress: () => {
              tapFeedback();
              toggle(key);
            },
          };
        })}
      />
      <Hint>
        Elige una, varias o ninguna. Lo que actives aquí es lo que vas a ver en Explorar; sin ninguna
        activa, Explorar te va a pedir que elijas.
      </Hint>
    </SettingsPage>
  );
}
