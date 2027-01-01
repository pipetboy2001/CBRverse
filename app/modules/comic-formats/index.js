// RAR, PDF, archivos con contraseña y detección de viñetas (solo Android; null en web, iOS y Expo Go).
import { requireOptionalNativeModule } from 'expo';

export default requireOptionalNativeModule('ComicFormats');
