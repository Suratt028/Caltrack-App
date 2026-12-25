import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useFoodLogActions } from '../data/useUserData';
import { getNutritionFoodById } from '../services/foodService';
import Card from '../components/Card';
import PrimaryButton from '../components/PrimaryButton';
import ScreenHeader from '../components/ScreenHeader';
import SegmentedControl from '../components/SegmentedControl';
import PortionStepper from '../components/PortionStepper';
import Banner from '../components/Banner';
import { MEAL_SEGMENTS, defaultMealForNow } from '../components/MealChips';
import {
  EGG_SIZE_PORTIONS,
  HOUSEHOLD_UNIT_GRAMS,
  formatApproxGrams,
  formatServingUnit,
  nutritionForGrams,
} from '../utils/foodPortions';
import { dayLabel, pastDayParam } from '../utils/logDate';
import { usePreventRemove } from '@react-navigation/native';
import { todayKey } from '../utils/calculations';
import { convertAmount, invalidPortionDate, invalidPortionMeal, portionNutrition, parseAmount } from '../utils/portionInput';
import { hapticSuccess } from '../utils/haptics';
import { servingNote } from '../utils/dishPortions';
import styles from '../style/screens/PortionScreenStyles';

// The food database is per 100 g. Known dishes use their weighed plate, bowl or
// cup (utils/dishPortions), foods eaten by the piece use utils/foodPortions, and
// the household units are general approximations. The gram total is always shown.
const UNIT_GRAMS = HOUSEHOLD_UNIT_GRAMS;
const UNIT_OPTIONS = Object.keys(UNIT_GRAMS).map((unit) => ({ value: unit, label: unit }));
const UNIT_HINT = 'โดยประมาณ: 1 จาน ≈ 250 ก. · 1 ถ้วย ≈ 240 ก. · 1 ช้อนโต๊ะ ≈ 15 ก. เลือก “กรัม” หากชั่งได้';
// Counted in pieces or plates, a food needs no other household unit; ช้อน, ถ้วย and ทัพพี can be swapped.
const SPOON_OR_CUP = new Set(['ช้อนโต๊ะ', 'ช้อนชา', 'ถ้วย', 'ทัพพี']);
// Small pieces (grapes, nuts, longan) are eaten by the dozen.
const SMALL_PIECE_GRAMS = 20;

/**
 * Portion screen (mirrors the web PortionScreen): pick the meal, adjust the
 * amount with the stepper, see a live calculation, then save the entry.
 * Receives `{ navigation, route }` with `route.params = { food, meal, dateKey }`;
 * `dateKey` is set only when adding to an earlier day.
 */
export default function PortionScreen(props) {
  const { food, foodId, meal, dateKey } = props.route?.params ?? {};
  return <PortionForm key={JSON.stringify([food?.foodId, foodId, meal, dateKey])} {...props} />;
}

function PortionForm({ navigation, route }) {
  const { addFoodLog } = useFoodLogActions();
  // On web the food object only survives in-app navigation; after a reload the
  // URL holds "[object Object]", so fall back to loading by foodId.
  const routeFoodParam = route?.params?.food;
  const routeFood = routeFoodParam && typeof routeFoodParam === 'object' ? routeFoodParam : null;
  const [food, setFood] = useState(routeFood);
  const [foodLoading, setFoodLoading] = useState(false);
  const [foodError, setFoodError] = useState('');

  const dateKey = route?.params?.dateKey;
  const pastDay = pastDayParam(dateKey);
  const invalidDate = invalidPortionDate(dateKey, todayKey(), pastDay);
  const pastDayText = pastDay ? dayLabel(pastDay) : '';
  const subtitle = pastDay ? `จะบันทึกลง${pastDayText}` : 'ตรวจสอบก่อนเพิ่มในบันทึก';

  const [meal, setMeal] = useState(route?.params?.meal === undefined ? defaultMealForNow() : route.params.meal);
  const invalidMeal = invalidPortionMeal(meal, MEAL_SEGMENTS);
  const [draft, setDraft] = useState('1');
  const [unitError, setUnitError] = useState('');
  const locked = useRef(false);
  const [saved, setSaved] = useState(false);

  const [unit, setUnit] = useState('จาน');
  const [eggSize, setEggSize] = useState('3');
  const [saving, setSaving] = useState(false);
  usePreventRemove(saving, () => {});
  useEffect(() => {
    if (saved && !saving) navigation.popTo('Tabs', { screen: 'Home' });
  }, [saved, saving, navigation]);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    setUnit(food?.servingUnit?.unit || 'จาน');
    setDraft('1');
    setEggSize(food?.servingUnit?.eggSize || '3');
  }, [food?.foodId]);

  useEffect(() => {
    const foodId = route?.params?.foodId;
    if (routeFood) {
      setFood(routeFood);
      setFoodError('');
      return;
    }
    if (!foodId) {
      setFood(null);
      return;
    }

    let active = true;
    setFoodLoading(true);
    setFoodError('');
    getNutritionFoodById(foodId)
      .then((loadedFood) => {
        if (active) setFood(loadedFood);
      })
      .catch((error) => {
        if (active) {
          setFood(null);
          setFoodError(error?.message || 'โหลดข้อมูลอาหารไม่สำเร็จ กรุณาลองใหม่');
        }
      })
      .finally(() => {
        if (active) setFoodLoading(false);
      });
    return () => {
      active = false;
    };
  }, [routeFood, route?.params?.foodId]);

  // Opened from a link or after a reload there is no screen to go back to.
  const leave = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs', { screen: 'Log' }));

  const backRight = (
    <Pressable
      disabled={saving}
      onPress={leave}
      accessibilityRole="button"
      accessibilityLabel="ย้อนกลับ"
      accessibilityHint="ไม่บันทึกการเปลี่ยนแปลง"
      style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
      hitSlop={6}
    >
      <Ionicons name="chevron-back" size={22} color={colors.ink} />
    </Pressable>
  );

  // Nutrition reference values are per 100 g when `per100g` exists; older
  // search results only carry flat fields, so treat those as the reference too.
  const per100 = food?.per100g || food || {};
  const eggSizes = food?.servingUnit?.sizes || EGG_SIZE_PORTIONS;
  const selectedEggPortion = eggSizes.find((item) => item.size === eggSize);
  const servingGrams = food?.servingUnit?.eggSize
    ? selectedEggPortion?.grams || food.servingUnit.grams
    : food?.servingUnit?.grams;
  const unitGrams = food?.servingUnit
    ? { ...UNIT_GRAMS, [food.servingUnit.unit]: servingGrams }
    : UNIT_GRAMS;
  // The food's own unit comes first and replaces the general one of the same name.
  // Its weight is shown beside the amount: in these narrow buttons it was cut off.
  const unitOptions = food?.servingUnit
    ? [
      { value: food.servingUnit.unit, label: food.servingUnit.unit },
      ...UNIT_OPTIONS.filter(({ value }) => value !== food.servingUnit.unit
        && (value === 'กรัม' || SPOON_OR_CUP.has(food.servingUnit.unit))),
    ]
    : UNIT_OPTIONS;

  const isGrams = unit === 'กรัม';
  const maxAmount = (nextUnit) => (nextUnit === 'กรัม' ? 2000 : unitGrams[nextUnit] < SMALL_PIECE_GRAMS ? 100 : 20);
  const minAmount = isGrams ? 1 : 0.5;
  const amount = parseAmount(draft, minAmount, maxAmount(unit));
  const grams = Math.round(amount * unitGrams[unit]);
  const invalidAmount = amount == null || !Number.isFinite(grams) || grams < 1;
  const { scaled, missing: missingNutrients } = portionNutrition(per100, grams);
  const blocked = missingNutrients.length > 0 || saved || saving || invalidAmount || invalidMeal || invalidDate;
  const updateDraft = (value) => {
    if (locked.current) return;
    setDraft(String(value));
    setUnitError('');
  };
  const isMissing = (key) => missingNutrients.includes(key);
  const shown = (key, value, unitLabel = '') => (isMissing(key) ? '—' : `${value}${unitLabel}`);
  const estimatedFields = Array.isArray(food?.estimated) ? food.estimated : [];
  const NUTRIENT_LABELS = { kcal: 'พลังงาน', protein: 'โปรตีน', carbs: 'คาร์บ', fat: 'ไขมัน' };

  // Keep the same total weight when switching units.
  const changeUnit = (nextUnit) => {
    if (locked.current || nextUnit === unit || invalidAmount) return;
    const next = convertAmount(grams, unitGrams[nextUnit], nextUnit === 'กรัม' ? 1 : 0.5, maxAmount(nextUnit));
    if (next == null) {
      setUnitError(`น้ำหนักนี้อยู่นอกช่วงของหน่วย ${nextUnit} จึงคงหน่วยเดิมไว้`);
      return;
    }
    setUnit(nextUnit);
    updateDraft(next);
  };

  const confirmSave = async () => {
    if (blocked || locked.current) return;
    locked.current = true;
    setSaving(true);
    setSaveError('');
    try {
      await addFoodLog({
        name: food.name,
        meal,
        ...scaled,
        // Weighed food is one serving; the weight itself is in `grams`.
        servings: isGrams ? 1 : amount,
        unit,
        grams,
        foodId: food.foodId,
        source: 'portion',
      }, dateKey);
      setSaved(true);
    } catch (error) {
      locked.current = false;
      setSaveError(error?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      setSaving(false);
      return;
    }
    setSaving(false);
    hapticSuccess();
  };

  if (!food) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ScreenHeader
            title="ปรับปริมาณอาหาร"
            subtitle={subtitle}
            right={backRight}
          />
          {foodLoading ? (
            <View style={{ alignItems: 'center', padding: 24 }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={{ marginTop: 8, color: colors.inkMuted }}>กำลังโหลดข้อมูลอาหาร</Text>
            </View>
          ) : (
            <Banner
              tone="warning"
              message={foodError || 'ไม่พบข้อมูลอาหารนี้ ลองเลือกใหม่อีกครั้ง'}
            />
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const servingLine = food.servingUnit
    ? formatServingUnit({ ...food.servingUnit, grams: servingGrams, ...(food.servingUnit.eggSize && { eggSize }) })
    : 'เลือกปริมาณด้านล่างเพื่อดูค่าตามที่รับประทาน';
  const servingKcal = isMissing('kcal')
    ? '—'
    : nutritionForGrams(per100, servingGrams || 100).kcal;
  const kcalLine = food.servingUnit
    ? `${estimatedFields.includes('kcal') ? '≈' : ''}${servingKcal} kcal / ${food.servingUnit.unit}`
    : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="ปรับปริมาณอาหาร"
          subtitle={subtitle}
          right={backRight}
        />

        {/* Food identity */}
        <Card>
          <Text style={styles.identityName} numberOfLines={2}>
            {food.name}
          </Text>
          <Text style={food.servingUnit ? styles.identityServing : styles.identityMeta}>{servingLine}</Text>
          {!!kcalLine && <Text style={styles.identityKcal}>{kcalLine}</Text>}
          {estimatedFields.length > 0 ? (
            <Text style={styles.identityMeta}>≈ บางค่าคำนวณจากสารอาหารอื่น เพราะตารางข้อมูลต้นทางไม่ได้ระบุไว้</Text>
          ) : null}
        </Card>

        {missingNutrients.length > 0 ? (
          <Banner
            tone="warning"
            message={`บันทึกไม่ได้เพราะขาดข้อมูล${missingNutrients.map((key) => NUTRIENT_LABELS[key]).join(' ')} กรุณาเลือกเมนูที่มีข้อมูลครบ`}
          />
        ) : null}

        {invalidDate && <Banner tone="error" message="วันที่ไม่ถูกต้องหรืออยู่ในอนาคต กรุณาย้อนกลับไปเลือกวันใหม่" />}
        {invalidMeal && <Banner tone="warning" message="กรุณาเลือกมื้ออาหารอีกครั้ง" />}
        <View pointerEvents={saving || saved ? 'none' : 'auto'}>
          <Card style={styles.sectionCard}>
            <Text style={styles.fieldLabel}>มื้ออาหาร</Text>
            <View style={styles.mealWrap}>
              <SegmentedControl options={MEAL_SEGMENTS} value={meal} onChange={(value) => !locked.current && setMeal(value)} label="มื้ออาหาร" />
            </View>

            <PortionStepper
              amount={amount}
              inputValue={draft}
              onInputChange={updateDraft}
              disabled={saving || saved}
              onChange={updateDraft}
              step={isGrams ? 10 : 0.5}
              min={minAmount}
              max={maxAmount(unit)}
              label="จำนวน"
              unit={isGrams || invalidAmount ? unit : `${unit} ${formatApproxGrams(grams)}`}
            />

            {food.servingUnit?.eggSize ? (
              <View style={styles.eggSizeSection}>
                <Text style={styles.fieldLabel}>ขนาดไข่ไก่</Text>
                <View style={styles.eggSizeOptions} accessibilityRole="radiogroup" accessibilityLabel="เลือกเบอร์ไข่ไก่">
                  {eggSizes.map((option) => {
                    const selected = eggSize === option.size;
                    return (
                      <Pressable
                        key={option.size}
                        onPress={() => !locked.current && setEggSize(option.size)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`เบอร์ ${option.size} ประมาณ ${option.grams} กรัมส่วนที่กินได้`}
                        style={[
                          styles.eggSizeOption,
                          selected && styles.eggSizeOptionSelected,
                        ]}
                      >
                        <Text style={[
                          styles.eggSizeOptionText,
                          selected && styles.eggSizeOptionTextSelected,
                        ]}>
                          {`เบอร์ ${option.size}`}
                        </Text>
                        <Text style={[styles.eggSizeOptionGrams, selected && styles.eggSizeOptionTextSelected]}>
                          {`${option.grams} กรัม`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.hint}>
                  น้ำหนักต่อฟองโดยประมาณ ไม่รวมเปลือก
                </Text>
              </View>
            ) : null}

            <Text style={[styles.fieldLabel, styles.unitLabel]}>หน่วย</Text>
            <SegmentedControl options={unitOptions} value={unit} onChange={changeUnit} label="หน่วย" size="sm" />
            <Text style={styles.hint}>
              {food.servingUnit
                ? `น้ำหนักต่อ${food.servingUnit.unit}เป็นค่าประมาณ (${servingNote(food.servingUnit)}) เลือก “กรัม” หากชั่งได้`
                : UNIT_HINT}
            </Text>
          </Card>

        </View>
        {!!unitError && <Banner tone="warning" message={unitError} />}
        {invalidAmount ? (
          <Banner tone="error" message={`กรอกจำนวน ${minAmount}–${maxAmount(unit)} ${unit} ให้น้ำหนักอย่างน้อย 1 กรัม`} />
        ) : (
          <View style={styles.calcCard} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text style={styles.calcLabel}>
              ประมาณการ · {amount} {unit} ({grams} กรัม)
            </Text>
            <View style={styles.calcKcalRow}>
              <Text style={styles.calcKcal}>{shown('kcal', scaled.kcal)}</Text>
              <Text style={styles.calcKcalUnit}>kcal</Text>
            </View>
            <Text style={styles.calcMacros}>
              P {shown('protein', scaled.protein, 'g')} · C {shown('carbs', scaled.carbs, 'g')} · F {shown('fat', scaled.fat, 'g')}
            </Text>
            <Text style={styles.calcNote}>ค่าตามปริมาณที่เลือก · น้ำหนักต่อหน่วยเป็นค่าประมาณ</Text>
          </View>
        )}
        <Text style={styles.hint}>
          {`เป็นตัวอย่างก่อนบันทึก ยังไม่รวมในยอด${pastDay ? 'ของวันนั้น' : 'วันนี้'} ย้อนกลับได้โดยไม่บันทึกการเปลี่ยนแปลง`}
        </Text>

        {!!saveError && <Banner tone="error" message={saveError} onDismiss={() => setSaveError('')} />}

        <PrimaryButton
          disabled={blocked}
          title={saved ? 'บันทึกแล้ว' : blocked && !saving ? 'ตรวจสอบข้อมูลก่อนบันทึก' : `บันทึก${pastDay ? `ลง${pastDayText}` : ''} ${amount} ${unit} · ${shown('kcal', scaled.kcal)} kcal`}
          icon="checkmark"
          onPress={confirmSave}
          loading={saving}
          style={styles.confirmBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
