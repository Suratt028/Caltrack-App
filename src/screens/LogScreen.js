import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { Text } from '../components/AppText';
import PressableScale from '../components/PressableScale';
import { TextInput } from '../components/AppTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fetchFocusFoods, macroEnergyShares } from '../services/foodService';
import FoodFocusPicker, { focusByKey } from '../components/FoodFocusPicker';
import { useFoodLogs, useProfile } from '../data/useUserData';
import { useApp } from '../context/AppContext';
import { isDemoUser } from '../data/demoData';
import { isOfflineError } from '../services/atlasService';
import { parseMealText, parseMealTextDemo } from '../services/mealTextService';
import { isSingleFoodName } from '../utils/mealText';
import { aiAgeProblem } from '../utils/aiAge';
import { searchByDescription } from '../services/foodService';
import FoodSearchRow from '../components/FoodSearchRow';
import FoodResultList from '../components/FoodResultList';
import QuickAddCard from '../components/QuickAddCard';
import TextEntryReview from '../components/TextEntryReview';
import RecentFoodRow from '../components/RecentFoodRow';
import Card from '../components/Card';
import PrimaryButton from '../components/PrimaryButton';
import { MEAL_LABEL, MEAL_SEGMENTS, defaultMealForNow } from '../components/MealChips';
import EmptyState from '../components/EmptyState';
import Banner from '../components/Banner';
import OfflineState from '../components/OfflineState';
import ScreenHeader from '../components/ScreenHeader';
import ScreenScroll from '../components/ScreenScroll';
import SegmentedControl from '../components/SegmentedControl';
import { POPULAR_FOODS, recentFoods, repeatEntry } from '../utils/quickPicks';
import { dayLabel, pastDayParam } from '../utils/logDate';
import { todayKey } from '../utils/calculations';
import { parseLogKcal, runManualSave, saveRepeatWithUndo } from '../utils/logScreenActions';
import useFoodSearch from '../utils/useFoodSearch';
import { formatServingUnit } from '../utils/foodPortions';
import styles from '../style/screens/LogScreenStyles';

const SEARCH_LIMIT = 20;

function DescriptionSearch({ query, renderFood }) {
  const { profile } = useProfile();
  const [foods, setFoods] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (aiAgeProblem(profile?.age) || query.length < 2 || query.length > 100) return null;
  async function search() {
    setBusy(true);
    setError('');
    try {
      setFoods(await searchByDescription(query));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card style={styles.emptyCard}>
      {foods ? (
        <>
          <Text style={styles.similarHeading}>{foods.length ? 'เมนูที่ AI แนะนำจากฐานข้อมูล' : 'ไม่พบเมนูเพิ่มเติม ลองเปลี่ยนคำค้น'}</Text>
          {foods.map(renderFood)}
        </>
      ) : (
        <>
          <Text style={styles.quickPickHint}>เมื่อกดค้นหา แอปจะส่งเฉพาะคำค้นนี้ไปยัง Cloudflare เพื่อช่วยหาชื่อเมนู</Text>
          {!!error && <Banner tone="error" message={error} />}
          <PrimaryButton title="ค้นหาจากคำบรรยายด้วย AI" loading={busy} onPress={search} />
        </>
      )}
    </Card>
  );
}
const MAX_KCAL = 10000;

/**
 * Log screen: pick a meal, then type in one box. A dish name searches the food table as
 * it is typed and "+" opens the portion screen; a sentence ("ข้าวมันไก่ 1 จาน กับชาเย็น",
 * typed or spoken) is split when sent and checked before saving. Foods can also be filled
 * in by hand, and foods logged earlier can be logged again in one tap.
 */
export default function LogScreen({ navigation, route }) {
  const { addFoodLog, removeFoodLog, logsByDay, isLogsLoading, isLogsError, retryLogs } = useFoodLogs();
  const manualPending = useRef(false);

  // Rebuilt when the screen opens, not after each save: the list must not move
  // under the user's finger between two taps.
  const [recents, setRecents] = useState(() => recentFoods(logsByDay));
  const latestLogs = useRef(logsByDay);
  latestLogs.current = logsByDay;
  useEffect(() => {
    setRecents((current) => (current.length ? current : recentFoods(logsByDay)));
  }, [logsByDay]);

  const requestedMeal = route?.params?.meal;
  const [meal, setMeal] = useState(() => requestedMeal || defaultMealForNow());

  // Home's per-meal "+" opens this tab with that meal preselected.
  useEffect(() => {
    if (requestedMeal) setMeal(requestedMeal);
  }, [requestedMeal, route?.params?.requestedAt]);

  // Home's "+" on an earlier day adds to that day. Opening this tab from the tab
  // bar always means today, so an old choice can't send food to the wrong day.
  const pastDay = pastDayParam(route?.params?.dateKey);
  const pastDayText = pastDay ? dayLabel(pastDay) : '';
  const switchToToday = useCallback(
    () => navigation.navigate('Log', { meal: defaultMealForNow(), requestedAt: Date.now() }),
    [navigation]
  );
  useEffect(() => {
    if (!pastDay) return undefined;
    return navigation.addListener('tabPress', (event) => {
      event.preventDefault();
      if (manualPending.current) return;
      switchToToday();
    });
  }, [navigation, pastDay, switchToToday]);
  const [query, setQuery] = useState('');
  const isName = isSingleFoodName(query);
  const isSentence = Boolean(query.trim()) && !isName;
  const searched = isName ? query.trim() : ''; // a sentence leaves the list below as it was

  const { user } = useApp();
  const { profile } = useProfile();
  const demo = isDemoUser(user);
  // Same rule as the server, which has the last word. The demo never reaches the AI from here.
  const aiProblem = demo ? '' : aiAgeProblem(profile?.age)?.error || '';
  const parsing = useRef(false); // blocks a second send before the next render
  const [splitting, setSplitting] = useState(false);
  const [splitError, setSplitError] = useState(null); // { message } | { offline: { timedOut } }
  const [split, setSplit] = useState(null); // the sentence being checked, see TextEntryReview
  const typeQuery = (text) => {
    setQuery(text);
    setSplitError(null);
  };
  // Home's "+" asks for another meal or day: put the review away but keep its sentence.
  useEffect(() => {
    setSplit(null);
  }, [pastDay, route?.params?.requestedAt]);

  // This screen stays open under the portion screen. Once something is saved
  // there, start fresh instead of keeping the finished search.
  const logsBeforePortion = useRef(null);
  useFocusEffect(useCallback(() => {
    logsBeforePortion.current = null;
    setRecents(recentFoods(latestLogs.current));
    setRepeated(null);
    setSavedNotice('');
  }, []));
  useEffect(() => {
    if (!logsBeforePortion.current || logsBeforePortion.current === logsByDay) return;
    logsBeforePortion.current = null;
    setQuery('');
    setFocus(null);
    setMeal(defaultMealForNow());
  }, [logsByDay]);
  const {
    results,
    searching,
    error: searchError,
    offline: searchOffline,
    retry: retrySearch,
  } = useFoodSearch(searched, SEARCH_LIMIT);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [repeatingName, setRepeatingName] = useState('');
  const repeating = useRef(false); // blocks a second tap before the next render
  const [repeated, setRepeated] = useState(null); // { message, tone, undo? }
  useEffect(() => {
    setSavedNotice('');
    setRepeated(null);
  }, [meal, pastDay, route?.params?.requestedAt]);

  // "เลือกตามสไตล์มื้อนี้": foods whose energy leans on protein / carbs / fat.
  const [focus, setFocus] = useState(null);
  const [focusFoods, setFocusFoods] = useState([]);
  const [focusLoading, setFocusLoading] = useState(false);
  const [focusError, setFocusError] = useState('');
  const [focusAttempt, setFocusAttempt] = useState(0);
  const focusInfo = focusByKey(focus);

  useEffect(() => {
    if (!focus) {
      setFocusLoading(false);
      setFocusFoods([]);
      setFocusError('');
      return undefined;
    }
    let cancelled = false;
    setFocusLoading(true);
    setFocusError('');
    fetchFocusFoods(focus, SEARCH_LIMIT)
      .then((foods) => {
        if (!cancelled) setFocusFoods(foods);
      })
      .catch((error) => {
        if (!cancelled) {
          setFocusFoods([]);
          setFocusError(error?.message || 'โหลดเมนูแนะนำไม่สำเร็จ');
        }
      })
      .finally(() => {
        if (!cancelled) setFocusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [focus, focusAttempt]);

  const badgeFor = (food) => {
    if (!focusInfo) return null;
    const share = food.focus?.share ?? macroEnergyShares(food.per100g)?.[focusInfo.key];
    if (!Number.isFinite(share)) return null;
    return { label: focusInfo.badge, share, color: focusInfo.color, ink: focusInfo.ink, soft: focusInfo.soft };
  };

  const renderFoodRow = (food) => (
    <FoodSearchRow
      key={String(food.id)}
      name={food.name}
      // What the kcal are for has its own line, so a long English name can't cut it off.
      serving={food.servingUnit ? formatServingUnit(food.servingUnit) : 'ต่อ 100 กรัม'}
      subtitle={food.nameEn}
      kcal={food.servingUnit && food.per100g?.kcal != null
        ? Number(food.per100g.kcal) * food.servingUnit.grams / 100
        : food.per100g?.kcal}
      kcalEstimated={food.estimated?.includes('kcal')}
      badge={badgeFor(food)}
      onPress={() => goToPortion(food)}
    />
  );

  // Without `food` the portion screen loads it by id.
  const openPortion = (foodId, food) => {
    logsBeforePortion.current = logsByDay;
    navigation.navigate('Portion', {
      ...(food && { food }),
      foodId: String(foodId),
      meal,
      ...(pastDay && { dateKey: pastDay }),
    });
  };
  const goToPortion = (food) => openPortion(food.foodId || food.id, food);

  const savedTo = `${MEAL_LABEL[meal]}${pastDay ? ` (${pastDayText})` : ''}`;

  const submitText = async () => {
    const text = query.trim();
    if (!text || parsing.current) return;
    parsing.current = true;
    setSplitting(true);
    setSplitError(null);
    setSavedNotice('');
    setRepeated(null);
    try {
      setSplit({ text, index: 0, ...(await (demo ? parseMealTextDemo(text) : parseMealText(text))) });
    } catch (error) {
      setSplitError(isOfflineError(error)
        ? { offline: { timedOut: Boolean(error.timedOut) } }
        : { message: error?.message || 'แยกรายการไม่สำเร็จ กรุณาลองใหม่' });
    } finally {
      parsing.current = false;
      setSplitting(false);
    }
  };

  const groupSaved = (where) => {
    // Out of the box at once: sending it again would save the same food twice.
    setQuery('');
    const more = split.index + 1 < split.groups.length;
    setSplit(more ? { ...split, index: split.index + 1 } : null);
    setSavedNotice(`บันทึกใน${where}แล้ว${more ? ' ตรวจรายการที่เหลือต่อได้เลย' : ''}`);
  };

  const openManual = () => {
    setSavedNotice('');
    setRepeated(null);
    setSaveError('');
    setManualOpen(true);
  };

  const repeatFood = async (entry) => {
    if (repeating.current) return;
    repeating.current = true;
    setRepeatingName(entry.name);
    setSavedNotice('');
    setRepeated(null);
    try {
      const undo = await saveRepeatWithUndo(repeatEntry(entry, meal), pastDay || todayKey(), addFoodLog, removeFoodLog);
      setRepeated({
        tone: 'success',
        message: `บันทึก "${entry.name}" ใน${savedTo}แล้ว`,
        undo: async () => {
          setRepeated(null);
          try {
            await undo();
          } catch (error) {
            setRepeated({ tone: 'error', message: error?.message || 'เลิกทำไม่สำเร็จ ลบรายการได้ที่หน้าหลัก' });
          }
        },
      });
    } catch (error) {
      setRepeated({ tone: 'error', message: error?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' });
    } finally {
      repeating.current = false;
      setRepeatingName('');
    }
  };

  // A different amount this time: the portion screen when the food is in the
  // database, otherwise search for the name.
  const adjustRecent = (entry) => (entry.foodId ? openPortion(entry.foodId) : typeQuery(entry.name));

  const saveManual = () => runManualSave(manualPending, async () => {
    const name = manualName.trim();
    const kcal = parseLogKcal(manualKcal);
    if (!name || saving) return;
    if (!manualKcal.trim() || !Number.isFinite(kcal) || kcal < 0 || kcal > MAX_KCAL) {
      setSaveError(`กรอกพลังงานเป็นตัวเลข 0–${MAX_KCAL.toLocaleString('th-TH')} kcal`);
      return;
    }
    setSaving(true);
    setSaveError('');
    setSavedNotice('');
    try {
      await addFoodLog({
        name,
        meal,
        kcal,
        protein: 0,
        carbs: 0,
        fat: 0,
        servings: 1,
        source: 'manual',
      }, pastDay || undefined);
      setManualName('');
      setManualKcal('');
      setManualOpen(false);
      setQuery('');
      setFocus(null);
      setSavedNotice(`บันทึก "${name}" ใน${savedTo}แล้ว`);
    } catch (error) {
      // Keep the form open (with the typed values) so the user can retry.
      setSaveError(error?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* A new key opens each review, and the list after it, at the top of the page. */}
      <ScreenScroll key={split ? `review_${split.index}` : 'list'} title="บันทึกอาหาร"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="บันทึกอาหาร"
          subtitle={split ? 'ตรวจวัน มื้อ และรายการก่อนบันทึก' : pastDay ? savedTo : `วันนี้ · ${MEAL_LABEL[meal]}`}
        />

        {pastDay && !split ? (
          <Banner
            tone="warning"
            icon="calendar-outline"
            message={`กำลังบันทึกลง${pastDayText}`}
            actionTitle="เปลี่ยนเป็นวันนี้"
            onAction={saving ? undefined : switchToToday}
            style={styles.pastDay}
          />
        ) : null}

        {/* Meal */}
        {!split && (
          <View style={styles.mealWrap}>
            <SegmentedControl options={MEAL_SEGMENTS} value={meal} onChange={(next) => {
              if (!manualPending.current) setMeal(next);
            }} label="มื้ออาหาร" />
          </View>
        )}

        {!!savedNotice && (
          <Banner tone="success" message={savedNotice} onDismiss={() => setSavedNotice('')} style={styles.repeatNotice} />
        )}
        {split ? (
          <TextEntryReview
            key={split.index}
            split={split}
            pageMeal={meal}
            pageDay={pastDay}
            addFoodLog={addFoodLog}
            onSaved={groupSaved}
            onCancel={() => {
              setSplit(null);
              setSavedNotice('');
            }}
          />
        ) : manualOpen ? (
          <Card>
            <Text style={styles.resultsTitle}>เพิ่มอาหารเอง</Text>
            <Text style={styles.formHint}>บันทึกเฉพาะพลังงาน ไม่รวมโปรตีน คาร์บ และไขมัน</Text>
            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>ชื่ออาหาร</Text>
              <TextInput
                style={styles.manualInput}
                value={manualName}
                editable={!saving}
                onChangeText={(text) => {
                  if (manualPending.current) return;
                  setSaveError('');
                  setManualName(text);
                }}
                placeholder="เช่น ข้าวกะเพราไก่"
                placeholderTextColor={colors.inkFaint}
                accessibilityLabel="ชื่ออาหาร"
                returnKeyType="done"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.fieldLabel}>พลังงาน (kcal)</Text>
              <TextInput
                style={styles.manualInput}
                value={manualKcal}
                editable={!saving}
                onChangeText={(text) => {
                  if (manualPending.current) return;
                  setSaveError('');
                  setManualKcal(text);
                }}
                placeholder="เช่น 560"
                placeholderTextColor={colors.inkFaint}
                keyboardType="decimal-pad"
                accessibilityLabel="พลังงาน (kcal)"
                returnKeyType="done"
              />
            </View>

            {!!saveError && <Banner tone="error" message={saveError} onDismiss={() => setSaveError('')} />}

            <View style={styles.manualActions}>
              <PrimaryButton
                title="บันทึก"
                compact
                icon="checkmark"
                onPress={saveManual}
                loading={saving}
                disabled={saving || !manualName.trim() || !manualKcal.trim()}
                style={[styles.actionGap, { flex: 1 }]}
              />
              <PrimaryButton
                title="ยกเลิก"
                compact
                variant="outline"
                onPress={() => {
                  if (manualPending.current) return;
                  setManualOpen(false);
                  setManualName('');
                  setManualKcal('');
                  setSaveError('');
                }}
                disabled={saving}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        ) : (
          <>
            <QuickAddCard
              text={query}
              onChangeText={typeQuery}
              onSubmit={submitText}
              submitting={splitting}
              onManual={openManual}
              voiceAccountId={demo || aiProblem ? null : user?.id}
              aiProblem={aiProblem}
              autoFocus={Platform.OS === 'web'}
            >
              {splitting && <Text style={styles.sentenceHint}>กำลังแยกรายการและค้นในฐานข้อมูล…</Text>}
              {isSentence && !splitting && !splitError && (
                <Text style={styles.sentenceHint}>กดปุ่มส่งเพื่อแยกเป็นรายการ แล้วตรวจก่อนบันทึก</Text>
              )}
              {!!splitError?.message && <Banner tone="error" message={splitError.message} style={styles.splitError} />}
              {!!splitError?.offline && (
                <View style={styles.splitError}>
                  <OfflineState timedOut={splitError.offline.timedOut} onRetry={submitText} />
                </View>
              )}
            </QuickAddCard>

            {/* Nutrient suggestions */}
            <View style={styles.focusWrap}>
              <FoodFocusPicker value={focus} onChange={setFocus} />
            </View>

            {/* Results */}
            <View style={styles.resultsHeader}>
              <Text style={styles.resultsTitle}>
                {searched ? 'อาหารที่พบ' : focusInfo ? focusInfo.listTitle : recents.length ? 'ทานล่าสุด' : 'เมนูยอดนิยม'}
              </Text>
              {!!searched && !searching && !searchError && (
                <Text style={styles.resultsCount}>{results.filter((food) => !food.similar).length} รายการ</Text>
              )}
              {!searched && focusInfo && !focusLoading && !focusError && (
                <Text style={styles.resultsCount}>{focusFoods.length} รายการ</Text>
              )}
            </View>

            {!searched && focusInfo ? (
              focusLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={focusInfo.color} />
                  <Text style={styles.loadingText}>{`กำลังเลือก${focusInfo.listTitle}…`}</Text>
                </View>
              ) : focusError ? (
                <Card style={styles.emptyCard}>
                  <EmptyState
                    icon="cloud-offline-outline"
                    title="โหลดเมนูแนะนำไม่สำเร็จ"
                    message={focusError}
                    actionTitle="ลองใหม่"
                    onAction={() => setFocusAttempt((attempt) => attempt + 1)}
                  />
                </Card>
              ) : focusFoods.length === 0 ? (
                <Card style={styles.emptyCard}>
                  <EmptyState icon="restaurant-outline" title="ยังไม่มีเมนูในหมวดนี้" message="ลองค้นหาชื่ออาหารที่ต้องการได้เลย" />
                </Card>
              ) : (
                <View>
                  <Text style={styles.focusHint}>
                    {`เรียงตามสัดส่วนพลังงานจาก${focusInfo.badge}มากที่สุด · kcal ตามปริมาณที่ระบุในแต่ละรายการ`}
                  </Text>
                  {focusFoods.map(renderFoodRow)}
                </View>
              )
            ) : !searched ? (
              <View>
                {isLogsError ? (
                  <Banner tone="error" message="โหลดประวัติอาหารไม่สำเร็จ" actionTitle="ลองอีกครั้ง" onAction={retryLogs} />
                ) : isLogsLoading ? (
                  <ActivityIndicator accessibilityLabel="กำลังโหลดประวัติอาหาร" color={colors.primary} />
                ) : null}
                {repeated ? (
                  <Banner
                    tone={repeated.tone}
                    message={repeated.message}
                    actionTitle="เลิกทำ"
                    onAction={repeated.undo}
                    onDismiss={() => setRepeated(null)}
                    style={styles.repeatNotice}
                  />
                ) : null}
                {recents.length ? (
                  recents.map((entry) => (
                    <RecentFoodRow
                      key={entry.name}
                      entry={entry}
                      busy={repeatingName === entry.name}
                      disabled={!!repeatingName}
                      onRepeat={() => repeatFood(entry)}
                      onAdjust={() => adjustRecent(entry)}
                    />
                  ))
                ) : (
                  <View style={styles.chipRow}>
                    {POPULAR_FOODS.map((name) => (
                      <PressableScale
                        key={name}
                        onPress={() => typeQuery(name)}
                        accessibilityRole="button"
                        accessibilityLabel={`ค้นหา ${name}`}
                        style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                      >
                        <Text style={styles.chipText} numberOfLines={1}>{name}</Text>
                      </PressableScale>
                    ))}
                  </View>
                )}
                <Text style={styles.quickPickHint}>
                  {recents.length
                    ? `แตะชื่อเพื่อปรับปริมาณ หรือกด “บันทึกซ้ำ” เพื่อเพิ่มลง${savedTo}ทันที`
                    : 'แตะเพื่อค้นหา หรือพิมพ์ชื่ออาหารได้ทั้งไทยและอังกฤษ'}
                </Text>
              </View>
            ) : searching ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>กำลังค้นหา…</Text>
              </View>
            ) : searchOffline ? (
              <Card style={styles.emptyCard}>
                <OfflineState
                  timedOut={searchOffline.timedOut}
                  onRetry={retrySearch}
                />
              </Card>
            ) : searchError ? (
              <Banner tone="error" message={searchError} />
            ) : results.length === 0 ? (
              <Card style={styles.emptyCard}>
                <EmptyState
                  icon="restaurant-outline"
                  title={`ไม่พบเมนูที่ตรงกับ “${searched}”`}
                  message="ลองใช้ชื่อสั้นลง หรือกรอกพลังงานเอง"
                  actionTitle="กรอกเอง"
                  onAction={() => {
                    if (!manualName && !manualKcal) setManualName(searched);
                    setManualOpen(true);
                  }}
                />
              </Card>
            ) : (
              <View><FoodResultList foods={results} renderFood={renderFoodRow} headingStyle={styles.similarHeading} /></View>
            )}

            {!!searched && !searching && !searchError && !searchOffline && results.every(food => food.similar) && (
              <DescriptionSearch key={searched} query={searched} renderFood={renderFoodRow} />
            )}
            {/* Gentle info notice */}
            <View style={styles.noticeCard}>
              <Ionicons name="information-circle" size={20} color={colors.primaryDark} style={styles.noticeIcon} />
              <View style={styles.noticeTextCol}>
                <Text style={styles.noticeText}>เลือก + เพื่อปรับปริมาณก่อนบันทึก</Text>
                <Text style={styles.noticeSub}>ข้อมูลโภชนาการอาจต่างกันตามสูตรและวัตถุดิบ</Text>
              </View>
            </View>
          </>
        )}
      </ScreenScroll>
    </SafeAreaView>
  );
}
