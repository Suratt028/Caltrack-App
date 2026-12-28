import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { TextInput } from './AppTextInput';
import Banner from './Banner';
import Card from './Card';
import ChatDaySheet from './ChatDaySheet';
import { MEAL_LABEL, MEAL_SEGMENTS, defaultMealForNow } from './MealChips';
import PortionStepper from './PortionStepper';
import PrimaryButton from './PrimaryButton';
import SegmentedControl from './SegmentedControl';
import { matchDishes } from '../services/chatFoodService';
import { colors } from '../theme/colors';
import { usualServing } from '../utils/chatFood';
import { withDay } from '../utils/chatDay';
import { HOUSEHOLD_UNIT_GRAMS, formatApproxGrams } from '../utils/foodPortions';
import { hapticSuccess } from '../utils/haptics';
import { dayLabel } from '../utils/logDate';
import { convertAmount, parseAmount, portionNutrition } from '../utils/portionInput';
import styles from '../style/components/ChatAddFoodStyles';

const GRAMS = 'กรัม';
const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString('th-TH');
// As on the portion screen: small pieces such as grapes are eaten by the dozen.
const maxOf = (unit, grams) => (unit === GRAMS ? 2000 : grams < 20 ? 100 : 20);
const minOf = (unit) => (unit === GRAMS ? 1 : 0.5);
// The unit a food is counted in; a plate when the table doesn't say.
const servingOf = (food) => food.servingUnit || { unit: 'จาน', grams: HOUSEHOLD_UNIT_GRAMS.จาน };

/** What went into the log, with the way back. `gone`: it was deleted somewhere else since. */
function Saved({ saved, today, gone, onUndo, facts }) {
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState('');
  const undo = async () => {
    setUndoing(true);
    setError('');
    try {
      await onUndo();
    } catch (e) {
      setError(e?.message || 'เลิกทำไม่สำเร็จ กรุณาลองอีกครั้ง');
      setUndoing(false);
    }
  };
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Ionicons name={gone ? 'remove-circle-outline' : 'checkmark-circle'} size={22} color={gone ? colors.inkMuted : colors.primary} />
        <View style={styles.grow}>
          <Text accessibilityLiveRegion="polite" style={styles.strong}>
            {gone ? 'รายการนี้ถูกลบออกจากบันทึกแล้ว' : withDay('บันทึกแล้ว', saved.day, today)}
          </Text>
          <Text style={styles.text}>{`${saved.name} ${saved.amount} · ${formatNumber(saved.kcal)} kcal · ${MEAL_LABEL[saved.meal]}`}</Text>
        </View>
        {!gone && (
          <Pressable accessibilityRole="button" accessibilityLabel={`เลิกทำ ${saved.name}`} disabled={undoing} hitSlop={8} onPress={undo} style={styles.touch}>
            <Text style={styles.link}>เลิกทำ</Text>
          </Pressable>
        )}
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {facts}
    </Card>
  );
}

/**
 * Adds one food to the log from the chat. The food, its weight and its calories come from our
 * table, and nothing is saved until the button is tapped.
 *
 * request: { name, quantity, unit, meal, guess, saved }. `guess` marks a name that was only
 * inferred, so it counts only when it is surely a dish in the table. facts(day): the day's
 * totals, shown once the food is in them.
 */
export default function ChatAddFood({ request, day, today, logsByDay, logsReady, addFoodLog, removeFoodLog, onSaved, onUndone, onManual, facts }) {
  const { saved } = request;
  const [query, setQuery] = useState(request.guess ? '' : request.name || '');
  const [match, setMatch] = useState({ state: request.name ? 'loading' : 'idle', foods: [] }); // idle | loading | ready | error
  const [food, setFood] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const [unit, setUnit] = useState(GRAMS);
  const [draft, setDraft] = useState('1');
  const [meal, setMeal] = useState(request.meal || defaultMealForNow());
  const [dateKey, setDateKey] = useState(day);
  const [pickingDay, setPickingDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const lookup = useRef(0);

  const choose = (next) => {
    const weighed = request.unit === GRAMS;
    setFood(next);
    setUnit(weighed ? GRAMS : servingOf(next).unit);
    setDraft(String(request.quantity ?? 1));
    setChoosing(false);
    setError('');
  };
  const find = async (name, guess = false) => {
    const turn = ++lookup.current;
    setMatch({ state: 'loading', foods: [] });
    try {
      const [{ confident, foods }] = await matchDishes([name]);
      if (turn !== lookup.current) return;
      setMatch({ state: guess && !confident ? 'idle' : 'ready', foods: guess && !confident ? [] : foods });
      if (confident) choose(foods[0]);
      else setChoosing(true);
    } catch {
      if (turn === lookup.current) setMatch({ state: 'error', foods: [] });
    }
  };
  useEffect(() => {
    if (!saved && !food && request.name) find(request.name, request.guess);
    // Another dish means another card; a change of anything else must not start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.name, !saved]);

  if (saved) {
    const gone = logsReady && !(logsByDay[saved.day] || []).some(({ id }) => id === saved.logId);
    return (
      <Saved saved={saved} today={today} gone={gone} facts={facts(saved.day)}
        onUndo={async () => { await removeFoodLog(saved.logId, saved.day); onUndone(); }} />
    );
  }

  const serving = food && servingOf(food);
  const unitGrams = unit === GRAMS ? 1 : serving?.grams;
  const amount = food && parseAmount(draft, minOf(unit), maxOf(unit, unitGrams));
  const grams = Math.round((amount || 0) * unitGrams);
  const { scaled, missing } = food ? portionNutrition(food.per100g, grams) : { scaled: {}, missing: [] };
  const blocked = saving || !food || amount == null || grams < 1 || missing.length > 0;

  const changeUnit = (next) => {
    if (next === unit) return;
    const nextGrams = next === GRAMS ? 1 : serving.grams;
    // Keeps the weight; an amount that can't be kept starts again from one serving.
    const same = amount == null ? null : convertAmount(grams, nextGrams, minOf(next), maxOf(next, nextGrams));
    setDraft(String(same ?? (next === GRAMS ? serving.grams : 1)));
    setUnit(next);
  };

  const save = async () => {
    if (blocked || locked.current) return;
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      const entry = await addFoodLog({
        name: food.name, meal, ...scaled, servings: unit === GRAMS ? 1 : amount, unit, grams, foodId: food.foodId, source: 'chat',
      }, dateKey === today ? undefined : dateKey);
      hapticSuccess();
      onSaved({ logId: String(entry.id), name: food.name, amount: `${draft} ${unit}`, kcal: scaled.kcal, meal, day: dateKey });
    } catch (e) {
      setError(e?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      locked.current = false;
      setSaving(false);
    }
  };

  const search = (
    <View style={styles.search}>
      <TextInput value={query} onChangeText={setQuery} maxLength={80} placeholder="พิมพ์ชื่อเมนู" placeholderTextColor={colors.inkMuted}
        accessibilityLabel="ค้นหาเมนู" returnKeyType="search" style={styles.input}
        onSubmitEditing={() => query.trim() && find(query.trim())} />
      <Pressable accessibilityRole="button" accessibilityLabel="ค้นหา" disabled={!query.trim()} style={styles.touch} onPress={() => find(query.trim())}>
        <Ionicons name="search" size={20} color={query.trim() ? colors.primary : colors.inkMuted} />
      </Pressable>
    </View>
  );
  const options = (
    <View style={styles.section}>
      {match.state === 'ready' && (
        <Text style={styles.note}>{match.foods.length ? 'เลือกเมนูที่ใกล้เคียงที่สุด' : 'ไม่พบเมนูนี้ในฐานข้อมูล ลองชื่ออื่น'}</Text>
      )}
      {match.foods.map((option) => {
        const one = usualServing(option);
        return (
          <Pressable key={option.foodId} accessibilityRole="button" onPress={() => choose(option)}
            style={({ pressed }) => [styles.option, option.foodId === food?.foodId && styles.selected, pressed && styles.pressed]}>
            <Text style={[styles.text, styles.grow]}>{option.name}</Text>
            <Text style={styles.note}>{one.kcal == null ? '—' : `${formatNumber(one.kcal)} kcal / ${one.unit === GRAMS ? '100 กรัม' : one.unit}`}</Text>
          </Pressable>
        );
      })}
      {search}
      <Pressable accessibilityRole="button" onPress={() => onManual({ meal, day: dateKey })} style={styles.touch}>
        <Text style={styles.link}>กรอกแคลอรีเองที่หน้าบันทึก</Text>
      </Pressable>
    </View>
  );

  return (
    <Card style={styles.card}>
      {!food && match.state !== 'loading' && <Text accessibilityRole="header" style={styles.title}>อยากเพิ่มเมนูไหน</Text>}
      {match.state === 'loading' && <ActivityIndicator accessibilityLabel="กำลังค้นหาเมนู" color={colors.primary} />}
      {match.state === 'error' && (
        <Banner tone="error" message="ค้นหาเมนูไม่สำเร็จ" actionTitle="ลองอีกครั้ง" onAction={() => find(query.trim() || request.name)} />
      )}
      {food && (
        <>
          <View style={styles.row}>
            <Text accessibilityRole="header" style={[styles.title, styles.grow]}>{food.name}</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: choosing }} hitSlop={8} onPress={() => setChoosing(!choosing)}>
              <Text style={styles.link}>{choosing ? 'ปิด' : 'เปลี่ยนเมนู'}</Text>
            </Pressable>
          </View>
          {!choosing && (
            <>
              <View>
                <Text style={styles.figure}>
                  {missing.includes('kcal') || amount == null ? '—' : `≈ ${formatNumber(scaled.kcal)}`}<Text style={styles.unit}> kcal</Text>
                </Text>
                {amount != null && !missing.length && (
                  <Text style={styles.note}>{`โปรตีน ${formatNumber(scaled.protein)} ก. · คาร์บ ${formatNumber(scaled.carbs)} ก. · ไขมัน ${formatNumber(scaled.fat)} ก.`}</Text>
                )}
              </View>
              {missing.length > 0 && <Banner tone="warning" message="เมนูนี้มีข้อมูลสารอาหารไม่ครบ กรุณาเลือกเมนูอื่น" />}
              <PortionStepper label="" amount={amount} inputValue={draft} onInputChange={setDraft} onChange={(value) => setDraft(String(value))}
                step={unit === GRAMS ? 10 : 0.5} min={minOf(unit)} max={maxOf(unit, unitGrams)} disabled={saving}
                unit={unit === GRAMS || amount == null ? unit : `${unit} ${formatApproxGrams(grams)}`} />
              {serving.unit !== GRAMS && (
                <SegmentedControl size="sm" label="หน่วย" value={unit} onChange={changeUnit}
                  options={[{ value: serving.unit, label: serving.unit }, { value: GRAMS, label: GRAMS }]} />
              )}
              <SegmentedControl label="มื้ออาหาร" options={MEAL_SEGMENTS} value={meal} onChange={setMeal} />
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <View style={styles.row}>
                <Pressable accessibilityRole="button" accessibilityLabel={`วันที่บันทึก ${dayLabel(dateKey, today)} กดเพื่อเปลี่ยน`} disabled={saving}
                  onPress={() => setPickingDay(true)} style={styles.dayRow}>
                  <Text style={styles.text}>{dayLabel(dateKey, today)}</Text>
                  <Ionicons name="chevron-down" size={16} color={colors.primary} />
                </Pressable>
                <PrimaryButton title="บันทึกรายการนี้" icon="add" loading={saving} disabled={blocked} onPress={save} style={styles.grow} />
              </View>
            </>
          )}
        </>
      )}
      {(choosing || (!food && match.state !== 'loading')) && options}
      <ChatDaySheet visible={pickingDay} day={dateKey} today={today} logsByDay={logsByDay}
        onChoose={(key) => { setDateKey(key); setPickingDay(false); }} onClose={() => setPickingDay(false)} />
    </Card>
  );
}
