import { SettingsPage, SectionLabel, Segment, Hint } from '../settingsUi';
import { READER_MODES, READER_ORIENTATIONS, useReaderPrefs } from '../readerPrefs';

export default function ReadingSettingsScreen() {
  const { mode, orientation, saveMode, saveOrientation } = useReaderPrefs();
  return (
    <SettingsPage>
      <SectionLabel>Modo de lectura</SectionLabel>
      <Segment options={READER_MODES} value={mode} onChange={saveMode} />
      <SectionLabel>Orientación</SectionLabel>
      <Segment options={READER_ORIENTATIONS} value={orientation} onChange={saveOrientation} />
      <Hint>{READER_MODES[mode].hint} También puedes cambiarlo desde el lector.</Hint>
    </SettingsPage>
  );
}
