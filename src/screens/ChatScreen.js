import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/AppText';
import { TextInput } from '../components/AppTextInput';
import { colors } from '../theme/colors';
import { askChat, isOfflineError } from '../services/atlasService';

const starters = [
  ['restaurant-outline', 'แนะนำมื้อเช้าโปรตีนสูงที่ทำง่าย'],
  ['calculator-outline', 'ข้าวกะเพราไก่ไข่ดาวให้พลังงานประมาณเท่าไร'],
  ['bar-chart-outline', 'ช่วยอธิบายวิธีอ่านกราฟสารอาหารรายวัน'],
];

export default function ChatScreen({ navigation }) {
  const [history, setHistory] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list = useRef(null);
  const sending = useRef(false);
  const ready = !!draft.trim() && !busy;

  async function send() {
    if (!ready || sending.current) return;
    sending.current = true;
    const next = [...history, { role: 'user', content: draft.trim() }];
    setHistory(next);
    setBusy(true);
    setError('');
    setDraft('');
    try {
      const { reply } = await askChat(next.slice(-11));
      if (!reply) throw new Error();
      setHistory([...next, { role: 'assistant', content: reply }]);
    } catch (e) {
      setHistory(history);
      setDraft(draft);
      setError(isOfflineError(e) ? 'เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วส่งอีกครั้ง'
        : [400, 429, 503].includes(e.status) ? e.message : 'ส่งข้อความไม่ได้ กรุณาลองอีกครั้ง');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={s.page}>
      <KeyboardAvoidingView style={s.frame} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="กลับหน้าหลัก" style={s.icon}
            onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.replace('Tabs')}>
            <Ionicons name="arrow-back" size={23} color={colors.ink} />
          </Pressable>
          <Text style={s.brand}>CalTrack AI</Text>
          <Pressable accessibilityRole="button" disabled={busy} style={s.reset}
            onPress={() => { setHistory([]); setDraft(''); setError(''); }}>
            <Ionicons name="create-outline" size={19} color={colors.primary} />
            <Text style={s.link}>แชทใหม่</Text>
          </Pressable>
        </View>
        <ScrollView ref={list} keyboardShouldPersistTaps="handled" contentContainerStyle={s.thread}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
          {!history.length && (
            <View style={s.welcome}>
              <View style={s.logo}><Ionicons name="leaf" size={31} color={colors.primary} /></View>
              <Text style={s.title}>มื้อนี้อยากรู้เรื่องอะไร?</Text>
              <Text style={s.note}>เลือกคำถามเพื่อแก้ไขก่อนส่ง หรือพิมพ์ถามได้เลย</Text>
              {starters.map(([icon, text]) => (
                <Pressable key={text} accessibilityRole="button" style={s.prompt} onPress={() => setDraft(text)}>
                  <Ionicons name={icon} size={21} color={colors.primary} />
                  <Text style={[s.body, s.grow]}>{text}</Text>
                  <Ionicons name="arrow-up-outline" size={17} color={colors.inkMuted} style={s.arrow} />
                </Pressable>
              ))}
            </View>
          )}
          {history.map(({ role, content }, index) => (
            <View key={index} style={[s.bubble, role === 'user' && s.mine]}>
              {role === 'assistant' && <Text style={s.link}>CalTrack AI</Text>}
              <Text selectable style={s.body}>{content}</Text>
            </View>
          ))}
          {busy && <View style={s.pending}><ActivityIndicator color={colors.primary} />
            <Text accessibilityLiveRegion="polite" style={s.note}>กำลังตอบ…</Text></View>}
        </ScrollView>
        <View style={s.footer}>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <View style={s.composer}>
            <TextInput style={s.input} placeholder="ถามเรื่องอาหารหรือการใช้แอป…" placeholderTextColor={colors.inkMuted}
              accessibilityLabel="ข้อความ" maxLength={1000} value={draft} onChangeText={setDraft}
              editable={!busy} returnKeyType="send" onSubmitEditing={send} blurOnSubmit={false} />
            <Pressable accessibilityRole="button" accessibilityLabel="ส่งข้อความ" disabled={!ready}
              style={[s.icon, s.send, !ready && s.disabled]} onPress={send}>
              <Ionicons name="arrow-up" size={23} color={colors.white} />
            </Pressable>
          </View>
          <Text style={s.note}>ส่งเฉพาะข้อความแชทให้ Google Gemini • เมื่อออกจากหน้านี้แชทจะหายไป{ '\n' }AI อาจตอบผิดได้ โปรดตรวจสอบข้อมูลสำคัญ</Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const row = { flexDirection: 'row', alignItems: 'center', gap: 10 };
const panel = { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18 };
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  frame: { flex: 1, width: '100%', maxWidth: 780, alignSelf: 'center' },
  header: { ...row, padding: 12, borderBottomWidth: 1, borderColor: colors.border },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  brand: { flex: 1, fontSize: 19, fontWeight: '700', color: colors.ink },
  reset: { ...row, gap: 5, padding: 10 },
  link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  thread: { flexGrow: 1, padding: 18, gap: 14 },
  welcome: { flexGrow: 1, justifyContent: 'center', gap: 12, width: '100%', maxWidth: 490, alignSelf: 'center' },
  logo: { alignSelf: 'center', borderRadius: 22, padding: 16, backgroundColor: colors.primarySoft },
  title: { textAlign: 'center', fontWeight: '700', color: colors.ink, fontSize: 24 },
  note: { color: colors.inkMuted, textAlign: 'center', fontSize: 12, lineHeight: 19 },
  prompt: { ...panel, ...row, padding: 16 },
  arrow: { transform: [{ rotate: '45deg' }] },
  grow: { flex: 1 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 26 },
  bubble: { ...panel, alignSelf: 'flex-start', maxWidth: '92%', padding: 14, gap: 4, borderBottomLeftRadius: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primarySoft, borderBottomLeftRadius: 18, borderBottomRightRadius: 4 },
  pending: { ...row },
  footer: { padding: 14, gap: 8 },
  error: { color: colors.danger, textAlign: 'center' },
  composer: { ...panel, ...row, padding: 6, paddingLeft: 16, borderRadius: 28 },
  input: { flex: 1, minWidth: 0, height: 44, fontSize: 16, color: colors.ink },
  send: { backgroundColor: colors.primary, borderRadius: 22 },
  disabled: { opacity: 0.45 },
});
