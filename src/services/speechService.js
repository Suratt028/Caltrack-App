// A recording from the "พูด" button → text, through the server.
import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { API_BASE_URL } from '../config';
import { authHeaders, fetchWithTimeout, notifyUnauthorized } from './atlasService';

// The server gives the AI 15 s; the upload is small.
const TRANSCRIBE_TIMEOUT_MS = 25000;

const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Deletes a recording from the device. Safe to call twice, or for one that was never written. */
export function deleteRecording(uri) {
  if (!uri) return;
  try {
    if (Platform.OS === 'web') {
      URL.revokeObjectURL(uri);
    } else {
      const file = new File(uri);
      if (file.exists) file.delete();
    }
  } catch (error) {
    console.warn('Recording could not be deleted', error);
  }
}

async function readRecording(uri) {
  if (Platform.OS !== 'web') return { audioBase64: await new File(uri).base64(), mimeType: 'audio/m4a' };
  const blob = await (await fetch(uri)).blob();
  const dataUrl = await readAsDataUrl(blob);
  return { audioBase64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: blob.type };
}

/** The words in a recording. The file is deleted as soon as it has been read, sent or not. */
export async function transcribeRecording(uri) {
  let recording;
  try {
    recording = await readRecording(uri);
  } finally {
    deleteRecording(uri);
  }
  const response = await fetchWithTimeout(
    `${API_BASE_URL}/ai/transcribe`,
    { method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(recording) },
    { timeoutMs: TRANSCRIBE_TIMEOUT_MS }
  );
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    notifyUnauthorized();
    throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }
  if (!response.ok || typeof data.text !== 'string') throw new Error(data.error || 'ถอดเสียงไม่สำเร็จ ลองใหม่หรือพิมพ์แทน');
  return data.text;
}
