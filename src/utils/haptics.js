// Short taps from the phone's haptic engine, used the way iOS uses them. Does
// nothing on web, and a phone without haptics must never break the action.
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const run = (effect) => {
  if (Platform.OS === 'web') return;
  effect().catch(() => {});
};

/** Moving between options: segments, tabs, steppers. */
export const hapticSelect = () => run(() => Haptics.selectionAsync());
/** Something snapped into place: a row held open, a sheet let go. */
export const hapticSnap = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const hapticSuccess = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const hapticWarning = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
export const hapticError = () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
