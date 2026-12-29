// How the web app was opened on an iPhone or iPad: in a browser tab, or from the home screen.
import { Platform } from 'react-native';

const browser = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator : null;

/** Opened from an iPhone or iPad home screen, without Safari around it. Only Apple's browsers have `standalone`. */
export const isAppleHomeScreenApp = browser?.standalone === true;

/** Safari itself on an iPhone. Other browsers and in-app ones (LINE, Facebook) put the button elsewhere or lack it. */
export function isIphoneSafari(nav = browser) {
  const agent = nav?.userAgent || '';
  return nav?.standalone === false
    && /iPhone/.test(agent) && /Version\/[\d.]+.* Safari\//.test(agent)
    && !/CriOS|FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|GSA\/|Line\/|FBAN|FBAV|Instagram/.test(agent);
}
