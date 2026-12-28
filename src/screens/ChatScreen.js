import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/AppText';
import { TextInput } from '../components/AppTextInput';
import ChatAddFood from '../components/ChatAddFood';
import ChatChoices from '../components/ChatChoices';
import ChatConsentSheet from '../components/ChatConsentSheet';
import ChatDayCard, { DayFacts } from '../components/ChatDayCard';
import ChatDaySheet from '../components/ChatDaySheet';
import ChatHistory from '../components/ChatHistory';
import { useApp } from '../context/AppContext';
import { newFoodLogId as newId } from '../data/foodLogWrites';
import { isRemoteUser } from '../data/userDataTransforms';
import { useFoodLogs, useProfile } from '../data/useUserData';
import { colors } from '../theme/colors';
import { askChat, getChatProviders, isOfflineError, setChatConsent } from '../services/atlasService';
import { todayKey } from '../utils/calculations';
import { asksAboutDay, cardsInText, dayHeading, dayInText, isNamedDay, messagesToSend, withDay } from '../utils/chatDay';
import { amountOfDish, dishesInTalk, readAddRequest } from '../utils/chatFood';
import { homeLogsState } from '../utils/homeMeal';
import { nextDayKey, pastDayParam, previousDayKey } from '../utils/logDate';
import useChatHistory from '../utils/useChatHistory';
import useDeviceLayout from '../utils/useDeviceLayout';

// Names for "who gets this", by the ids in server/chat.js.
const providers = {
  cloudflare: 'Cloudflare', groq: 'Groq', openai: 'OpenAI', openrouter: 'OpenRouter', gemini: 'Gemini',
};

// General questions, put in the box to edit before sending.
const starters = [
  ['restaurant-outline', 'แนะนำมื้อเช้าโปรตีนสูงที่ทำง่าย'],
  ['calculator-outline', 'ข้าวกะเพราไก่ไข่ดาวให้พลังงานประมาณเท่าไร'],
];

// What the buttons ask about the chosen day. The first two are answered by the app alone.
const dayActions = (day, today) => [
  { icon: 'list-outline', label: withDay('สรุป', day, today), cards: ['summary'] },
  { icon: 'bar-chart-outline', label: withDay('กราฟ', day, today), cards: ['charts'] },
  day === today
    ? { icon: 'restaurant-outline', label: 'มื้อถัดไปกินอะไรดี', question: 'ดูจากที่บันทึกวันนี้ มื้อถัดไปควรกินอะไรดี' }
    : { icon: 'bulb-outline', label: 'ควรปรับอะไรบ้าง', question: withDay('มีอะไรที่ควรปรับจากบันทึก', day, today) },
  { icon: 'fitness-outline', label: 'โปรตีนพอไหม', question: `${withDay('โปรตีน', day, today)}${isNamedDay(day, today) ? '' : ' '}พอไหม` },
];

export default function ChatScreen({ navigation, route }) {
  const { user } = useApp();
  const { profile } = useProfile();
  const { logsByDay, isLogsLoading, isLogsError, retryLogs, addFoodLog, removeFoodLog } = useFoodLogs();
  const logsState = homeLogsState(isLogsLoading, isLogsError);
  // The sample account has no server account, so only the app's own cards work there.
  const hasAccount = isRemoteUser(user);
  // One entry per question: { id, question, day, cards, reply, source, usedDay, note, pending,
  // options, add }. `add` is a food to put in the log (see ChatAddFood); without a name it waits
  // for one of `options`.
  const [items, setItems] = useState([]);
  const history = useChatHistory(items, hasAccount);
  const { isDesktop: wide } = useDeviceLayout();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [pinnedDay, setPinnedDay] = useState(() => pastDayParam(route.params?.day)); // null = today
  // The server's first one, until the user asks another after a failure or starts a new chat.
  const [provider, setProvider] = useState('cloudflare');
  const [available, setAvailable] = useState(hasAccount ? ['cloudflare'] : []);
  // { [provider]: true | false }; missing = not asked yet.
  const [consent, setConsent] = useState({});
  const [loaded, setLoaded] = useState(!hasAccount);
  useEffect(() => {
    if (!hasAccount) return undefined;
    let active = true;
    getChatProviders().then(result => {
      if (!active || !Array.isArray(result.providers)) return;
      // The server's order: its first one answers unless the user picks another.
      const ids = result.providers.filter(id => providers[id]);
      setAvailable(ids);
      setConsent(result.consent || {});
      if (ids.length) setProvider(ids[0]);
    }).catch(() => { /* Asking still works when the default is set up; the server decides. */ })
      .finally(() => active && setLoaded(true));
    return () => { active = false; };
  }, [hasAccount]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The open consent sheet; `request` is the question that waits for the answer.
  const [asking, setAsking] = useState(null);
  const [saving, setSaving] = useState(false);
  const [choosingDay, setChoosingDay] = useState(false);
  const list = useRef(null);
  const lastItemY = useRef(0);
  const sending = useRef(false);

  const today = todayKey();
  const day = pinnedDay ?? today;
  const canAsk = available.includes(provider);
  const shared = consent[provider] === true;
  const ready = !!draft.trim() && !busy && loaded;
  const actions = dayActions(day, today);

  const chooseDay = (key) => setPinnedDay(key < todayKey() ? key : null);
  const addItem = (item) => {
    const id = newId();
    setItems((current) => [...current, { id, ...item }]);
    return id;
  };
  const changeItem = (id, patch) => setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const removeItem = (id) => setItems((current) => current.filter((item) => item.id !== id));

  // request: { question, day, typed }. `using` and `allowed`: the provider and its consent, when
  // they were chosen just now.
  async function ask(request, using = provider, allowed = consent[using]) {
    if (sending.current) return;
    const { question, typed } = request;
    const cards = typed ? cardsInText(question) : [];
    const aboutDay = !typed || cards.length > 0 || asksAboutDay(question, items, request.day);
    if (canAsk && aboutDay && allowed === undefined) {
      setAsking({ request });
      return;
    }
    const mayRead = aboutDay && allowed === true;
    if (aboutDay && !mayRead && !cards.length) cards.push('summary');
    setError('');
    setPinnedDay(request.day < todayKey() ? request.day : null);
    if (typed) setDraft('');
    const item = { question, day: request.day, cards };
    // A button about the day is no use without the log, so the app answers alone.
    if (!canAsk || (!typed && !mayRead)) {
      addItem({ ...item, note: canAsk
        ? { text: 'AI ไม่ได้รับอนุญาตให้อ่านบันทึก จึงแสดงข้อมูลจากแอปแทน', action: 'เปลี่ยน', request, consent: true }
        : { text: cards.length ? 'ตอนนี้ใช้ AI ไม่ได้ จึงแสดงข้อมูลจากแอปแทน' : 'ตอนนี้ใช้ AI ไม่ได้ ยังดูสรุป กราฟ และเพิ่มอาหารได้' } });
      return;
    }

    sending.current = true;
    setBusy(true);
    const id = addItem({ ...item, pending: true });
    try {
      const messages = messagesToSend(items, question, { day: request.day, shared: mayRead });
      const { reply, options, day: usedDay } = await askChat(messages, using, mayRead ? request.day : undefined);
      if (!reply) throw new Error();
      changeItem(id, { reply, options, source: using, usedDay, pending: false });
    } catch (e) {
      const message = isOfflineError(e) ? 'เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วส่งอีกครั้ง'
        : [400, 429, 503].includes(e.status) ? e.message : 'ส่งข้อความไม่ได้ กรุณาลองอีกครั้ง';
      // Offered, never done alone: the user chooses who gets the question and the log.
      const other = e.status === 503 ? available.find((name) => name !== using) : undefined;
      if (e.code === 'CHAT_CONSENT_REQUIRED') {
        // Withdrawn on another device.
        removeItem(id);
        if (typed) setDraft(question);
        setConsent(({ [using]: _, ...rest }) => rest);
        setAsking({ request });
      } else if (aboutDay) {
        changeItem(id, {
          pending: false,
          cards: cards.length ? cards : ['summary'],
          note: {
            text: `${message} ระหว่างนี้ดูข้อมูลจากแอปได้`,
            action: other ? `ถาม ${providers[other]} แทน` : 'ถามอีกครั้ง',
            request,
            other,
          },
        });
      } else if (other) {
        changeItem(id, { pending: false, note: { text: message, action: `ถาม ${providers[other]} แทน`, request, other } });
      } else {
        removeItem(id);
        setDraft(question);
        setError(message);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function send() {
    if (!ready) return;
    const question = draft.trim();
    const forDay = dayInText(question, day, todayKey());
    const wanted = readAddRequest(question);
    if (wanted) startAdding(question, wanted, forDay);
    else ask({ question, typed: true, day: forDay });
  }

  // Shows what would be added; ChatAddFood saves it when the user taps the button there.
  function startAdding(question, { name, amount, meal }, forDay) {
    const { dishes, sure } = name ? { dishes: [{ text: name }], sure: true } : dishesInTalk(items);
    const add = { ...amount, ...(meal && { meal }) };
    setDraft('');
    setError('');
    if (dishes.length > 1) addItem({ question, day: forDay, cards: [], add, options: dishes });
    else addItem({ question, day: forDay, cards: [], add: { ...amountOfDish(dishes[0]?.note), ...add, name: dishes[0]?.text, ...(!sure && { guess: true }) } });
  }

  function runAction({ label, cards, question }) {
    if (cards) addItem({ question: label, day, cards });
    else ask({ question, day });
  }

  function runNote(item) {
    if (item.note.consent) setAsking({ request: item.note.request });
    else {
      const { request, other = provider } = item.note;
      removeItem(item.id);
      setProvider(other);
      ask(request, other);
    }
  }

  async function answerConsent(allow) {
    const { request } = asking;
    setSaving(true);
    setAsking({ request });
    try {
      const saved = await setChatConsent(provider, allow);
      setConsent(saved.consent);
      setAsking(null);
      if (request) ask(request, provider, allow);
    } catch (e) {
      setAsking({ request, error: isOfflineError(e) ? e.message : 'บันทึกคำตอบไม่สำเร็จ กรุณาลองอีกครั้ง' });
    } finally {
      setSaving(false);
    }
  }

  function showConversation(next) {
    setItems(next);
    setDraft('');
    setError('');
    setProvider(available[0] ?? provider);
    setHistoryOpen(false);
  }
  function startNew() {
    history.startNew();
    showConversation([]);
  }
  // Runs one change of the history; the open conversation goes blank when it was deleted.
  async function changeHistory(change, failed) {
    setHistoryError('');
    try {
      await change();
    } catch (e) {
      setHistoryError(isOfflineError(e) ? e.message : failed);
    }
  }
  const historyProps = {
    history,
    enabled: hasAccount,
    disabled: busy,
    error: historyError,
    onNew: startNew,
    onOpen: (id) => changeHistory(async () => showConversation(await history.open(id)), 'เปิดบทสนทนาไม่สำเร็จ กรุณาลองอีกครั้ง'),
    onRemove: (id) => changeHistory(async () => {
      await history.remove(id);
      if (id === history.currentId) startNew();
    }, 'ลบไม่สำเร็จ กรุณาลองอีกครั้ง'),
    onRemoveAll: () => changeHistory(async () => {
      await history.removeAll();
      startNew();
    }, 'ลบไม่สำเร็จ กรุณาลองอีกครั้ง'),
  };

  // Keeps the newest question at the top of the view (or the end, when it is short), so a
  // tall card is read from its beginning.
  const showLast = () => {
    if (items.length) list.current?.scrollTo({ y: Math.max(0, lastItemY.current - 12), animated: false });
  };

  const lastTalk = history.conversations[0];
  const heading = dayHeading(day, today);
  const dayBar = (
    <View style={s.dayBar}>
      <Pressable accessibilityRole="button" accessibilityLabel="ดูวันก่อนหน้า" style={s.icon}
        disabled={busy} onPress={() => chooseDay(previousDayKey(day))}>
        <Ionicons name="chevron-back" size={22} color={colors.primary} />
      </Pressable>
      <View style={s.dayText}>
        <View style={s.dayRow}>
          <Pressable accessibilityRole="button" accessibilityHint="เลือกวันอื่น" disabled={busy} hitSlop={8}
            onPress={() => setChoosingDay(true)} style={s.dayRow}>
            <Text style={s.dayTitle}>
              {heading.title}
              {!!heading.date && <Text style={s.dayDate}>{`  ${heading.date}`}</Text>}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.primary} />
          </Pressable>
          {day !== today && (
            <Pressable accessibilityRole="button" disabled={busy} hitSlop={8} onPress={() => setPinnedDay(null)}>
              <Text style={s.smallLink}>กลับไปวันนี้</Text>
            </Pressable>
          )}
        </View>
        {canAsk && loaded && (
          <Pressable accessibilityRole="button" accessibilityHint="เปลี่ยนการอนุญาตให้ AI อ่านบันทึก" hitSlop={10}
            disabled={busy} onPress={() => setAsking({})} style={s.consent}>
            <Ionicons name={shared ? 'eye-outline' : 'eye-off-outline'} size={14} color={colors.inkMuted} />
            <Text style={s.note}>
              {`${providers[provider]} ${shared ? 'อ่านบันทึกของวันที่เลือกได้' : 'ไม่ได้อ่านบันทึกของคุณ'} · `}
              <Text style={s.smallLink}>เปลี่ยน</Text>
            </Text>
          </Pressable>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="ดูวันถัดไป" style={[s.icon, day === today && s.disabled]}
        accessibilityState={{ disabled: day === today }} disabled={busy || day === today}
        onPress={() => chooseDay(nextDayKey(day))}>
        <Ionicons name="chevron-forward" size={22} color={colors.primary} />
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={[s.page, wide && s.pageWide]}>
      <ChatHistory {...historyProps} wide={wide} visible={historyOpen} onClose={() => setHistoryOpen(false)} />
      <KeyboardAvoidingView style={[s.frame, wide && s.frameWide]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="กลับหน้าหลัก" style={s.icon}
            onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.replace('Tabs')}>
            <Ionicons name="arrow-back" size={23} color={colors.ink} />
          </Pressable>
          {!wide && (
            <Pressable accessibilityRole="button" accessibilityLabel="ประวัติแชต" style={s.icon} onPress={() => setHistoryOpen(true)}>
              <Ionicons name="menu" size={24} color={colors.ink} />
            </Pressable>
          )}
          <Text style={s.brand}>CalTrack AI</Text>
          <Pressable accessibilityRole="button" disabled={busy} style={s.reset} onPress={startNew}>
            <Ionicons name="create-outline" size={19} color={colors.primary} />
            <Text style={s.link}>แชทใหม่</Text>
          </Pressable>
        </View>
        {dayBar}
        <ScrollView ref={list} keyboardShouldPersistTaps="handled" contentContainerStyle={s.thread}
          onContentSizeChange={showLast}>
          {!items.length && (
            <View style={s.welcome}>
              <Text style={s.title}>{withDay('อยากรู้อะไรเกี่ยวกับ', day, today)}</Text>
              <View style={s.actionGrid}>
                {actions.map((action) => (
                  <Pressable key={action.label} accessibilityRole="button" style={[s.prompt, s.action, !!action.question && !loaded && s.disabled]}
                    disabled={!!action.question && !loaded} onPress={() => runAction(action)}>
                    <Ionicons name={action.icon} size={21} color={colors.primary} />
                    <Text style={[s.body, s.grow]}>{action.label}</Text>
                  </Pressable>
                ))}
              </View>
              {!!lastTalk && (
                <Pressable accessibilityRole="button" style={s.prompt} onPress={() => historyProps.onOpen(lastTalk.id)}>
                  <Ionicons name="chatbubbles-outline" size={21} color={colors.primary} />
                  <Text numberOfLines={1} style={[s.body, s.grow]}>{`คุยต่อ: ${lastTalk.title}`}</Text>
                </Pressable>
              )}
              <Text style={s.note}>หรือถามเรื่องอาหารทั่วไป แก้ไขก่อนส่งได้</Text>
              {starters.map(([icon, text]) => (
                <Pressable key={text} accessibilityRole="button" style={s.prompt} onPress={() => setDraft(text)}>
                  <Ionicons name={icon} size={21} color={colors.primary} />
                  <Text style={[s.body, s.grow]}>{text}</Text>
                  <Ionicons name="arrow-up-outline" size={17} color={colors.inkMuted} style={s.arrow} />
                </Pressable>
              ))}
              {hasAccount && <Text style={s.note}>บทสนทนาเก็บไว้ในบัญชีของคุณ ดูหรือลบได้ที่ประวัติแชต</Text>}
            </View>
          )}
          {items.map((item, index) => (
            <View key={item.id} style={s.item} onLayout={index === items.length - 1 ? ({ nativeEvent }) => {
              lastItemY.current = nativeEvent.layout.y;
              showLast();
            } : undefined}>
              <View style={[s.bubble, s.mine]}><Text selectable style={s.body}>{item.question}</Text></View>
              {/* Above the cards: below a tall one it would be off screen. */}
              {!!item.note && (
                <View accessibilityRole="alert" style={s.itemNote}>
                  <Ionicons name="information-circle-outline" size={20} color={colors.carbStrong} />
                  <Text style={[s.itemNoteText, s.grow]}>{item.note.text}</Text>
                  {!!item.note.action && (
                    <Pressable accessibilityRole="button" disabled={busy} hitSlop={10} onPress={() => runNote(item)}>
                      <Text style={s.link}>{item.note.action}</Text>
                    </Pressable>
                  )}
                </View>
              )}
              {item.cards.map((kind) => (
                <ChatDayCard key={kind} kind={kind} day={item.day} today={today} logsByDay={logsByDay} profile={profile}
                  logsState={logsState} onRetry={() => retryLogs()} />
              ))}
              {!!item.reply && (
                <View style={s.bubble}>
                  <Text style={s.link}>CalTrack AI · {providers[item.source]}</Text>
                  <Text selectable style={s.body}>{item.reply}</Text>
                  {!!item.usedDay && <DayFacts day={item.usedDay} today={today} logsByDay={logsByDay} profile={profile} />}
                </View>
              )}
              {!!item.options?.length && (
                <ChatChoices options={item.options} pick={!!item.add} disabled={busy}
                  onSay={(question) => ask({ question, typed: true, day })}
                  onAdd={({ text: name, note }) => (item.add
                    ? changeItem(item.id, { add: { ...amountOfDish(note), ...item.add, name }, options: undefined })
                    : startAdding(`เพิ่ม ${name}`, { name, amount: amountOfDish(note) }, day))} />
              )}
              {!!item.add && !item.options?.length && (
                <ChatAddFood request={item.add} day={item.day} today={today} logsByDay={logsByDay} logsReady={logsState === 'ready'}
                  addFoodLog={addFoodLog} removeFoodLog={removeFoodLog}
                  facts={(key) => <DayFacts day={key} today={today} logsByDay={logsByDay} profile={profile} />}
                  onSaved={(saved) => changeItem(item.id, { add: { ...item.add, saved } })}
                  onUndone={() => changeItem(item.id, { add: { ...item.add, saved: undefined } })}
                  onManual={(target) => navigation.navigate('Tabs', { screen: 'Log', params: {
                    meal: target.meal, requestedAt: Date.now(), ...(target.day !== today && { dateKey: target.day }),
                  } })} />
              )}
            </View>
          ))}
          {busy && <View style={s.pending}><ActivityIndicator color={colors.primary} />
            <Text accessibilityLiveRegion="polite" style={s.note}>กำลังตอบ…</Text></View>}
        </ScrollView>
        <View style={s.footer}>
          {!!items.length && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.quick}>
              {actions.map((action) => (
                <Pressable key={action.label} accessibilityRole="button" disabled={busy} onPress={() => runAction(action)}
                  style={[s.chip, busy && s.disabled]}>
                  <Text style={s.link}>{action.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          {history.unsaved && <Text style={s.note}>ยังบันทึกบทสนทนานี้ไม่ได้ จะลองใหม่เมื่อคุยต่อ</Text>}
          <View style={s.composer}>
            <TextInput style={s.input} placeholder="ถามเรื่องอาหารหรือการใช้แอป…" placeholderTextColor={colors.inkMuted}
              accessibilityLabel="ข้อความ" maxLength={1000} value={draft} onChangeText={setDraft}
              editable={!busy} returnKeyType="send" onSubmitEditing={send} blurOnSubmit={false} />
            <Pressable accessibilityRole="button" accessibilityLabel="ส่งข้อความ" disabled={!ready}
              style={[s.icon, s.send, !ready && s.disabled]} onPress={send}>
              <Ionicons name="arrow-up" size={23} color={colors.white} />
            </Pressable>
          </View>
          <Text style={s.note}>
            {hasAccount
              ? `${providers[provider]} ได้รับข้อความและ 5 รอบก่อนหน้า · AI อาจตอบผิดได้`
              : 'โหมดทดลองใช้สรุป กราฟ และเพิ่มอาหารได้ สมัครหรือเข้าสู่ระบบเพื่อถาม AI'}
          </Text>
        </View>
      </KeyboardAvoidingView>
      <ChatDaySheet visible={choosingDay} day={day} today={today} logsByDay={logsByDay}
        onChoose={(key) => { chooseDay(key); setChoosingDay(false); }} onClose={() => setChoosingDay(false)} />
      <ChatConsentSheet visible={!!asking} provider={provider} saving={saving} error={asking?.error}
        onAnswer={answerConsent} onClose={() => !saving && setAsking(null)} />
    </SafeAreaView>
  );
}

const row = { flexDirection: 'row', alignItems: 'center', gap: 10 };
const panel = { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18 };
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  pageWide: { flexDirection: 'row' },
  frameWide: { alignSelf: 'stretch', marginHorizontal: 'auto' },
  frame: { flex: 1, width: '100%', maxWidth: 780, alignSelf: 'center' },
  chip: { ...panel, ...row, gap: 4, minHeight: 40, paddingHorizontal: 10 },
  header: { ...row, padding: 12, borderBottomWidth: 1, borderColor: colors.border },
  icon: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  brand: { flex: 1, fontSize: 19, fontWeight: '700', color: colors.ink },
  reset: { ...row, gap: 5, padding: 10 },
  link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  thread: { flexGrow: 1, padding: 18, gap: 14 },
  welcome: { flexGrow: 1, justifyContent: 'center', gap: 12, width: '100%', maxWidth: 490, alignSelf: 'center' },
  dayBar: { ...row, gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderBottomWidth: 1, borderColor: colors.border },
  dayText: { flex: 1, alignItems: 'center', gap: 2 },
  dayRow: { ...row, gap: 6 },
  dayTitle: { color: colors.ink, fontSize: 16, lineHeight: 24, fontWeight: '700' },
  dayDate: { color: colors.inkMuted, fontSize: 13, fontWeight: '400' },
  consent: { ...row, gap: 4 },
  smallLink: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  item: { gap: 10 },
  itemNote: { ...row, gap: 8, padding: 12, borderRadius: 14, backgroundColor: colors.warnBg },
  itemNoteText: { color: colors.carbStrong, fontSize: 14, lineHeight: 22 },
  quick: { gap: 6 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  action: { flexGrow: 1, flexBasis: '40%', padding: 12, gap: 8 },
  title: { textAlign: 'center', fontWeight: '700', color: colors.ink, fontSize: 24 },
  note: { color: colors.inkMuted, textAlign: 'center', fontSize: 12, lineHeight: 19 },
  prompt: { ...panel, ...row, padding: 16 },
  arrow: { transform: [{ rotate: '45deg' }] },
  grow: { flex: 1 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 26 },
  bubble: { ...panel, alignSelf: 'flex-start', maxWidth: '92%', padding: 14, gap: 4, borderBottomLeftRadius: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primarySoft, borderBottomLeftRadius: 18, borderBottomRightRadius: 4 },
  pending: { ...row },
  footer: { paddingHorizontal: 14, paddingVertical: 8, gap: 6 },
  error: { color: colors.danger, textAlign: 'center' },
  composer: { ...panel, ...row, padding: 6, borderRadius: 28 },
  // Rounded like the box around it, so the browser's focus ring fits.
  input: { flex: 1, minWidth: 0, height: 44, paddingHorizontal: 12, borderRadius: 22, fontSize: 16, color: colors.ink },
  send: { backgroundColor: colors.primary, borderRadius: 22 },
  disabled: { opacity: 0.45 },
});
