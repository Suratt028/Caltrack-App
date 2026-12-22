import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { Text } from '../components/AppText';
import { TextInput } from '../components/AppTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { fetchFocusFoods, macroEnergyShares, searchNutritionFoods } from '../services/foodService';
import FoodFocusPicker, { focusByKey } from '../components/FoodFocusPicker';
import { isOfflineError } from '../services/atlasService';
import { useFoodLogs } from '../data/useUserData';
import FoodSearchRow from '../components/FoodSearchRow';
import Card from '../components/Card';
import PrimaryButton from '../components/PrimaryButton';
import { defaultMealForNow } from '../components/MealChips';
import EmptyState from '../components/EmptyState';
import Banner from '../components/Banner';
import OfflineState from '../components/OfflineState';
import ScreenHeader from '../components/ScreenHeader';
import SegmentedControl from '../components/SegmentedControl';
import { POPULAR_FOODS, recentFoodNames } from '../utils/quickPicks';
import { formatServingUnit } from '../utils/foodPortions';
import styles from '../style/screens/LogScreenStyles';

const SEARCH_DEBOUNCE_MS = 200;
const SEARCH_LIMIT = 20;

// Short meal labels — same wording as the web prototype (meals.*Short).
const MEAL_OPTIONS = [
  { value: 'breakfast', label: 'เช้า' },
  { value: 'lunch', label: 'กลางวัน' },
  { value: 'dinner', label: 'เย็น' },
  { value: 'snack', label: 'ว่าง' },
];

/**
 * Log search screen (mirrors the web LogSearchScreen): pick a meal, search the
 * real food service, jump to the portion screen with "+", or add a food manually.
 */
export default function LogScreen({ navigation, route }) {
  const { addFoodLog, logsByDay } = useFoodLogs();
  const recentNames = useMemo(() => recentFoodNames(logsByDay), [logsByDay]);
  const requestedMeal = route?.params?.meal;
  const [meal, setMeal] = useState(() => requestedMeal || defaultMealForNow());

  // Home's per-meal "+" opens this tab with that meal preselected.
  useEffect(() => {
    if (requestedMeal) setMeal(requestedMeal);
  }, [requestedMeal, route?.params?.requestedAt]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  // Set (to { timedOut }) when the server couldn't be reached, so we show an offline state.
  const [searchOffline, setSearchOffline] = useState(null);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Debounced search of the server's food database (with stale-response guard).
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setSearchError('');
      setSearchOffline(null);
      return undefined;
    }
    let cancelled = false;
    setSearching(true);
    setSearchError('');
    setSearchOffline(null);
    const timer = setTimeout(async () => {
      try {
        const data = await searchNutritionFoods(trimmed, SEARCH_LIMIT);
        if (!cancelled) setResults(Array.isArray(data) ? data : []);
      } catch (error) {
        if (!cancelled) {
          setResults([]);
          if (isOfflineError(error)) setSearchOffline({ timedOut: !!error.timedOut });
          setSearchError(error?.message || 'ค้นหาอาหารไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searchAttempt]);

  // "เลือกตามสไตล์มื้อนี้": foods whose energy leans on protein / carbs / fat.
  const [focus, setFocus] = useState(null);
  const [focusFoods, setFocusFoods] = useState([]);
  const [focusLoading, setFocusLoading] = useState(false);
  const [focusError, setFocusError] = useState('');
  const [focusAttempt, setFocusAttempt] = useState(0);
  const focusInfo = focusByKey(focus);

  useEffect(() => {
    if (!focus) {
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
      subtitle={[
        food.nameEn,
        food.servingUnit
          ? formatServingUnit(food.servingUnit)
          : 'ต่อ 100 กรัม',
      ].filter(Boolean).join(' · ')}
      kcal={food.servingUnit && food.per100g?.kcal != null
        ? Number(food.per100g.kcal) * food.servingUnit.grams / 100
        : food.per100g?.kcal}
      kcalEstimated={food.estimated?.includes('kcal')}
      badge={badgeFor(food)}
      onPress={() => goToPortion(food)}
    />
  );

  const goToPortion = (food) => {
    navigation.navigate('Portion', {
      food,
      foodId: String(food.foodId || food.id),
      meal,
    });
  };

  const saveManual = async () => {
    const name = manualName.trim();
    if (!name || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      await addFoodLog({
        name,
        meal,
        kcal: Number(manualKcal) || 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        servings: 1,
        source: 'manual',
      });
      setManualName('');
      setManualKcal('');
      setManualOpen(false);
    } catch (error) {
      // Keep the form open (with the typed values) so the user can retry.
      setSaveError(error?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="บันทึกอาหาร" subtitle="เลือกมื้อ แล้วค้นหาอาหารที่ทาน" />

        {/* Meal */}
        <View style={styles.mealWrap}>
          <SegmentedControl options={MEAL_OPTIONS} value={meal} onChange={setMeal} label="มื้ออาหาร" />
        </View>

        {/* Search field */}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={20} color={colors.inkMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="ค้นหาอาหาร เช่น ข้าวกะเพราไก่"
            placeholderTextColor={colors.inkFaint}
            returnKeyType="search"
            autoFocus
            accessibilityLabel="ค้นหาอาหาร"
          />
          {query.length > 0 && (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="ล้างคำค้น"
              style={({ pressed }) => [styles.clearBtn, pressed && styles.clearBtnPressed]}
            >
              <Ionicons name="close" size={20} color={colors.inkMuted} />
            </Pressable>
          )}
        </View>

        {/* Meal style: protein / carbs / fat */}
        <View style={styles.focusWrap}>
          <FoodFocusPicker value={focus} onChange={setFocus} />
        </View>

        {/* Results */}
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>
            {!query.trim() && focusInfo ? focusInfo.listTitle : 'อาหารที่พบ'}
          </Text>
          {!!query.trim() && !searching && !searchError && (
            <Text style={styles.resultsCount}>{results.length} รายการ</Text>
          )}
          {!query.trim() && focusInfo && !focusLoading && !focusError && (
            <Text style={styles.resultsCount}>{focusFoods.length} รายการ</Text>
          )}
        </View>

        {!query.trim() && focusInfo ? (
          focusLoading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={focusInfo.color} />
              <Text style={styles.loadingText}>{`กำลังเลือก${focusInfo.listTitle}…`}</Text>
            </View>
          ) : focusError ? (
            <Banner
              tone="error"
              message={focusError}
              onDismiss={() => setFocusAttempt((attempt) => attempt + 1)}
            />
          ) : focusFoods.length === 0 ? (
            <Card style={styles.emptyCard}>
              <EmptyState icon="restaurant-outline" title="ยังไม่มีเมนูในหมวดนี้" message="ลองค้นหาชื่ออาหารที่ต้องการได้เลย" />
            </Card>
          ) : (
            <View>
              <Text style={styles.focusHint}>
                {`เรียงจากเมนูที่พลังงานส่วนใหญ่มาจาก${focusInfo.badge}มากที่สุด · ค่าต่อ 100 กรัม`}
              </Text>
              {focusFoods.map(renderFoodRow)}
            </View>
          )
        ) : !query.trim() ? (
          <View>
            <Text style={styles.quickPickTitle}>{recentNames.length ? 'ทานล่าสุด' : 'เมนูยอดนิยม'}</Text>
            <View style={styles.chipRow}>
              {(recentNames.length ? recentNames : POPULAR_FOODS).map((name) => (
                <Pressable
                  key={name}
                  onPress={() => setQuery(name)}
                  accessibilityRole="button"
                  accessibilityLabel={`ค้นหา ${name}`}
                  style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                >
                  <Text style={styles.chipText} numberOfLines={1}>{name}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.quickPickHint}>
              แตะเพื่อค้นหา หรือพิมพ์ชื่ออาหารได้ทั้งไทยและอังกฤษ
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
              onRetry={() => setSearchAttempt((attempt) => attempt + 1)}
            />
          </Card>
        ) : searchError ? (
          <Banner tone="error" message={searchError} />
        ) : results.length === 0 ? (
          <Card style={styles.emptyCard}>
            <EmptyState
              icon="restaurant-outline"
              title={`ไม่พบเมนูที่ตรงกับ “${query}”`}
              message="ลองพิมพ์คำอื่นสั้นลง หรือเพิ่มชื่ออาหารและโภชนาการเองได้เลย"
            />
          </Card>
        ) : (
          <View>{results.map(renderFoodRow)}</View>
        )}

        {/* Add manually */}
        <View style={styles.manualSection}>
          <Pressable
            onPress={() => setManualOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel="ไม่พบเมนูที่ต้องการ? เพิ่มชื่ออาหารและโภชนาการเอง"
            accessibilityState={{ expanded: manualOpen }}
            style={({ pressed }) => [styles.manualToggle, pressed && styles.manualTogglePressed]}
          >
            <View style={styles.manualTile}>
              <Ionicons name="pencil" size={20} color={colors.primary} />
            </View>
            <View style={styles.manualTextCol}>
              <Text style={styles.manualTitle}>ไม่พบเมนูที่ต้องการ?</Text>
              <Text style={styles.manualSubtitle}>เพิ่มชื่ออาหารและโภชนาการเอง</Text>
            </View>
            <View style={[styles.chevron, manualOpen && styles.chevronOpen]}>
              <Ionicons name="chevron-forward" size={20} color={colors.inkMuted} />
            </View>
          </Pressable>

          {manualOpen && (
            <Card style={styles.manualForm}>
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>ชื่ออาหาร</Text>
                <TextInput
                  style={styles.manualInput}
                  value={manualName}
                  onChangeText={setManualName}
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
                  onChangeText={setManualKcal}
                  placeholder="เช่น 560"
                  placeholderTextColor={colors.inkFaint}
                  keyboardType="numeric"
                  accessibilityLabel="พลังงาน (kcal)"
                  returnKeyType="done"
                />
              </View>

              {!!saveError && <Banner tone="error" message={saveError} onDismiss={() => setSaveError('')} />}

              <View style={styles.manualActions}>
                <PrimaryButton
                  title="บันทึก"
                  icon="checkmark"
                  onPress={saveManual}
                  loading={saving}
                  disabled={!manualName.trim()}
                  style={[styles.actionGap, { flex: 1 }]}
                />
                <PrimaryButton
                  title="ยกเลิก"
                  variant="outline"
                  onPress={() => setManualOpen(false)}
                  disabled={saving}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          )}
        </View>

        {/* Gentle info notice */}
        <View style={styles.noticeCard}>
          <Ionicons name="information-circle" size={20} color={colors.primaryDark} style={styles.noticeIcon} />
          <View style={styles.noticeTextCol}>
            <Text style={styles.noticeText}>เลือก + เพื่อปรับปริมาณก่อนบันทึก</Text>
            <Text style={styles.noticeSub}>ข้อมูลโภชนาการอาจต่างกันตามสูตรและวัตถุดิบ</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
