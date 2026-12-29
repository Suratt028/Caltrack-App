import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ActivityIndicator, View, ScrollView, Pressable, Platform, useWindowDimensions } from 'react-native';
import { Text } from '../components/AppText';
import PressableScale from '../components/PressableScale';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { useFoodLogs, useProfile, useWeights } from '../data/useUserData';
import useBodyCheck from '../data/useBodyCheck';
import BodyCheckForm from '../components/BodyCheckForm';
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
import InstallHint from '../components/InstallHint';
import { isDemoUser } from '../data/demoData';
import AnnouncementsBanner from '../components/AnnouncementsBanner';
import { calculateAgeBasedMacroGoals, calculateBMI, getBMICategory, todayKey } from '../utils/calculations';
import { compareEntryTimes, entryClock, entryServing } from '../utils/logEntry';
import { previousDayKey } from '../utils/logDate';
import { thaiDate, thaiDateLong } from '../utils/thaiDate';
import { repeatEntry } from '../utils/quickPicks';
import { calendarOffset, nextMidnightDelay, homeLogsState, mealBatch, copyBatch, undoBatch } from '../utils/homeMeal';
import styles from '../style/screens/HomeScreenStyles';

const formatNumber = (v) => Math.round(Number(v) || 0).toLocaleString('th-TH');
const nutrients = [
  { key: 'protein', label: 'โปรตีน', color: colors.protein },
  { key: 'carbs', label: 'คาร์บ', color: colors.carbs },
  { key: 'fat', label: 'ไขมัน', color: colors.fat },
];

function WeekBars({ days, nutrient, color }) {
  const values = days.map((day) => day ? Number(day[nutrient]) || 0 : null);
  const max = Math.max(1, ...values.filter((v) => v != null));
  return (
    <View style={styles.weekBars} accessible
      accessibilityLabel={'ย้อนหลัง 7 วัน '+ values.map((v) => v == null ? 'ไม่มีบันทึก' : formatNumber(v) + ' กรัม').join(', ')}>
      {values.map((value, i) => (
        <View key={i} style={[styles.weekBar, {
          backgroundColor: value == null ? colors.border : color,
          height: value == null ? 3 : Math.max(4, 38 * value / max),
          opacity: i === values.length - 1 || value == null ? 1 : 0.55,
        }]} />
      ))}
    </View>
  );
}

const sortByTime = (a, b) => compareEntryTimes(a.time, b.time);

function dateForOffset(offset, today) {
  const date = new Date(today);
  date.setDate(date.getDate() + offset);
  return date;
}

export default function HomeScreen({ navigation }) {
  const { user, logout } = useApp();
  // Desktop keeps the navigation rail outside the dashboard grid.
  const { isDesktop: wide } = useDeviceLayout();
  const isDesktop = Platform.OS === 'web' && wide;
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 355;
  const { profile } = useProfile();
  const { isLogsLoading, isLogsError, isLogsStale, retryLogs, getDayTotals, logsByDay, addFoodLog, removeFoodLog, updateFoodLog } = useFoodLogs();
  const logsState = homeLogsState(isLogsLoading, isLogsError);
  const latestLogs = useRef(logsByDay);
  React.useLayoutEffect(() => { latestLogs.current = logsByDay; }, [logsByDay]);
  const { weightsByDay } = useWeights();
  const [notice, setNotice] = useState(null);
  // 0 = today, -1 = yesterday, …; the header arrows move between days.
  const [showHealth, setShowHealth] = useState(false);
  const [today, setToday] = useState(() => new Date());
  const [pinned, setPinned] = useState(null);
  const dayOffset = pinned ? calendarOffset(pinned, today) : 0;
  const setDayOffset = (offset) => setPinned(offset < 0 ? dateForOffset(offset, today) : null);

  useEffect(() => {
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(now);
      timer = setTimeout(refresh, nextMidnightDelay(now));
    };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const unsubscribe = navigation.addListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      subscription.remove();
      unsubscribe();
    };
  }, [navigation]);
  const bodyCheck = useBodyCheck(today);
  const noticeTimer = useRef(null);
  const [editing, setEditing] = useState(null); // { entry, dateKey, removing }
  const [copyingMeal, setCopyingMeal] = useState(null);
  const copying = useRef(false); // blocks a second tap before the next render
  const [copies, setCopies] = useState({});
  const batches = useRef(new Map());

  const isToday = dayOffset === 0;
  const selectedDate = dateForOffset(dayOffset, today);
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
  const greetingName = profile?.displayName || user?.displayName || 'คุณ';
  const dateLabel = thaiDate(selectedDate);
  const dayTitle = isToday ? 'วันนี้' : dayOffset === -1 ? 'เมื่อวาน' : dateLabel;

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const showNotice = useCallback((message, tone = 'success') => {
    setNotice({ message, tone });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2800);
  }, []);

  // Once a copied entry is edited or removed by hand, undoing the copy would throw
  // away that change, so the offer goes.
  const publishBatch = (key, batch) => {
    if (batch) batches.current.set(key, batch);
    else batches.current.delete(key);
    setCopies(Object.fromEntries(batches.current));
  };

  const dropCopyUndo = (entryId, dateKey) => {
    for (const [key, batch] of batches.current) {
      if (batch.dateKey === dateKey && batch.saved.some((row) => row.id === entryId)) publishBatch(key, null);
    }
  };

  // Every way to delete an entry ends in the same question (RemoveEntryCard).
  const askRemove = (entry, dateKey = selectedKey) => {
    if (!copying.current) setEditing({ entry, dateKey, removing: true });
  };

  const removeAsked = async () => {
    // The card can still be tapped while it slides away.
    if (copying.current || !editing) return;
    const { entry, dateKey } = editing;
    copying.current = true;
    setEditing(null);
    try {
      await removeFoodLog(entry.id, dateKey);
      dropCopyUndo(entry.id, dateKey);
      showNotice(`ลบ "${entry.name}" แล้ว`);
    } catch (error) {
      showNotice(error?.message || 'ลบรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', 'error');
    } finally {
      copying.current = false;
    }
  };

  const saveEdit = async (patch) => {
    if (copying.current) throw new Error('กรุณารอให้บันทึกเสร็จ');
    copying.current = true;
    try {
      await updateFoodLog(editing.entry.id, editing.dateKey, patch);
      dropCopyUndo(editing.entry.id, editing.dateKey);
      setEditing(null);
      showNotice(`แก้ไข "${patch.name || editing.entry.name}" แล้ว`);
    } finally {
      copying.current = false;
    }
  };

  const runBatch = async (key, batch, undo = false) => {
    if (copying.current || editing || logsState !== 'ready') return;
    const current = batches.current.get(key);
    if (current && current !== batch) return;
    if (!current && (undo || batch.message || latestLogs.current[batch.dateKey]?.some((e) => e.meal === batch.meal))) return;
    copying.current = true;
    setCopyingMeal(batch.meal);
    try {
      const result = undo
        ? await undoBatch(batch, (day) => latestLogs.current[day] || [], removeFoodLog)
        : await copyBatch(batch, (entry, day, retryKey) => addFoodLog(repeatEntry(entry, batch.meal), day, retryKey));
      publishBatch(key, result);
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
  const dayBeforeEntries = [...(logsByDay[previousDayKey(selectedKey)] || [])].sort(sortByTime);
  // Most recently eaten entry of the selected day (for the desktop "latest" card).
  const latestEntry = [...todayEntries].sort((a, b) => sortByTime(b, a))[0] || null;

  // ----- Blocks (shared by the phone and desktop layouts) ----------------------

  const dayCount = compact ? 5 : 7;
  const endOffset = Math.ceil(dayOffset / dayCount) * dayCount;
  const dayStrip = (
    <View style={styles.dayStrip}>
      {Array.from({ length: dayCount }, (_, i) => {
        const offset = endOffset - dayCount + 1 + i;
        const date = dateForOffset(offset, today);
        const active = offset === dayOffset;
        const logged = !!logsByDay[todayKey(date)]?.length;
        return (
          <Pressable
            key={offset}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={thaiDateLong(date) + (logged ? ' มีบันทึกอาหาร' : ' ยังไม่มีบันทึก')}
            onPress={() => setDayOffset(offset)}
            style={({ pressed }) => [styles.day, pressed && styles.leafBtnPressed]}
          >
            <Text style={styles.weekday}>
              {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'][date.getDay()]}
            </Text>
            <Text style={[styles.dayNumber, active && styles.activeDay, active && styles.activeInk]}>{date.getDate()}</Text>
            <View style={[styles.dot, logged && styles.loggedDot]} />
          </Pressable>
        );
      })}
    </View>
  );

  const dayNav = (
    <View style={[styles.dateSwitcher, isDesktop && styles.dateSwitcherDesktop]}>
      <Pressable
        onPress={() => setDayOffset(dayOffset - 1)}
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
        onPress={() => setDayOffset(Math.min(0, dayOffset + 1))}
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
      {isLogsStale && (
        <Banner tone="warning" message="กำลังแสดงบันทึกที่เก็บไว้ ข้อมูลล่าสุดยังโหลดไม่สำเร็จ"
          actionTitle="ลองอีกครั้ง" onAction={() => retryLogs()} />
      )}
      {isDemoUser(user) ? (
        <Card style={[styles.block, styles.mintCard, styles.demo]}>
          <View style={styles.flex}>
            <Text style={styles.demoTitle}>โหมดทดลอง</Text>
            <Text style={styles.statLabel}>ข้อมูลจะหายเมื่อออกจากโหมดนี้</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={logout} style={styles.headerLink}>
            <Text style={styles.linkText}>สมัคร / เข้าสู่ระบบ</Text>
          </Pressable>
        </Card>
      ) : null}
      {notice ? (
        <Banner tone={notice.tone} message={notice.message} onDismiss={() => setNotice(null)} style={styles.banner} />
      ) : null}
    </>
  );

  const weekTotals = React.useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const key = todayKey(dateForOffset(dayOffset + index - 6, today));
    return logsByDay[key]?.length ? getDayTotals(key) : null;
  }), [dayOffset, today, getDayTotals, logsByDay]);

  const summaryHeader = (
    <View style={styles.summaryHeader}>
      <View style={styles.flex}>
        <Text style={styles.greetingSmall} numberOfLines={1}>สวัสดี {greetingName}</Text>
        <Text accessibilityRole="header" style={styles.summaryTitle}>สรุป</Text>
      </View>
      <Pressable style={styles.profileButton} onPress={() => navigation.navigate('Profile')}
        accessibilityRole="button" accessibilityLabel="เปิดโปรไฟล์">
        <Ionicons name="person-outline" color={colors.primary} size={23} />
      </Pressable>
    </View>
  );

  const energyBlock = hasGoal ? (
    <>
      <Card style={styles.block}>
        <View style={styles.energyHeader}>
          <View style={styles.metricHeading}>
            <Ionicons name="flame" size={19} color={colors.primary} />
            <Text style={styles.metricTitle}>พลังงานที่ได้รับ</Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('Profile')}
            accessibilityRole="link"
            accessibilityLabel="ดูเป้าหมายในโปรไฟล์"
            accessibilityHint="เปิดหน้าโปรไฟล์เพื่อดูหรือแก้ไขเป้าหมายของคุณ"
            hitSlop={8}
            style={styles.headerLink}
          >
            <Text style={styles.linkText}>เป้าหมาย ›</Text>
          </Pressable>
        </View>

        <View style={[styles.energyRow, compact && styles.energyColumn]}>
          <CalorieRing consumed={totals.kcal} goal={calorieGoal} size={compact || width >= 400 ? 156 : 132} strokeWidth={10} />
          <View style={compact ? styles.horizontalStats : styles.energyStats}>
            <View>
              <Text style={styles.statLabel}>กินแล้ว</Text>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatNumber(totals.kcal)}
                <Text style={styles.statUnit}> kcal</Text>
              </Text>
            </View>
            <View style={!compact && styles.goalStat}>
              <Text style={styles.statLabel}>เป้าหมาย</Text>
              <Text style={styles.statValueSm}>
                {formatNumber(calorieGoal)}
                <Text style={styles.statUnit}> kcal</Text>
              </Text>
            </View>
          </View>
        </View>
      </Card>
      <Card style={styles.block}>
        <Pressable style={styles.energyHeader} accessibilityRole="button"
          accessibilityLabel="ดูแนวโน้มสารอาหาร" onPress={() => navigation.navigate('Trends')}>
          <View style={styles.metricHeading}>
            <Ionicons name="nutrition" size={19} color={colors.primary} />
            <Text style={styles.metricTitle}>สารอาหาร</Text>
          </View>
          <Text style={styles.linkText}>แนวโน้ม ›</Text>
        </Pressable>
        {nutrients.map(({ key, label, color }) => (
          <View key={key} style={styles.nutrientRow}>
            <View style={styles.flex}>
              <MacroBar label={label} consumed={totals[key]} goal={macroGoals[key]} color={color} />
            </View>
            <WeekBars days={weekTotals} nutrient={key} color={color} />
          </View>
        ))}
      </Card>
    </>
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
      <Pressable
        style={styles.disclosure}
        onPress={() => setShowHealth((shown) => !shown)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showHealth }}
      >
        <Text style={styles.sectionTitle}>BMI และคำแนะนำสุขภาพ</Text>
        <Ionicons name={showHealth ? 'chevron-up' : 'chevron-down'} size={20} color={colors.primary} />
      </Pressable>
      {/* Never folded away: the goals above are only an estimate under 18. */}
      {Number(profile.age) < 18 ? (
        <Text style={styles.explainText}>ผู้มีอายุต่ำกว่า 18 ปีควรปรึกษาแพทย์หรือนักกำหนดอาหารก่อนใช้เป้าหมายพลังงานหรือสารอาหารในแอป</Text>
      ) : null}
      {showHealth && (
        <View>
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
        </View>
      )}
    </Card>
  ) : null;

  const foodBlock = (
    <>
      <View style={styles.foodHeader}>
        <Text style={styles.sectionTitle}>{isToday ? 'อาหารวันนี้' : 'บันทึกอาหาร'}</Text>
        <Text style={styles.countText}>{todayEntries.length} รายการ</Text>
      </View>

      {!isToday && todayEntries.length === 0 ? (
        <Text style={styles.explainText}>วันนั้นไม่มีบันทึก และจะไม่ถูกนับในแนวโน้ม เพิ่มย้อนหลังได้จากปุ่ม + ของแต่ละมื้อ</Text>
      ) : null}
      <View style={styles.block}>
        {mealGroups.map((group) => {
          const copyable = group.entries.length ? [] : dayBeforeEntries.filter((entry) => entry.meal === group.key);
          const batchKey = selectedKey + ':' + group.key;
          const copyNotice = copies[batchKey];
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
                  onAction={!copyingMeal && copyNotice.saved.length ? () => runBatch(batchKey, copyNotice, true) : undefined}
                  onDismiss={!copyingMeal ? () => publishBatch(batchKey, null) : undefined}
                  style={styles.mealNotice}
                />
              ) : null}
              {copyNotice && copyNotice.items.length > copyNotice.saved.length ? (
                <PrimaryButton title="ลองเพิ่มรายการที่เหลือ" disabled={!!copyingMeal} onPress={() => runBatch(batchKey, copyNotice)} />
              ) : !copyNotice && copyable.length > 0 ? (
                <PressableScale
                  onPress={() => runBatch(batchKey, mealBatch(selectedKey, group.key, copyable))}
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
                  onEdit={copyingMeal ? undefined : () => !copying.current && setEditing({ entry, dateKey: selectedKey })}
                  onRemove={copyingMeal ? undefined : () => askRemove(entry)}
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
    <EntryEditSheet
      editing={editing}
      onClose={() => setEditing(null)}
      onSave={saveEdit}
      onAskRemove={() => editing && askRemove(editing.entry, editing.dateKey)}
      onEdit={() => setEditing((current) => current && { ...current, removing: false })}
      onRemove={removeAsked}
    />
  );

  const nextMealKey = defaultMealForNow();
  const chatButton = (
    <PrimaryButton title="แชทกับ CalTrack AI" icon="chatbubbles-outline"
      variant="outline" onPress={() => navigation.navigate('Chat', isToday ? undefined : { day: selectedKey })} />
  );
  const quickActions = isToday ? (
    <View style={[styles.actions, compact && styles.vertical]}>
      <PrimaryButton
        title="เพิ่มอาหาร"
        icon="add"
        onPress={() => navigation.navigate('Log', { meal: nextMealKey, requestedAt: Date.now() })}
        accessibilityHint={`เปิดหน้าบันทึกอาหาร ${MEAL_LABEL[nextMealKey]}`}
        style={styles.action}
      />
      <PrimaryButton
        title="สแกนด้วย AI"
        icon="scan-outline"
        variant="outline"
        onPress={() => navigation.navigate('Scan')}
        style={[styles.action, styles.scanAction]}
      />
    </View>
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

  // Weekly weight and height check. An entry being edited or copied is finished first.
  if (bodyCheck.step !== 'closed' && !editing && !copyingMeal) return <BodyCheckForm check={bodyCheck} />;

  if (logsState !== 'ready') {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.content}>
          {noticeBanner}
          {logsState === 'error' ? (
            <Banner tone="error" message="โหลดบันทึกอาหารไม่สำเร็จ" actionTitle="ลองอีกครั้ง" onAction={() => retryLogs()} />
          ) : (
            <ActivityIndicator accessibilityLabel="กำลังโหลดบันทึกอาหาร" color={colors.primary} />
          )}
        </View>
        {editSheet}
      </SafeAreaView>
    );
  }


  if (isDesktop) {
    const separateSummary = width >= 1500 && (weekBlock || healthBlock) != null;
    const summary = <>{weekBlock}{healthBlock}</>;
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={[styles.content, styles.contentDesktop]}>
          <View style={styles.desktopHeader}>
            <View style={styles.desktopHeaderText}>
              {summaryHeader}
              <Text style={styles.desktopSubtitle}>
                {todayEntries.length ? `บันทึกแล้ว ${todayEntries.length} รายการ · ${formatNumber(totals.kcal)} kcal` : 'ยังไม่มีบันทึกอาหารสำหรับวันที่เลือก'}
              </Text>
            </View>
            <View style={styles.desktopDayNav}>
              {dayNav}
              {dayStrip}
              {backToToday}
            </View>
          </View>
          {noticeBanner}

          <View style={styles.desktopGrid}>
            <View style={styles.desktopLeft}>
              {energyBlock}
              {!separateSummary && summary}
            </View>
            <View style={styles.desktopRight}>
              {quickActions}
              {chatButton}
              {latestMealCard}
              {foodBlock}
            </View>
            {separateSummary && <View style={styles.desktopLeft}>{summary}</View>}
          </View>
        </ScrollView>
        {editSheet}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenScroll title={barTitle} contentContainerStyle={styles.content}>
        {summaryHeader}
        {dayNav}
        {dayStrip}
        {backToToday}
        {noticeBanner}
        {energyBlock}
        {quickActions}
        {chatButton}
        {/* Food for the selected day, grouped by meal */}
        {foodBlock}
        {weekBlock}
        {healthBlock}
        {!isDemoUser(user) && <InstallHint style={styles.banner} />}
      </ScreenScroll>
      {editSheet}
    </SafeAreaView>
  );
}
