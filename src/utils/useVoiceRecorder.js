import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { deleteRecording, transcribeRecording } from '../services/speechService';

export const MAX_RECORDING_SECONDS = 30;

// Speech needs no more than this, and it keeps 30 s at about 120 KB.
const SPEECH_QUALITY = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};

/**
 * Records a short sentence and turns it into text with the server's AI. The microphone
 * permission is asked for when start() runs, and the recording is deleted once it is read.
 * Same shape as useSpeechInput, plus `working` while the words are on their way.
 */
export default function useVoiceRecorder(onText) {
  // idle → starting → recording → working → idle. A ref, so two taps can't both pass.
  const phase = useRef('idle');
  const [shown, setShown] = useState('idle');
  const [error, setError] = useState('');
  const run = useRef(0); // changes when a recording is given up, so its late results are ignored
  const uri = useRef(null);
  const timer = useRef(null);
  const latest = useRef({});

  const enter = useCallback((next) => {
    phase.current = next;
    setShown(next);
  }, []);

  const finish = useCallback(async () => {
    clearTimeout(timer.current);
    try {
      await latest.current.recorder.stop();
      uri.current = latest.current.recorder.uri || uri.current;
    } finally {
      // Otherwise an iPhone keeps playing other sound through the earpiece.
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  }, []);

  const drop = useCallback(async () => {
    const recorded = uri.current;
    uri.current = null;
    await finish().catch(() => {});
    if (uri.current !== recorded) deleteRecording(uri.current);
    uri.current = null;
    deleteRecording(recorded);
  }, [finish]);

  const cancel = useCallback(() => {
    run.current += 1;
    // While starting or working, start() or stop() sees the new number and cleans up itself;
    // going idle now would let a second recording in on the same recorder.
    if (phase.current !== 'recording') return;
    enter('working');
    drop().then(() => enter('idle'));
  }, [drop, enter]);

  // Above useAudioRecorder, so on unmount this runs before that hook lets go of the recorder.
  useEffect(() => {
    // A call or another app takes the microphone; half a sentence is no use.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && phase.current === 'recording') cancel();
    });
    return () => {
      subscription.remove();
      cancel();
    };
  }, [cancel]);

  const recorder = useAudioRecorder(SPEECH_QUALITY);
  latest.current = { recorder, onText };

  const stop = useCallback(async () => {
    if (phase.current !== 'recording') return;
    const id = run.current;
    enter('working');
    try {
      await finish();
      const recorded = uri.current;
      uri.current = null;
      if (id !== run.current) {
        deleteRecording(recorded);
        return;
      }
      if (!recorded) throw new Error('ไม่ได้บันทึกเสียง ลองพูดใหม่');
      const text = await transcribeRecording(recorded);
      if (id === run.current) latest.current.onText(text);
    } catch (failure) {
      if (id === run.current) setError(failure?.message || 'ถอดเสียงไม่สำเร็จ ลองใหม่หรือพิมพ์แทน');
    } finally {
      enter('idle');
    }
  }, [enter, finish]);

  const start = useCallback(async () => {
    if (phase.current !== 'idle') return;
    run.current += 1;
    const id = run.current;
    enter('starting');
    setError('');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (id !== run.current) {
        enter('idle');
        return;
      }
      if (!permission.granted) {
        setError(permission.canAskAgain === false
          ? 'ยังไม่ได้อนุญาตให้ใช้ไมค์ เปิดได้ในการตั้งค่าของเครื่อง หรือพิมพ์แทนได้เลย'
          : 'ต้องอนุญาตให้ใช้ไมค์ก่อนจึงจะพูดได้ หรือพิมพ์แทนได้เลย');
        enter('idle');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await latest.current.recorder.prepareToRecordAsync();
      uri.current = latest.current.recorder.uri || null;
      latest.current.recorder.record();
      if (id !== run.current) {
        await drop(); // only a started recording lets go of the microphone when stopped
        enter('idle');
        return;
      }
      enter('recording');
      timer.current = setTimeout(stop, MAX_RECORDING_SECONDS * 1000);
    } catch (failure) {
      console.warn('Recording could not start', failure);
      if (id === run.current) setError('เปิดไมค์ไม่ได้ ลองใหม่หรือพิมพ์แทน');
      enter('idle');
    }
  }, [drop, enter, stop]);

  return { listening: shown === 'recording', working: shown === 'starting' || shown === 'working', error, start, stop, cancel };
}
