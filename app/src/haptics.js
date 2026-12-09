// Feedback táctil para las acciones principales. Nunca debe romper el flujo si el dispositivo
// no lo soporta (web, algunos Android), por eso cada llamado se traga su propio error.
import * as Haptics from 'expo-haptics';

export const tapFeedback = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

export const successFeedback = () =>
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
