import { SettingsPage, SectionLabel, Hint, RowGroup } from '../settingsUi';
import { SOURCES, useSources } from '../sources';

export default function SourcesScreen() {
  const { enabled, toggle } = useSources();

  return (
    <SettingsPage>
      <SectionLabel>Fuentes de cómics</SectionLabel>
      <RowGroup
        rows={Object.entries(SOURCES).map(([key, s]) => {
          const checked = enabled.includes(key);
          const locked = checked && enabled.length === 1; // keep at least one enabled
          return { label: s.label, icon: s.icon, checked, onPress: locked ? undefined : () => toggle(key) };
        })}
      />
      <Hint>Elegí una o las dos. Lo que actives acá es lo que vas a ver en Explorar.</Hint>
    </SettingsPage>
  );
}
