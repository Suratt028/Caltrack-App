import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { isAppleHomeScreenApp } from './installedApp';

// Browsers only. An iPhone home-screen app has the constructor too, but WebKit doesn't support it there
// (bug 225298) and it can listen for ever without a result or an error (bug 321436): use the recorder.
const Recognition = Platform.OS === 'web' && typeof window !== 'undefined' && !isAppleHomeScreenApp
  ? window.SpeechRecognition || window.webkitSpeechRecognition
  : null;

const ERRORS = {
  'not-allowed': 'ยังไม่ได้อนุญาตให้ใช้ไมค์ อนุญาตในเบราว์เซอร์แล้วลองใหม่ หรือพิมพ์แทนได้เลย',
  'service-not-allowed': 'เบราว์เซอร์นี้ไม่ให้ใช้การพิมพ์ด้วยเสียง พิมพ์แทนได้เลย',
  'audio-capture': 'ไม่พบไมค์ในเครื่อง พิมพ์แทนได้เลย',
  'no-speech': 'ไม่ได้ยินเสียงพูด กดปุ่มพูดเพื่อลองใหม่',
  network: 'ถอดเสียงไม่ได้เพราะเชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่หรือพิมพ์แทน',
};

/**
 * Speech to text with the browser's own service. The microphone permission is asked for
 * when start() runs, not before. The app never gets the sound, only `onText(words so far)`.
 */
export default function useSpeechInput(onText) {
  const current = useRef(null);
  const latest = useRef(onText);
  latest.current = onText;
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  // Drops the session at once: whatever it still reports is ignored.
  const cancel = useCallback(() => {
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
    setListening(false);
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = useCallback(() => {
    if (!Recognition || current.current) return;
    const recognition = new Recognition();
    const active = () => current.current === recognition;
    recognition.lang = 'th-TH';
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (active()) latest.current(Array.from(event.results, (result) => result[0].transcript).join(''));
    };
    recognition.onerror = (event) => {
      if (active() && event.error !== 'aborted') setError(ERRORS[event.error] || 'ถอดเสียงไม่สำเร็จ ลองใหม่หรือพิมพ์แทน');
    };
    recognition.onend = () => {
      if (!active()) return;
      current.current = null;
      setListening(false);
    };
    setError('');
    current.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      current.current = null;
      setError('เปิดไมค์ไม่ได้ ลองใหม่หรือพิมพ์แทน');
    }
  }, []);

  // Keeps what was heard so far.
  const stop = useCallback(() => current.current?.stop(), []);

  return { supported: Boolean(Recognition), listening, error, start, stop, cancel };
}
