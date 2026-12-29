import React, { useRef, useState } from 'react';
import { View, Image, ActivityIndicator, Pressable, Switch } from 'react-native';
import { Text } from '../components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing } from '../theme/colors';
import PrimaryButton from '../components/PrimaryButton';
import FoodResultList from '../components/FoodResultList';
import Card from '../components/Card';
import AdultConfirm from '../components/AdultConfirm';
import FoodScanReview from '../components/FoodScanReview';
import MealChips, { MEAL_LABEL, defaultMealForNow } from '../components/MealChips';
import EntryDayPicker from '../components/EntryDayPicker';
import QuickAddCard from '../components/QuickAddCard';
import Banner from '../components/Banner';
import OfflineState from '../components/OfflineState';
import ScreenHeader from '../components/ScreenHeader';
import ScreenScroll from '../components/ScreenScroll';
import { useApp } from '../context/AppContext';
import { useFoodLogActions, useProfile } from '../data/useUserData';
import { isOfflineError } from '../services/atlasService';
import { isDemoUser } from '../data/demoData';
import { analyzeFoodImage, analyzeFoodImageTrial, prepareScanImage } from '../services/aiVisionService';
import { parseMealText, parseMealTextDemo } from '../services/mealTextService';
import useFoodSearch from '../utils/useFoodSearch';
import { isSingleFoodName } from '../utils/mealText';
import { aiAgeProblem } from '../utils/aiAge';
import { dayLabel } from '../utils/logDate';
import { todayKey } from '../utils/calculations';
import { formatServingUnit } from '../utils/foodPortions';
import { hapticSuccess } from '../utils/haptics';
import styles from '../style/screens/ScanScreenStyles';

import { validScan, reviewName, servingGrams } from '../utils/scanReview';

const SEARCH_LIMIT = 8;
// The day this entry is saved to: a date key, null when the user has to choose, or this,
// which means "today" at the moment of saving.
const TODAY = '';

const DAY_PROBLEMS = {
  future: 'ยังบันทึกอาหารล่วงหน้าไม่ได้ เลือกวันนี้หรือวันที่ผ่านมา',
  unclear: 'ไม่แน่ใจว่าหมายถึงวันไหน เลือกวันที่บันทึก',
};

function photoRatio(asset) {
  const ratio = Number(asset?.width) / Number(asset?.height);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}

function FoodBoxOverlays({ items = [] }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return items.map((item, index) => {
    if (!Array.isArray(item.box_2d) || item.box_2d.length !== 4) return null;
    const [ymin, xmin, ymax, xmax] = item.box_2d.map((value) =>
      Math.max(0, Math.min(1000, Number(value)))
    );
    if (![ymin, xmin, ymax, xmax].every(Number.isFinite) || ymax <= ymin || xmax <= xmin) return null;

    return (
      <View
        key={`${item.name_th || 'food'}_${index}`}
        style={{
          position: 'absolute',
          top: `${ymin / 10}%`,
          left: `${xmin / 10}%`,
          width: `${(xmax - xmin) / 10}%`,
          height: `${(ymax - ymin) / 10}%`,
          borderWidth: 2,
          borderColor: colors.primary,
          pointerEvents: 'none', // แก้จาก prop pointerEvents บน View มาไว้ใน style
        }}
      >
        {/* Same number as the item's card in the review below. */}
        <Text
          style={{
            alignSelf: 'flex-start',
            minWidth: 22,
            textAlign: 'center',
            backgroundColor: colors.primary,
            color: '#fff',
            fontSize: 13,
            fontWeight: '700',
          }}
          accessibilityLabel={`รายการที่ ${index + 1} ${item.name_th || ''}`}
        >
          {index + 1}
        </Text>
      </View>
    );
  });
}

export default function ScanScreen({ navigation }) {
  const { user } = useApp();
  const { addFoodLog } = useFoodLogActions();
  const { profile } = useProfile();
  const demo = isDemoUser(user);
  // Same rule as the server, which has the last word. The demo's age is made up, so it asks.
  const aiProblem = demo ? '' : aiAgeProblem(profile?.age)?.error || '';
  const [adult, setAdult] = useState(false);
  const scanProblem = demo && !adult ? 'ยืนยันอายุในกรอบ "สแกนอาหารด้วยกล้อง" ด้านล่างก่อนใช้สแกน' : aiProblem;
  const [imageUri, setImageUri] = useState(null);
  const [lastScan, setLastScan] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [analysisError, setAnalysisError] = useState('');
  const [notice, setNotice] = useState('');
  const [meal, setMeal] = useState(defaultMealForNow);
  const [saved, setSaved] = useState(false);
  const [foodQuery, setFoodQuery] = useState('');
  const searchingName = Boolean(foodQuery.trim()) && isSingleFoodName(foodQuery);
  const {
    results: foodResults,
    searching: searchingFoods,
    error: foodSearchError,
    offline: foodSearchOffline,
    retry: retryFoodSearch,
  } = useFoodSearch(searchingName ? foodQuery : '', SEARCH_LIMIT);
  const [day, setDay] = useState(TODAY);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState(null); // { message } | { offline: { timedOut } }
  const [analysisOffline, setAnalysisOffline] = useState(null);
  const [storeImageConsent, setStoreImageConsent] = useState(false);

  const busy = useRef(false);
  const runAiAnalysis = async (asset, storeImage) => {
    if (busy.current) return;
    busy.current = true;
    setAnalyzing(true);
    setResult(null);
    setSaved(false);
    setAnalysisError('');
    setAnalysisOffline(null);
    setNotice('');
    setDay(TODAY);
    // Keep the consent given for this photo, so a retry doesn't drop it.
    setLastScan({ asset, storeImage });

    try {
      const upload = await prepareScanImage(asset);
      // The demo has no account, so it uses the guest trial scan (nothing stored).
      const aiResult = demo
        ? await analyzeFoodImageTrial(upload.base64, upload.mimeType, { adultConfirmed: adult })
        : await analyzeFoodImage(upload.base64, upload.mimeType, user?.id, storeImage);
      if (!validScan(aiResult)) throw new Error('ผลสแกนไม่สมบูรณ์ กรุณาลองใหม่');
      setResult({ ...aiResult, reviewKey: aiResult.scanId || `scan_${Date.now()}` });
    } catch (err) {
      console.error('Analysis error:', err);
      if (isOfflineError(err)) setAnalysisOffline({ timedOut: !!err.timedOut });
      setAnalysisError(err.message || 'วิเคราะห์ภาพไม่สำเร็จ กรุณาลองใหม่หรือค้นหาอาหารด้วยตนเอง');
    } finally {
      busy.current = false;
      setAnalyzing(false);
    }
  };

  const pickFrom = async (source) => {
    if (busy.current || scanProblem) return;
    busy.current = true;
    let res;
    try {
      setNotice('');
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setNotice(
          source === 'camera'
            ? 'ต้องอนุญาตให้ใช้กล้องก่อนจึงจะสแกนได้ หรือเลือกจากคลังภาพแทน'
            : 'ต้องอนุญาตให้เข้าถึงรูปภาพก่อนจึงจะเลือกจากคลังภาพได้'
        );
        return;
      }

      const picker = source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      res = await picker({ quality: 0.7, base64: true, allowsEditing: true, aspect: [1, 1] });
    } catch {
      setNotice('เปิดกล้องหรือคลังภาพไม่ได้ กรุณาลองใหม่');
      return;
    } finally {
      busy.current = false;
    }
    if (!res?.canceled && !res?.assets?.[0]?.uri) {
      setNotice('อ่านรูปภาพไม่ได้ กรุณาเลือกรูปใหม่');
      return;
    }
    if (!res.canceled && res.assets?.[0]?.uri) {
      setImageUri(res.assets[0].uri);
      runAiAnalysis(res.assets[0], storeImageConsent);
      setStoreImageConsent(false);
    }
  };

  // One day and meal at a time: a log entry holds one of each.
  const showGroup = (text, { groups, unsure, aiUnavailable }, index) => {
    const group = groups[index];
    const unsaid = group.dayStatus === 'unsaid';
    setDay(unsaid ? TODAY : group.dateKey);
    // The clock can suggest a meal for today, but not for a day that has passed.
    setMeal(group.meal || (group.dateKey === todayKey() ? defaultMealForNow() : null));
    setResult({
      source: 'text_entry',
      reviewKey: `text_${Date.now()}_${index}`,
      items: group.items,
      scanId: null,
      text,
      groups,
      index,
      unsure,
      aiUnavailable,
      dayProblem: DAY_PROBLEMS[group.dayStatus],
    });
  };

  const submitText = async () => {
    const text = foodQuery.trim();
    if (!text || busy.current) return;
    busy.current = true;
    setParsing(true);
    setParseError(null);
    setNotice('');
    setSaved(false);
    try {
      const split = demo ? await parseMealTextDemo(text) : await parseMealText(text);
      showGroup(text, split, 0);
    } catch (error) {
      setParseError(isOfflineError(error)
        ? { offline: { timedOut: Boolean(error.timedOut) } }
        : { message: error.message || 'แยกรายการไม่สำเร็จ กรุณาลองใหม่' });
    } finally {
      busy.current = false;
      setParsing(false);
    }
  };

  const changeText = (text) => {
    setFoodQuery(text);
    setParseError(null);
  };

  const openManualForm = () => navigation.navigate('Log', { manual: true, meal: defaultMealForNow(), requestedAt: Date.now() });

  const selectFoodFromDatabase = (food) => {
    if (busy.current) return;
    setDay(TODAY);
    setImageUri(null);
    setLastScan(null);
    setFoodQuery('');
    setSaved(false);
    setAnalysisError('');
    setAnalysisOffline(null);
    setNotice('');
    setStoreImageConsent(false);
    setResult({
      reviewKey: `manual_${Date.now()}`,
      items: [{
        name_th: food.name,
        name_en: food.nameEn,
        foodId: food.foodId,
        per100g: food.per100g,
        servingUnit: food.servingUnit || null,
        estimated_grams: null,
        estimated_nutrition: null,
        confidence: 1,
      }],
      reference_object: '',
      source: 'database_search',
      scanId: null,
    });
  };

  const confirmAdd = async ({ items, totals }) => {
    await addFoodLog({
      name: reviewName(items),
      meal,
      kcal: totals.kcal,
      protein: totals.protein,
      carbs: totals.carbs,
      fat: totals.fat,
      fiber: totals.fiber,
      sugar: totals.sugar,
      sodium: totals.sodium,
      calcium: totals.calcium,
      iron: totals.iron,
      vitaminC: totals.vitaminC,
      items,
      // What the AI said, kept for feedback; the database candidate lists aren't needed in the log.
      aiPredictions: result?.source === 'gemini_vision'
        ? result.items.map(({ candidates: _candidates, ...prediction }) => prediction)
        : undefined,
      feedbackCapturedAt: result?.source === 'gemini_vision' ? new Date().toISOString() : undefined,
      servings: 1,
      source: result?.source || 'ai_scan',
      scanId: result?.scanId || null,
    }, day || undefined, String(result.reviewKey));
    hapticSuccess();
    const { groups = [], index = 0 } = result;
    if (index + 1 < groups.length) {
      setNotice(`บันทึก${savedTo}แล้ว ตรวจรายการที่เหลือต่อได้เลย`);
      showGroup(result.text, result, index + 1);
      return;
    }
    setNotice('');
    setSaved(true);
  };

  const reset = () => {
    if (busy.current) return;
    setFoodQuery('');
    setParseError(null);
    setDay(TODAY);
    setMeal(defaultMealForNow());
    setImageUri(null);
    setLastScan(null);
    setResult(null);
    setSaved(false);
    setAnalysisError('');
    setAnalysisOffline(null);
    setNotice('');
    setStoreImageConsent(false);
  };

  const isRealAi = result?.source === 'gemini_vision';
  const fromText = result?.source === 'text_entry';
  // Back to the sentence to correct it, unless part of it is saved already.
  const canEditText = fromText && result.index === 0 && !saved;
  const leaveReview = () => {
    if (!canEditText) {
      reset();
      return;
    }
    reset();
    setFoodQuery(result.text);
  };

  const today = todayKey();
  const shownDay = day === TODAY ? today : day;
  const savedTo = `${MEAL_LABEL[meal] || ''} (${dayLabel(shownDay, today)})`;
  const saveBlocked = !shownDay ? 'เลือกวันที่บันทึกก่อน' : !meal ? 'เลือกมื้ออาหารก่อนบันทึก' : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* A new key starts each meal of a sentence at the top of the page. */}
      <ScreenScroll key={fromText ? `text_${result.index}` : 'scan'} title="สแกนอาหารด้วย AI" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenHeader
          title="สแกนอาหารด้วย AI"
          subtitle={aiProblem ? 'พิมพ์หรือค้นหาเมนู แล้วบันทึกมื้ออาหารได้เลย' : 'ถ่ายรูปมื้ออาหาร แล้วให้ระบบช่วยประเมินแคลอรี่เบื้องต้นให้'}
        />

        {!!notice && <Banner tone="warning" message={notice} onDismiss={() => setNotice('')} style={{ marginBottom: spacing.md }} />}

        {/* Hidden during a review, which would otherwise open below the fold. */}
        {!imageUri && !result && (
          <View>
            {/* One box for both: a dish name lists matches as it is typed, a sentence is split when sent. */}
            <QuickAddCard
              text={foodQuery}
              onChangeText={changeText}
              onSubmit={submitText}
              submitting={parsing}
              onPhoto={pickFrom}
              onManual={openManualForm}
              voiceAccountId={demo || aiProblem ? null : user?.id}
              aiProblem={aiProblem}
              photoProblem={scanProblem}
            >
              {parseError?.message && <Banner tone="error" message={parseError.message} style={styles.searchOffline} />}
              {parseError?.offline && (
                <View style={styles.searchOffline}>
                  <OfflineState timedOut={parseError.offline.timedOut} onRetry={submitText} />
                </View>
              )}
              {parsing && <Text style={styles.noSearchResults}>กำลังแยกรายการและค้นในฐานข้อมูล…</Text>}
              {searchingFoods && <ActivityIndicator size="small" color={colors.primary} style={styles.searchOffline} />}
              {!parseError && !searchingFoods && foodSearchOffline && (
                <View style={styles.searchOffline}>
                  <OfflineState
                    timedOut={foodSearchOffline.timedOut}
                    onRetry={retryFoodSearch}
                  />
                </View>
              )}
              {!parseError && !searchingFoods && !foodSearchOffline && Boolean(foodSearchError) && (
                <Text style={styles.noSearchResults}>{foodSearchError}</Text>
              )}
              {searchingName && !parsing && !parseError && !searchingFoods && !foodSearchOffline && !foodSearchError && foodResults.length === 0 && (
                <Text style={styles.noSearchResults}>ไม่พบเมนูชื่อนี้ กดปุ่มส่งเพื่อให้ช่วยหาจากข้อความ</Text>
              )}
              {!parsing && !searchingFoods && foodResults.length > 0 && (
                <View style={styles.searchResults}>
                  <FoodResultList
                    foods={foodResults}
                    renderFood={(food) => (
                      <Pressable
                        key={food.id}
                        onPress={() => selectFoodFromDatabase(food)}
                        accessibilityRole="button"
                        accessibilityLabel={`เลือก ${food.name}`}
                        style={({ pressed }) => [styles.searchResultItem, pressed && { opacity: 0.7 }]}
                      >
                        <View style={styles.searchResultIcon}>
                          <Ionicons name="restaurant-outline" size={17} color={colors.primary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.searchResultName} numberOfLines={1}>{food.name}</Text>
                          <Text style={styles.searchResultMeta}>
                            {food.estimated?.includes('kcal') || food.servingUnit ? '≈' : ''}
                            {food.per100g?.kcal == null
                              ? '—'
                              : Math.round(
                                  Number(food.per100g.kcal) *
                                    servingGrams(food.servingUnit) /
                                    100
                                )}{' '}
                            kcal {food.servingUnit
                              ? `/ ${formatServingUnit(food.servingUnit)}`
                              : '/ 100 กรัม'}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
                      </Pressable>
                    )}
                  />
                </View>
              )}
            </QuickAddCard>

            {aiProblem ? (
              <View style={styles.scanHero}>
                <View style={styles.scanHeroIcon}><Ionicons name="camera-outline" size={34} color={colors.primary} /></View>
                <Text style={styles.scanHeroTitle}>ยังใช้สแกนด้วย AI ไม่ได้</Text>
                <Text style={styles.scanHeroText}>{aiProblem}</Text>
              </View>
            ) : (
            <>
            <View style={styles.scanHero}>
              <View style={styles.scanHeroIcon}><Ionicons name="camera" size={34} color={colors.primary} /></View>
              <Text style={styles.scanHeroTitle}>สแกนอาหารด้วยกล้อง</Text>
              <Text style={styles.scanHeroText}>ถ่ายให้เห็นอาหารทั้งจานในที่ที่มีแสงพอ เพื่อให้ AI ประเมินได้แม่นขึ้น</Text>

              {demo && <AdultConfirm value={adult} onChange={setAdult} />}
              <PrimaryButton
                title="เริ่มสแกนด้วยกล้อง"
                icon="camera"
                disabled={Boolean(scanProblem)}
                onPress={() => pickFrom('camera')}
                style={{ width: '100%', marginTop: spacing.md }}
              />
              <View style={styles.consentRow}>
                <Switch
                  value={storeImageConsent}
                  onValueChange={setStoreImageConsent}
                  trackColor={{ false: colors.handle, true: colors.primary }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel="ยินยอมให้เก็บรูปสแกนเพื่อทบทวนผล"
                />
                {/* The text toggles too: the switch alone is a small target. */}
                <Pressable
                  onPress={() => setStoreImageConsent((stored) => !stored)}
                  accessible={false}
                  focusable={false}
                  style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={[styles.consentText, { flex: 0 }]}>
                    เก็บรูปนี้ไว้ทบทวนผลภายหลัง (ไม่บังคับ)
                  </Text>
                </Pressable>
              </View>
              <View style={styles.stepsRow}>
                <View style={styles.stepItem}>
                  <View style={styles.stepIcon}><Ionicons name="camera-outline" size={15} color={colors.primary} /></View>
                  <Text style={styles.stepText}>จัดจานให้อยู่ในกรอบ อย่าให้มือบัง</Text>
                </View>
                <View style={styles.stepItem}>
                  <View style={styles.stepIcon}><Ionicons name="sunny-outline" size={15} color={colors.primary} /></View>
                  <Text style={styles.stepText}>ถ่ายในที่แสงสว่าง เลี่ยงเงาที่บังอาหาร</Text>
                </View>
                <View style={styles.stepItem}>
                  <View style={styles.stepIcon}><Ionicons name="create-outline" size={15} color={colors.primary} /></View>
                  <Text style={styles.stepText}>ตรวจสอบชื่อและปริมาณก่อนบันทึกทุกครั้ง</Text>
                </View>
              </View>
            </View>

            <Banner
              tone="info"
              icon="information-circle-outline"
              message="ค่าที่ได้จากการประเมินเป็นเพียงค่าประมาณ ไม่ใช่คำแนะนำทางการแพทย์หรือโภชนาการ"
              style={{ marginBottom: spacing.md }}
            />

            <Text style={styles.sectionTitle}>หรือเลือกรูปจากคลังภาพ</Text>
            <View style={styles.actionsRow}>
              <PrimaryButton title="เลือกจากคลังภาพ" variant="outline" icon="images-outline" onPress={() => pickFrom('library')} disabled={Boolean(scanProblem)} style={{ flex: 1 }} />
            </View>
            </>
            )}
          </View>
        )}

        {Boolean(imageUri) && (
          <Card style={styles.imageCard}>
            {/* The photo's own shape: browsers don't crop to a square, and stretching
                distorted the food. The boxes are percentages of the full image. */}
            <View style={{ position: 'relative', width: '100%', aspectRatio: photoRatio(lastScan?.asset) }}>
              <Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="stretch" />
              <FoodBoxOverlays items={result?.items} />
            </View>
          </Card>
        )}

        {Boolean(analysisError) && !analyzing && (
          <View style={{ marginTop: spacing.md }}>
            {analysisOffline ? (
              <OfflineState
                timedOut={analysisOffline.timedOut}
                message={
                  analysisOffline.timedOut
                    ? 'ส่งรูปไปวิเคราะห์ไม่ทันเวลา การเชื่อมต่ออาจช้า ลองวิเคราะห์อีกครั้งได้เลย'
                    : 'ส่งรูปไปวิเคราะห์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองวิเคราะห์อีกครั้ง'
                }
              />
            ) : (
              <Banner tone="error" message={analysisError} />
            )}
            <View style={[styles.actionsRow, { marginTop: spacing.md }]}>
              {lastScan && (
                <PrimaryButton
                  title="ลองวิเคราะห์อีกครั้ง"
                  icon="refresh"
                  onPress={() => runAiAnalysis(lastScan.asset, lastScan.storeImage)}
                  style={[styles.actionGap, { flex: 1 }]}
                />
              )}
              <PrimaryButton title="สแกนใหม่" variant="outline" onPress={reset} style={{ flex: 1 }} />
            </View>
          </View>
        )}

        {analyzing && (
          <Card style={{ marginTop: spacing.md }}>
            <View style={styles.analyzingBox}>
              <ActivityIndicator color={colors.primary} size="large" />
              <Text style={styles.analyzingText}>กำลังวิเคราะห์ภาพอาหาร...</Text>
              <Text style={styles.analyzingHint}>ขั้นตอนนี้อาจใช้เวลาประมาณ 5–15 วินาที กรุณารอสักครู่</Text>
            </View>
          </Card>
        )}

        {Boolean(result) && !analyzing && (
          <Card style={{ marginTop: spacing.md }}>
            {saved ? (
              <View style={styles.successState}>
                <View style={styles.successIcon}>
                  <Ionicons name="checkmark" size={38} color={colors.primary} />
                </View>
                <Text style={styles.successTitle}>บันทึกมื้อนี้แล้ว</Text>
                <Text style={styles.successText}>{`บันทึกใน${savedTo} ดูรายการและยอดสารอาหารได้ที่หน้าหลัก`}</Text>
                <View style={styles.successActions}>
                  <PrimaryButton title={fromText ? 'เพิ่มรายการอีก' : 'สแกนมื้อถัดไป'} onPress={reset} style={[styles.actionGap, { flex: 1 }]} />
                  <PrimaryButton title="กลับหน้าหลัก" variant="outline" onPress={() => navigation.navigate('Home')} style={{ flex: 1 }} />
                </View>
              </View>
            ) : (
              <>
                <View style={[styles.demoTag, isRealAi && { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.demoTagText, isRealAi && { color: colors.primaryDark }]}>
                    {isRealAi ? 'วิเคราะห์โดย Vision AI' : fromText ? 'แยกจากข้อความ' : 'เลือกจากฐานข้อมูล'}
                  </Text>
                </View>
                {fromText && (
                  <Text style={styles.typedText}>
                    {`“${result.text}”${result.groups.length > 1 ? ` · มื้อที่ ${result.index + 1} จาก ${result.groups.length}` : ''}`}
                  </Text>
                )}
                {fromText && result.aiUnavailable && (
                  <Banner tone="warning" message="ตอนนี้ AI ช่วยแยกไม่ได้ ระบบแยกแบบง่ายให้แทน ตรวจว่ารายการครบไหม" style={styles.mealSection} />
                )}
                {fromText && result.unsure && !result.aiUnavailable && (
                  <Banner tone="info" message="ระบบแยกรายการตามที่พิมพ์ ตรวจว่ารายการครบไหม" style={styles.mealSection} />
                )}
                {fromText && day === null && Boolean(result.dayProblem) && (
                  <Banner tone="warning" icon="calendar-outline" message={result.dayProblem} style={styles.mealSection} />
                )}
                <View style={styles.mealSection}>
                  <EntryDayPicker value={shownDay} onChange={setDay} />
                </View>
                <View style={styles.mealSection}>
                  <MealChips value={meal} onChange={setMeal} />
                </View>
                <FoodScanReview
                  key={result.reviewKey}
                  analysis={result}
                  onConfirm={confirmAdd}
                  onReset={leaveReview}
                  saveBlocked={saveBlocked}
                  cancelTitle={fromText ? (canEditText ? 'กลับไปแก้ข้อความ' : 'ไม่บันทึกมื้อที่เหลือ') : undefined}
                />
              </>
            )}
          </Card>
        )}
      </ScreenScroll>
    </SafeAreaView>
  );
}
