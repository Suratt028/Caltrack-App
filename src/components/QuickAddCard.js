import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { TextInput } from './AppTextInput';
import Banner from './Banner';
import Card from './Card';
import PressableScale from './PressableScale';
import PrimaryButton from './PrimaryButton';
import { colors } from '../theme/colors';
import { MAX_TEXT_LENGTH } from '../utils/mealText';
import useSpeechInput from '../utils/useSpeechInput';
import useVoiceRecorder, { MAX_RECORDING_SECONDS } from '../utils/useVoiceRecorder';
import styles from '../style/components/QuickAddCardStyles';

const KEYBOARD_MIC_HINT = 'แตะไมค์บนแป้นพิมพ์แล้วพูดได้เลย ข้อความจะขึ้นในช่องนี้ ถ้าไม่เห็นไมค์ ให้เปิดการพิมพ์ด้วยเสียงในการตั้งค่าแป้นพิมพ์';
const NO_BROWSER_MIC_HINT = 'เบราว์เซอร์นี้พูดแทนพิมพ์ไม่ได้ ลองใช้ Chrome, Edge หรือ Safari หรือพิมพ์ในช่องนี้ได้เลย';
// Remembered per account: another person on this device decides for themselves.
const consentKey = (accountId) => `@caltrack/voice-consent/${accountId}`;

function MethodButton({ icon, label, active, ...props }) {
  return (
    <PressableScale
      {...props}
      accessibilityRole="button"
      style={({ pressed }) => [styles.method, active && styles.methodActive, props.disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={styles.methodText} numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

/**
 * "เพิ่มรายการใหม่": type or say what was eaten, add it from a photo, or fill it in by
 * hand. `children` (search results, errors) sit right under the text box.
 * `voiceAccountId` is the signed-in account that may use speech to text, or null.
 * `aiProblem` says why this account may not use the AI features ('' when it may), and
 * `photoProblem` why it can't scan right now; both replace the buttons they are about.
 */
export default function QuickAddCard({ text, onChangeText, onSubmit, submitting, onPhoto, onManual, voiceAccountId, aiProblem = '', photoProblem = '', children }) {
  const inputRef = useRef(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [hint, setHint] = useState('');
  const typedBefore = useRef('');
  const addWords = (words) => {
    const before = typedBefore.current;
    onChangeText(`${before}${before && words ? ' ' : ''}${words}`.slice(0, MAX_TEXT_LENGTH));
  };
  // The browser's own service where there is one; phones and other browsers record.
  const browserSpeech = useSpeechInput(addWords);
  const recorder = useVoiceRecorder(addWords);
  const speech = browserSpeech.supported ? browserSpeech : recorder;
  const speaking = speech.listening || Boolean(speech.working);
  const [askConsent, setAskConsent] = useState(false);
  const canSend = Boolean(text.trim()) && !submitting && !speaking;

  // The tab stays mounted when another one opens; the microphone must not stay on.
  const { cancel: cancelSpeech } = speech;
  useFocusEffect(useCallback(() => cancelSpeech, [cancelSpeech]));

  const focusTimer = useRef(null);
  useEffect(() => () => clearTimeout(focusTimer.current), []);

  const speak = async () => {
    setPhotoOpen(false);
    if (speech.listening) {
      speech.stop();
      return;
    }
    if (browserSpeech.supported) {
      listen();
    } else if (!voiceAccountId) {
      openKeyboard();
    } else if (await AsyncStorage.getItem(consentKey(voiceAccountId)).catch(() => null)) {
      listen();
    } else {
      setHint('');
      setAskConsent(true);
    }
  };

  const listen = () => {
    setHint('');
    setAskConsent(false);
    typedBefore.current = text.trim();
    speech.start();
  };

  const agreeAndListen = () => {
    AsyncStorage.setItem(consentKey(voiceAccountId), 'yes').catch(() => {});
    listen();
  };

  const openKeyboard = () => {
    setAskConsent(false);
    const hintText = Platform.OS === 'web' ? NO_BROWSER_MIC_HINT : KEYBOARD_MIC_HINT;
    setHint(aiProblem ? `${aiProblem} ${hintText}` : hintText);
    // Android keeps focus when the keyboard is closed, so focus() alone wouldn't bring it back.
    inputRef.current?.blur();
    focusTimer.current = setTimeout(() => inputRef.current?.focus(), 50);
  };

  // Nothing said should land in the box after leaving this card.
  const leaveTo = (action) => {
    cancelSpeech();
    setHint('');
    action();
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerIcon}><Ionicons name="add" size={20} color={colors.primary} /></View>
        <Text style={styles.title} accessibilityRole="header">เพิ่มรายการใหม่</Text>
        <PressableScale
          onPress={() => setInfoOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel="วิธีเพิ่มรายการ"
          accessibilityState={{ expanded: infoOpen }}
          style={styles.infoButton}
        >
          <Ionicons name={infoOpen ? 'close-circle-outline' : 'information-circle-outline'} size={22} color={colors.inkMuted} />
        </PressableScale>
      </View>

      {infoOpen && (
        <View style={styles.info}>
          <Text style={styles.infoText}>
            {aiProblem
              ? 'เลือกวิธีที่สะดวก: พิมพ์หรือพูดให้ระบบแยกรายการ หรือกรอกเอง ระบบจะให้ตรวจก่อนบันทึกทุกครั้ง'
              : 'เลือกวิธีที่สะดวก: พิมพ์หรือพูดให้ AI ช่วยแยกรายการ เพิ่มจากรูปอาหาร หรือกรอกเอง ระบบจะให้ตรวจก่อนบันทึกทุกครั้ง'}
          </Text>
          {!!aiProblem && <Text style={styles.infoText}>{aiProblem}</Text>}
          {!aiProblem && <Text style={styles.infoText}>
            ข้อความที่ส่งอาจถูกส่งต่อให้ Google Gemini ช่วยแยกรายการ จึงไม่ควรพิมพ์ข้อมูลส่วนตัว{' '}
            {browserSpeech.supported
              ? 'ส่วนเสียงพูด เบราว์เซอร์เป็นผู้แปลงเป็นข้อความ แอปไม่ได้รับและไม่เก็บเสียง'
              : 'เสียงพูดส่งให้ Google Gemini แปลงเป็นข้อความเช่นกัน แอปลบไฟล์เสียงทันทีหลังส่ง'}
          </Text>}
        </View>
      )}

      <View style={styles.inputWrap}>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={onChangeText}
          onSubmitEditing={() => canSend && onSubmit()}
          // Enter sends, though the box is two lines tall.
          multiline
          numberOfLines={2}
          submitBehavior="submit"
          blurOnSubmit={Platform.OS === 'web' ? true : undefined}
          returnKeyType="send"
          maxLength={MAX_TEXT_LENGTH}
          editable={!submitting && !speaking}
          placeholder="เช่น เมื่อวานเย็น ข้าวมันไก่ 1 จาน กับชาเย็น"
          placeholderTextColor={colors.inkFaint}
          style={styles.input}
          accessibilityLabel="พิมพ์ชื่อเมนูหรือเล่าว่ากินอะไร"
        />
        <PressableScale
          onPress={onSubmit}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="ส่งข้อความเพื่อแยกรายการ"
          accessibilityState={{ disabled: !canSend, busy: submitting }}
          style={[styles.send, !canSend && !submitting && styles.sendDisabled]}
        >
          {submitting
            ? <ActivityIndicator size="small" color={colors.white} />
            : <Ionicons name="arrow-forward" size={20} color={canSend ? colors.white : colors.inkMuted} />}
        </PressableScale>
      </View>

      {speech.listening && (
        <Banner
          tone="info"
          icon="mic"
          message={browserSpeech.supported
            ? 'กำลังฟัง… เบราว์เซอร์เป็นผู้แปลงเสียงเป็นข้อความ แอปไม่เก็บเสียง'
            : `กำลังฟัง… พูดได้ไม่เกิน ${MAX_RECORDING_SECONDS} วินาที แล้วกดหยุด`}
          style={styles.note}
        />
      )}
      {!speech.listening && Boolean(speech.working) && (
        <Banner tone="info" icon="mic-outline" message="กำลังเตรียมไมค์หรือแปลงเสียงเป็นข้อความ…" style={styles.note} />
      )}
      {askConsent && !speaking && (
        <View style={styles.consent}>
          <Text style={styles.infoText}>
            เสียงที่พูดจะส่งให้ Google Gemini แปลงเป็นข้อความ Google อาจนำไปพัฒนาบริการและอาจมีคนตรวจ จึงไม่ควรพูดข้อมูลส่วนตัว
            แอปลบไฟล์เสียงทันทีหลังส่ง และให้แก้ข้อความก่อนเสมอ
          </Text>
          <View style={styles.photoRow}>
            <PrimaryButton title="ยอมรับและพูด" icon="mic" compact onPress={agreeAndListen} style={styles.photoButton} />
            <PrimaryButton title={Platform.OS === 'web' ? 'ไม่ใช้' : 'ใช้ไมค์แป้นพิมพ์'} variant="outline" compact
              onPress={Platform.OS === 'web' ? () => setAskConsent(false) : openKeyboard} style={styles.photoButton} />
          </View>
        </View>
      )}
      {!speaking && Boolean(speech.error || hint) && (
        <Banner tone={speech.error ? 'warning' : 'info'} icon="mic-outline" message={speech.error || hint} style={styles.note} />
      )}

      {children}

      <View style={styles.methods}>
        <MethodButton
          icon={speech.listening ? 'stop' : 'mic-outline'}
          label={speech.listening ? 'หยุด' : 'พูด'}
          active={speech.listening}
          disabled={submitting || Boolean(speech.working)}
          onPress={speak}
        />
        <MethodButton
          icon="camera-outline"
          label="เพิ่มจากรูป"
          active={photoOpen}
          disabled={submitting}
          accessibilityState={{ expanded: photoOpen }}
          onPress={() => setPhotoOpen((open) => !open)}
        />
        <MethodButton icon="pencil-outline" label="กรอกเอง" disabled={submitting} onPress={() => leaveTo(onManual)} />
      </View>

      {photoOpen && Boolean(photoProblem) && <Banner tone="info" message={photoProblem} style={styles.note} />}
      {photoOpen && !photoProblem && (
        <View style={styles.photoRow}>
          <PrimaryButton title="ถ่ายรูป" icon="camera" compact onPress={() => leaveTo(() => onPhoto('camera'))} style={styles.photoButton} />
          <PrimaryButton title="คลังภาพ" icon="images-outline" variant="outline" compact onPress={() => leaveTo(() => onPhoto('library'))} style={styles.photoButton} />
        </View>
      )}
    </Card>
  );
}
