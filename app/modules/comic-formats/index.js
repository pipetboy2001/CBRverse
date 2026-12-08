// RAR, PDF y archivos con contraseña (solo Android; null en web, iOS y Expo Go).
import { requireOptionalNativeModule } from 'expo';

export default requireOptionalNativeModule('ComicFormats');
