import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, ScrollView, Pressable, Platform } from 'react-native';
import { Text } from '../components/AppText';
import PressableScale from '../components/PressableScale';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { useFoodLogs, useProfile, useWeights } from '../data/useUserData';
import CalorieRing from '../components/CalorieRing';
import MacroBar from '../components/MacroBar';
import ScreenScroll from '../components/ScreenScroll';
import Card from '../components/Card';
import PrimaryButton from '../components/PrimaryButton';
import Banner from '../components/Banner';
import EntryEditSheet from '../components/EntryEditSheet';
import MealEntryCard from '../components/MealEntryCard';
import { MEALS, MEAL_LABEL, defaultMealForNow } from '../components/MealChips';
import useDeviceLayout from '../utils/useDeviceLayout';
import WeekOverviewCard from '../components/WeekOverviewCard';
import { isDemoUser } from '../data/demoData';
import AnnouncementsBanner from '../components/AnnouncementsBanner';
import { calculateAgeBasedMacroGoals, calculateBMI, getBMICategory, todayKey } from '../utils/calculations';
import { confirmAction } from '../utils/confirm';
import { compareEntryTimes, entryClock, entryServing } from '../utils/logEntry';
import { previousDayKey } from '../utils/logDate';
import { repeatEntry } from '../utils/quickPicks';
import styles from '../style/screens/HomeScreenStyles';

const formatNumber = (v) => Math.round(Number(v) || 0).toLocaleString('th-TH');

const sortByTime = (a, b) => compareEntryTimes(a.time, b.time);

function dateForOffset(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date;
}

export default function HomeScreen({ navigation }) {
  const { user, logout } = useApp();
  // Desktop web gets the two-column layout from the Figma desktop home.
  const { isDesktop: wide } = useDeviceLayout();
  const isDesktop = Platform.OS === 'web' && wide;
  const { profile } = useProfile();
  const { getDayTotals, logsByDay, addFoodLog, removeFoodLog, updateFoodLog } = useFoodLogs();
  const { weightsByDay } = useWeights();
  const [notice, setNotice] = useState(null);
  // 0 = today, -1 = yesterday, …; the header arrows move between days.
  const [dayOffset, setDayOffset] = useState(0);
  const noticeTimer = useRef(null);
  const [editing, setEditing] = useState(null); // { entry, dateKey }
  const [copyingMeal, setCopyingMeal] = useState(null);
  const copying = useRef(false); // blocks a second tap before the next render
  const [copied, setCopied] = useState(null); // { meal, dateKey, tone, message, entryIds, undo? }

  const isToday = dayOffset === 0;
  const selectedDate = dateForOffset(dayOffset);
  const selectedKey = todayKey(selectedDate);
  const rawTotals = getDayTotals(selectedKey) || {};
  const totals = {
    kcal: Number(rawTotals.kcal) || 0,
    protein: Number(rawTotals.protein) || 0,
    carbs: Number(rawTotals.carbs) || 0,
    fat: Number(rawTotals.fat) || 0,
  };

  const todayEntries = logsByDay[selectedKey] || [];

  // Every goal value comes from the saved profile — never hardcoded.
  const hasGoal = Number(profile?.calorieGoal) > 0;
  const calorieGoal = hasGoal ? Number(profile.calorieGoal) : 0;
  const macroGoals = hasGoal ? profile?.macroGoals || calculateAgeBasedMacroGoals(calorieGoal, profile) : null;
  const bmi = profile ? calculateBMI(profile.weightKg, profile.heightCm) : null;
  const bmiCategory = Number(profile?.age) >= 18 ? getBMICategory(bmi) : null;
  const over = hasGoal && totals.kcal > calorieGoal;
  const overBy = over ? totals.kcal - calorieGoal : 0;

  const greetingName = profile?.displayName || user?.displayName || 'คุณ';
  const dateLabel = selectedDate.toLocaleDateString('th-TH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const dayTitle = isToday ? 'วันนี้' : dayOffset === -1 ? 'เมื่อวาน' : dateLabel;

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const showNotice = useCallback((message, tone = 'success') => {
    setNotice({ message, tone });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2800);
  }, []);

  // Once a copied entry is edited or removed by hand, undoing the copy would throw
  // away that change, so the offer goes.
  const dropCopyUndo = (entryId) => {
    setCopied((current) => (current?.entryIds.includes(entryId) ? null : current));
  };

  const askRemove = (entry, onConfirmed) => {
    confirmAction({
      title: `ลบรายการนี้ออกจากบันทึก${isToday ? 'วันนี้' : ''}?`,
      message: `${entry.name} · ${Math.round(Number(entry.kcal) || 0)} kcal`,
      confirmLabel: 'ลบรายการ',
      onConfirm: async () => {
        onConfirmed?.();
        try {
          await removeFoodLog(entry.id, selectedKey);
          dropCopyUndo(entry.id);
          showNotice(`ลบ "${entry.name}" แล้ว`);
        } catch (error) {
          showNotice(error?.message || 'ลบรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', 'error');
        }
      },
    });
  };

  const saveEdit = async (patch) => {
    await updateFoodLog(editing.entry.id, editing.dateKey, patch);
    dropCopyUndo(editing.entry.id);
    setEditing(null);
    showNotice(`แก้ไข "${patch.name || editing.entry.name}" แล้ว`);
  };

  // Logs a meal from the day before again, on the day being viewed.
  const copyMeal = async (meal, entries) => {
    if (copying.current) return;
    copying.current = true;
    const dateKey = selectedKey;
    const savedIds = [];
    setCopyingMeal(meal);
    setCopied(null);
    const undo = async () => {
      setCopied(null);
      try {
        while (savedIds.length) {
          await removeFoodLog(savedIds[savedIds.length - 1], dateKey);
          savedIds.pop();
        }
      } catch (error) {
        setCopied({
          meal,
          dateKey,
          tone: 'error',
          message: error?.message || 'เลิกทำไม่สำเร็จ ลบทีละรายการได้',
          entryIds: [...savedIds],
          undo,
        });
      }
    };
    try {
      for (const entry of entries) {
        const saved = await addFoodLog(repeatEntry(entry, meal), dateKey);
        savedIds.push(saved.id);
      }
      setCopied({ meal, dateKey, tone: 'success', message: `เพิ่ม ${entries.length} รายการแล้ว`, entryIds: [...savedIds], undo });
    } catch (error) {
      const reason = error?.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
      setCopied({
        meal,
        dateKey,
        tone: 'error',
        message: savedIds.length ? `เพิ่มได้ ${savedIds.length} จาก ${entries.length} รายการ · ${reason}` : reason,
        entryIds: [...savedIds],
        undo: savedIds.length ? undo : undefined,
      });
    } finally {
      copying.current = false;
      setCopyingMeal(null);
    }
  };

  // Group today's entries by meal, in the shared MEALS order (web HOME_ORDER).
  const mealGroups = MEALS.map((meal) => ({
    key: meal.key,
    label: MEAL_LABEL[meal.key],
    entries: todayEntries.filter((entry) => entry.meal === meal.key).sort(sortByTime),
  }));
  const otherEntries = todayEntries.filter((entry) => !MEAL_LABEL[entry.meal]).sort(sortByTime);
  if (otherEntries.length > 0) {
    mealGroups.push({ key: 'other', label: 'อื่น ๆ', entries: otherEntries });
  }
  const mealsWithEntries = MEALS.filter((meal) =>
    todayEntries.some((entry) => entry.meal === meal.key)
  ).length;
  const dinnerEmpty = !todayEntries.some((entry) => entry.meal === 'dinner');
  const dayBeforeEntries = [...(logsByDay[previousDayKey(selectedKey)] || [])].sort(sortByTime);
  // Most recently eaten entry of the selected day (for the desktop "latest" card).
  const latestEntry = [...todayEntries].sort((a, b) => sortByTime(b, a))[0] || null;

  // ----- Blocks (shared by the phone and desktop layouts) ----------------------

  const dayNav = (
    <View style={[styles.dateSwitcher, isDesktop && styles.dateSwitcherDesktop]}>
      <Pressable
        onPress={() => setDayOffset((offset) => offset - 1)}
        accessibilityRole="button"
        accessibilityLabel="ดูวันก่อนหน้า"
        hitSlop={4}
        style={({ pressed }) => [styles.dateArrow, pressed && styles.leafBtnPressed]}
      >
        <Ionicons name="chevron-back" size={22} color={colors.primary} />
      </Pressable>
      <View style={styles.dateCenter} accessibilityRole="header">
        <Text style={styles.dateTitle}>{dayTitle}</Text>
        {dayTitle !== dateLabel ? <Text style={styles.dateText}>{dateLabel}</Text> : null}
      </View>
      <Pressable
        onPress={() => setDayOffset((offset) => Math.min(0, offset + 1))}
        disabled={isToday}
        accessibilityRole="button"
        accessibilityLabel="ดูวันถัดไป"
        accessibilityState={{ disabled: isToday }}
        hitSlop={4}
        style={({ pressed }) => [styles.dateArrow, pressed && styles.leafBtnPressed]}
      >
        <Ionicons name="chevron-forward" size={22} color={isToday ? colors.border : colors.primary} />
      </Pressable>
    </View>
  );

  const backToToday = !isToday ? (
    <Pressable onPress={() => setDayOffset(0)} accessibilityRole="button" hitSlop={8} style={styles.backToToday}>
      <Text style={styles.linkText}>กลับไปวันนี้</Text>
    </Pressable>
  ) : null;

  const noticeBanner = (
    <>
      {/* Scheduled notices from the admin (maintenance, updates…) */}
      <AnnouncementsBanner />
      {isDemoUser(user) ? (
        <Card style={[styles.block, styles.mintCard]}>
          <Text style={styles.sectionTitle}>กำลังดูข้อมูลจำลอง</Text>
          <Text style={styles.explainText}>ลองใช้ได้ทุกหน้า สิ่งที่บันทึกจะหายไปเมื่อออกจากตัวอย่าง</Text>
          <PrimaryButton title="สมัครหรือเข้าสู่ระบบ" icon="log-in-outline" onPress={logout} style={styles.noGoalCta} />
        </Card>
      ) : null}
      {notice ? (
        <Banner tone={notice.tone} message={notice.message} onDismiss={() => setNotice(null)} style={styles.banner} />
      ) : null}
    </>
  );

  const energyBlock = hasGoal ? (
    /* Energy card — ring + consumed/goal stats + macro grid */
    <Card style={styles.block}>
      <View style={styles.energyHeader}>
        <Text style={styles.sectionTitle}>พลังงาน{isToday ? 'วันนี้' : 'ของวันนั้น'}</Text>
        <Pressable
          onPress={() => navigation.navigate('Profile')}
          accessibilityRole="link"
          accessibilityLabel="ดูโปรไฟล์"
          accessibilityHint="เปิดหน้าโปรไฟล์เพื่อดูหรือแก้ไขเป้าหมายของคุณ"
          hitSlop={8}
          style={styles.headerLink}
        >
          <Text style={styles.linkText}>ดูโปรไฟล์</Text>
        </Pressable>
      </View>

      <View style={styles.energyRow}>
        <CalorieRing consumed={totals.kcal} goal={calorieGoal} size={168} strokeWidth={14} />
        <View style={styles.energyStats}>
          <View>
            <Text style={styles.statLabel}>กินแล้ว</Text>
            <Text style={styles.statValue}>
              {formatNumber(totals.kcal)}
              <Text style={styles.statUnit}> kcal</Text>
            </Text>
          </View>
          <View>
            <Text style={styles.statLabel}>เป้าหมาย</Text>
            <Text style={styles.statValueSm}>
              {formatNumber(calorieGoal)}
              <Text style={styles.statUnit}> kcal</Text>
            </Text>
          </View>
        </View>
      </View>

      {over ? (
        <Text style={styles.overText}>มากกว่าเป้าหมายที่ตั้งไว้ {formatNumber(overBy)} kcal</Text>
      ) : null}

      <View style={styles.divider} />

      <View style={[styles.macroGrid, isDesktop && styles.macroGridStacked]}>
        <View style={styles.macroCell}>
          <MacroBar label="โปรตีน" consumed={totals.protein} goal={macroGoals.protein} color={colors.protein} />
        </View>
        <View style={styles.macroCell}>
          <MacroBar label="คาร์บ" consumed={totals.carbs} goal={macroGoals.carbs} color={colors.carbs} />
        </View>
        <View style={styles.macroCell}>
          <MacroBar label="ไขมัน" consumed={totals.fat} goal={macroGoals.fat} color={colors.fat} />
        </View>
      </View>
    </Card>
  ) : (
    /* No goal yet — gentle onboarding cards (web NoGoalCards) */
    <>
      <Card style={[styles.block, styles.mintCard]}>
        <View style={styles.sproutTile}>
          <Ionicons name="flower-outline" size={26} color={colors.primary} />
        </View>
        <Text style={styles.noGoalTitle}>ค่อย ๆ รู้จักการกินในแบบของคุณ</Text>
        <Text style={styles.noGoalDesc}>
          ยังไม่ได้ตั้งเป้าหมายในโปรไฟล์ บันทึกอาหารก่อนได้ แล้วค่อยตั้งค่าเมื่อพร้อม
        </Text>
        <PrimaryButton
          title="ตั้งเป้าหมายในโปรไฟล์"
          icon="person-outline"
          onPress={() => navigation.navigate('Profile')}
          accessibilityHint="เปิดหน้าโปรไฟล์เพื่อตั้งเป้าหมายโภชนาการ"
          style={styles.noGoalCta}
        />
      </Card>
      <Card style={styles.block}>
        <Text style={styles.sectionTitle}>พลังงานที่บันทึก{isToday ? 'วันนี้' : ''}</Text>
        <Text style={styles.bigKcal}>
          {formatNumber(totals.kcal)}
          <Text style={styles.bigKcalUnit}> kcal</Text>
        </Text>
        <Text style={styles.explainText}>ยังไม่แสดงเป้าหมายหรือพลังงานที่เหลือจนกว่าจะตั้งค่าโปรไฟล์</Text>
      </Card>
    </>
  );

  const weekBlock = isToday ? (
    <WeekOverviewCard
      logsByDay={logsByDay}
      weightsByDay={weightsByDay}
      goalKcal={calorieGoal}
      profileWeightKg={profile?.weightKg}
      style={styles.block}
    />
  ) : null;

  const healthBlock = profile ? (
    <Card style={styles.block}>
      <Text style={styles.sectionTitle}>ข้อเสนอแนะสุขภาพ</Text>
      {bmiCategory ? (
        <Text style={styles.explainText}>
          BMI ประมาณ {bmi.toFixed(1)} · {bmiCategory.label} (เกณฑ์คัดกรองผู้ใหญ่เอเชีย)
        </Text>
      ) : (
        <Text style={styles.explainText}>BMI สำหรับผู้มีอายุต่ำกว่า 18 ปีต้องแปลผลด้วยเกณฑ์เฉพาะอายุและเพศ</Text>
      )}
      {bmiCategory?.key === 'low' ? (
        <Text style={styles.explainText}>BMI ต่ำกว่าช่วงอ้างอิง ไม่ควรตั้งเป้าลดน้ำหนักจากตัวเลขนี้เพียงอย่างเดียว</Text>
      ) : null}
      {bmiCategory?.key === 'at_risk' ? (
        <Text style={styles.explainText}>เริ่มมีความเสี่ยงตามเกณฑ์คัดกรอง ลองปรับพฤติกรรมอย่างค่อยเป็นค่อยไป โดย BMI ไม่ใช่การวินิจฉัยโรค</Text>
      ) : null}
      {bmiCategory?.key === 'obesity_1' || bmiCategory?.key === 'obesity_2' ? (
        <Text style={styles.explainText}>BMI สูงกว่าช่วงอ้างอิง ไม่จำเป็นต้องลดน้ำหนักอย่างเร่งด่วนจากตัวเลข BMI เพียงค่าเดียว</Text>
      ) : null}
      {bmiCategory?.key === 'normal' && profile.goal === 'gain' ? (
        <Text style={styles.explainText}>หากต้องการเพิ่มมวลกล้ามเนื้อ การฝึกแรงต้านและโภชนาการที่เหมาะสมเป็นทางเลือกได้ ไม่จำเป็นต้องลดน้ำหนักเพียงเพราะ BMI</Text>
      ) : null}
      <Text style={styles.explainText}>
        โปรตีนคำนวณจากน้ำหนักและค่าอ้างอิงตามวัย (ผู้ใหญ่ 19 ปีขึ้นไปใช้ 0.8 กรัม/กก./วัน) แล้วแบ่งพลังงานที่เหลือเป็นคาร์บ 60% และไขมัน 40% เป็นค่าอ้างอิงทั่วไป ไม่ใช่เป้าหมายรักษาโรคหรือเพิ่มกล้ามเนื้อโดยเฉพาะ
      </Text>
      <Text style={styles.explainText}>
        หากมีโรคไตหรือการทำงานของไตลดลง หรือมีโรคประจำตัวอื่น เป้าหมายโปรตีนและพลังงานอาจต้องปรับเฉพาะบุคคล ควรปรึกษาแพทย์หรือนักกำหนดอาหารก่อนเปลี่ยนเป้าหมาย
      </Text>
      {Number(profile.age) < 18 ? (
        <Text style={styles.explainText}>ผู้มีอายุต่ำกว่า 18 ปีควรปรึกษาแพทย์หรือนักกำหนดอาหารก่อนใช้เป้าหมายพลังงานหรือสารอาหารในแอป</Text>
      ) : null}
    </Card>
  ) : null;

  const foodBlock = (
    <>
      <View style={styles.foodHeader}>
        <Text style={styles.sectionTitle}>อาหาร{isToday ? 'วันนี้' : 'ของวันนั้น'}</Text>
        <Text style={styles.countText}>{todayEntries.length} รายการ</Text>
      </View>

      {!isToday && todayEntries.length === 0 ? (
        <Text style={styles.explainText}>วันนั้นไม่มีบันทึก และจะไม่ถูกนับในแนวโน้ม เพิ่มย้อนหลังได้จากปุ่ม + ของแต่ละมื้อ</Text>
      ) : null}
      <View style={styles.block}>
        {mealGroups.map((group) => {
          const copyable = group.entries.length ? [] : dayBeforeEntries.filter((entry) => entry.meal === group.key);
          const copyNotice = copied?.meal === group.key && copied.dateKey === selectedKey ? copied : null;
          const groupKcal = group.entries.reduce((sum, entry) => sum + (Number(entry.kcal) || 0), 0);
          return (
            <View key={group.key} style={styles.mealGroup}>
              <View style={styles.mealGroupHeader}>
                <Text style={styles.mealGroupTitle}>
                  {group.label}
                  {group.entries.length === 0 ? <Text style={styles.mealGroupEmpty}>  ยังไม่มีรายการ</Text> : null}
                </Text>
                {group.entries.length > 0 ? (
                  <Text style={styles.mealGroupKcal}>{formatNumber(groupKcal)} kcal</Text>
                ) : null}
                {group.key !== 'other' ? (
                  <PressableScale
                    onPress={() => navigation.navigate('Log', {
                      meal: group.key,
                      requestedAt: Date.now(),
                      ...(!isToday && { dateKey: selectedKey }),
                    })}
                    accessibilityRole="button"
                    accessibilityLabel={`เพิ่มอาหาร${group.label}`}
                    style={({ pressed }) => [styles.mealAddBtn, pressed && styles.leafBtnPressed]}
                  >
                    <Ionicons name="add" size={20} color={colors.primary} />
                  </PressableScale>
                ) : null}
              </View>
              {copyNotice ? (
                <Banner
                  tone={copyNotice.tone}
                  message={copyNotice.message}
                  actionTitle="เลิกทำ"
                  onAction={copyNotice.undo}
                  onDismiss={() => setCopied(null)}
                  style={styles.mealNotice}
                />
              ) : null}
              {copyable.length > 0 ? (
                <PressableScale
                  onPress={() => copyMeal(group.key, copyable)}
                  disabled={!!copyingMeal}
                  accessibilityRole="button"
                  accessibilityLabel={`เพิ่ม${group.label}เหมือน${isToday ? 'เมื่อวาน' : 'วันก่อนหน้า'} ${copyable.map((entry) => entry.name).join(' ')}`}
                  accessibilityState={{ disabled: !!copyingMeal, busy: copyingMeal === group.key }}
                  style={({ pressed }) => [styles.copyMeal, pressed && styles.leafBtnPressed]}
                >
                  {copyingMeal === group.key ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons name="repeat" size={18} color={colors.primary} />
                  )}
                  <Text style={styles.copyMealText} numberOfLines={1}>
                    {`เหมือน${isToday ? 'เมื่อวาน' : 'วันก่อนหน้า'}: ${copyable.map((entry) => entry.name).join(', ')}`}
                  </Text>
                </PressableScale>
              ) : null}
              {group.entries.length > 0 ? (
              <View style={styles.mealList}>
              {group.entries.map((entry, index) => (
                <MealEntryCard
                  key={entry.id}
                  first={index === 0}
                  showRemove={isDesktop}
                  meal={entry.meal}
                  mealLabel={group.key === 'other' ? group.label : undefined}
                  name={entry.name}
                  time={entry.time}
                  servings={entry.servings}
                  unit={entry.unit}
                  grams={entry.grams}
                  kcal={entry.kcal}
                  onEdit={() => setEditing({ entry, dateKey: selectedKey })}
                  onRemove={() => askRemove(entry)}
                />
              ))}
              </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );

  // Compact bar: the one number that matters stays in view while scrolling.
  const kcalLeft = Math.round(calorieGoal - totals.kcal);
  const barTitle = !hasGoal
    ? dayTitle
    : `${dayTitle} · ${kcalLeft >= 0 ? 'เหลือ' : 'เกินเป้า'} ${formatNumber(Math.abs(kcalLeft))} kcal`;

  const editSheet = (
    <EntryEditSheet entry={editing?.entry ?? null} onClose={() => setEditing(null)} onSave={saveEdit} onRemove={() => askRemove(editing.entry, () => setEditing(null))} />
  );

  const reflectBlock = isToday && todayEntries.length > 0 ? (
    <Card style={[styles.block, styles.mintCard]}>
      <View style={styles.reflectHead}>
        <Ionicons name="leaf-outline" size={20} color={colors.primary} />
        <Text style={styles.sectionTitle}>วันนี้ในแบบของคุณ</Text>
      </View>
      <Text style={styles.reflectBody}>บันทึกแล้ว {todayEntries.length} รายการ จาก {mealsWithEntries} มื้อ</Text>
      {dinnerEmpty ? (
        <Text style={styles.reflectBody}>มื้อเย็นยังว่างอยู่ เพิ่มเมื่อคุณพร้อมได้เลย</Text>
      ) : null}
    </Card>
  ) : null;

  // ----- Desktop-only cards (Figma "CalTrack · Desktop web home") --------------

  const nextMealKey = defaultMealForNow();
  const nextMealCard = isToday ? (
    <Card style={[styles.block, styles.nextCard]}>
      <Text style={styles.nextTitle}>มื้อต่อไป บันทึกได้ง่าย ๆ</Text>
      <Text style={styles.nextBody}>
        ค้นหาเมนูที่ทาน หรือถ่ายรูปจานอาหาร ตรวจสอบปริมาณก่อนบันทึกได้เสมอ
      </Text>
      <PrimaryButton
        title="บันทึกอาหาร"
        icon="add"
        onPress={() => navigation.navigate('Log', { meal: nextMealKey, requestedAt: Date.now() })}
        accessibilityHint={`เปิดหน้าบันทึกอาหาร ${MEAL_LABEL[nextMealKey]}`}
        style={styles.nextPrimary}
      />
      <PrimaryButton
        title="สแกนอาหารด้วย AI"
        icon="scan-outline"
        variant="outline"
        onPress={() => navigation.navigate('Scan')}
        style={styles.nextSecondary}
      />
      {latestEntry ? (
        <View style={styles.nextLatest}>
          <Ionicons name="time-outline" size={16} color={colors.inkMuted} />
          <Text style={styles.nextLatestText} numberOfLines={1}>
            {`เมนูล่าสุด: ${latestEntry.name} · ${formatNumber(latestEntry.kcal)} kcal`}
          </Text>
        </View>
      ) : null}
    </Card>
  ) : null;

  const latestMealCard = latestEntry ? (
    <Card style={[styles.block, styles.latestCard]}>
      <Text style={styles.latestMeta}>
        {[MEAL_LABEL[latestEntry.meal] || 'รายการล่าสุด', entryClock(latestEntry.time)].filter(Boolean).join(' · ')}
      </Text>
      <Text style={styles.latestName} numberOfLines={2}>{latestEntry.name}</Text>
      <Text style={styles.latestDetail}>
        {[entryServing(latestEntry), `${formatNumber(latestEntry.kcal)} kcal`].filter(Boolean).join(' · ')}
      </Text>
      <Text style={styles.latestNote}>บันทึกอยู่ในยอด{isToday ? 'วันนี้' : 'ของวันนั้น'}แล้ว</Text>
    </Card>
  ) : null;

  const goalCard = hasGoal ? (
    <Card style={styles.block}>
      <Text style={styles.sectionTitle}>เป้าหมายในโปรไฟล์</Text>
      <Text style={styles.goalLine}>{`พลังงาน ${formatNumber(calorieGoal)} kcal ต่อวัน`}</Text>
      <Text style={styles.goalSub}>
        {`โปรตีน ${formatNumber(macroGoals.protein)} · คาร์บ ${formatNumber(macroGoals.carbs)} · ไขมัน ${formatNumber(macroGoals.fat)} กรัม`}
      </Text>
      <Text style={styles.goalSub}>คำนวณจากข้อมูลของคุณ ไม่ใช่เป้าหมายเดียวสำหรับทุกคน</Text>
      <Pressable
        onPress={() => navigation.navigate('Profile')}
        accessibilityRole="link"
        hitSlop={8}
        style={styles.goalLink}
      >
        <Text style={styles.linkText}>ดูและแก้ไขโปรไฟล์ →</Text>
      </Pressable>
    </Card>
  ) : null;

  // ----- Layouts ------------------------------------------------------------------

  if (isDesktop) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={[styles.content, styles.contentDesktop]}>
          <View style={styles.desktopHeader}>
            <View style={styles.desktopHeaderText}>
              <Text style={styles.desktopGreeting} numberOfLines={1}>สวัสดี {greetingName}</Text>
              <Text style={styles.desktopSubtitle}>
                {`${selectedDate.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · วันนี้ดูแลตัวเองแค่ไหนก็พอ`}
              </Text>
            </View>
            <View style={styles.desktopDayNav}>
              {dayNav}
              {backToToday}
            </View>
          </View>
          {noticeBanner}

          <View style={styles.desktopGrid}>
            <View style={styles.desktopLeft}>
              {energyBlock}
              {weekBlock}
              {reflectBlock}
              {goalCard}
              {healthBlock}
            </View>
            <View style={styles.desktopRight}>
              {(nextMealCard || latestMealCard) && (
                <View style={styles.desktopTopRow}>
                  {nextMealCard ? <View style={styles.desktopNextCol}>{nextMealCard}</View> : null}
                  {latestMealCard ? <View style={styles.desktopLatestCol}>{latestMealCard}</View> : null}
                </View>
              )}
              {foodBlock}
            </View>
          </View>
        </ScrollView>
        {editSheet}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenScroll title={barTitle} contentContainerStyle={styles.content}>
        {/* Header */}
        <Text style={styles.greetingSmall} numberOfLines={1}>สวัสดี {greetingName}</Text>
        {dayNav}
        {backToToday}
        {noticeBanner}
        {energyBlock}
        {/* Food for the selected day, grouped by meal */}
        {foodBlock}
        {weekBlock}
        {healthBlock}
        {/* Reflective card — today only. Logging lives in the tab bar (Log / Scan). */}
        {reflectBlock}
      </ScreenScroll>
      {editSheet}
    </SafeAreaView>
  );
}
