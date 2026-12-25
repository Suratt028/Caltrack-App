// Shared confirmation helper so destructive actions behave the same on
// iOS, Android and Web (Alert on native, AlertHost on web).
import { Alert, Platform } from 'react-native';
import { hapticWarning } from './haptics';

// Set by AlertHost while it is mounted; until then web falls back to window.confirm.
let presentConfirm = null;
export function setConfirmPresenter(presenter) {
  presentConfirm = presenter;
}

/**
 * Ask the user to confirm an action that is hard to undo.
 * Cancel if the browser cannot obtain explicit confirmation.
 */
export function confirmAction({
  title,
  message,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  destructive = true,
  onConfirm,
  onCancel,
}) {
  if (Platform.OS === 'web' && presentConfirm) {
    presentConfirm({ title, message, confirmLabel, cancelLabel, destructive, onConfirm, onCancel });
    return;
  }

  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : title;
    let ok = false;
    try {
      ok = typeof window !== 'undefined' && window.confirm?.(text) === true;
    } catch {
      // Some embedded browsers expose confirm but do not implement it.
    }
    if (ok && typeof onConfirm === 'function') onConfirm();
    if (!ok && typeof onCancel === 'function') onCancel();
    return;
  }

  if (destructive) hapticWarning();
  Alert.alert(
    title,
    message,
    [
      { text: cancelLabel, style: 'cancel', onPress: onCancel },
      { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
    ],
    { cancelable: true, onDismiss: onCancel }
  );
}

/** Promise form: resolves true when confirmed, false when cancelled or dismissed. */
export function confirmAsync(options) {
  return new Promise((resolve) => {
    confirmAction({ ...options, onConfirm: () => resolve(true), onCancel: () => resolve(false) });
  });
}

export default confirmAction;
