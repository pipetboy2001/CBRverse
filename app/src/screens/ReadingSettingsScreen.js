import { View } from 'react-native';
import { SettingsPage, SectionLabel, Segment, Hint } from '../settingsUi';
import { MANGA_SIDES, READER_MODES, READER_ORIENTATIONS, useReaderPrefs } from '../readerPrefs';

export default function ReadingSettingsScreen() {
  const { mode, orientation, mangaSide, saveMode, saveOrientation, saveMangaSide } = useReaderPrefs();
  return (
    <SettingsPage>
      <SectionLabel>Modo de lectura</SectionLabel>
      <Segment options={READER_MODES} value={mode} onChange={saveMode} />
      <SectionLabel>Orientación</SectionLabel>
      <Segment options={READER_ORIENTATIONS} value={orientation} onChange={saveOrientation} />
      <Hint>{READER_MODES[mode].hint} También puedes cambiarlo desde el lector.</Hint>
      <View style={{ height: 16 }} />
      <SectionLabel>En manga, para avanzar toca</SectionLabel>
      <Segment options={MANGA_SIDES} value={mangaSide} onChange={saveMangaSide} />
      <Hint>
        {MANGA_SIDES[mangaSide].hint} Para leer una serie como manga, ábrela y elígelo en los ajustes del lector: se
        recuerda en cada serie.
      </Hint>
    </SettingsPage>
  );
}
